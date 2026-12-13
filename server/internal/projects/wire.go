package projects

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf16"
	"unicode/utf8"
)

// Project data is byte-exact base64. Decimal strings protect 64-bit counters
// in JS, including when beyond Number.MAX_SAFE_INTEGER.
type wireDocument struct {
	Artifact      string `json:"artifact"`
	ToolID        string `json:"toolId"`
	ToolVersion   string `json:"toolVersion"`
	SchemaVersion int32  `json:"schemaVersion"`
	Payload       []byte `json:"payload"`
}

type wireProject struct {
	Project         string         `json:"project"`
	ContentID       string         `json:"contentId"`
	ContentRevision string         `json:"contentRevision"`
	Artifacts       []wireDocument `json:"artifacts"`
}

type wireImport struct {
	Workspace  string        `json:"workspace"`
	Generation int64         `json:"generation,string"`
	ImportID   string        `json:"importId"`
	Digest     string        `json:"digest"`
	Projects   []wireProject `json:"projects"`
}

type wireAck struct {
	Digest string `json:"digest"`
	First  int64  `json:"firstChange,string"`
	Last   int64  `json:"lastChange,string"`
}

type wireMutation struct {
	Generation    int64  `json:"generation,string"`
	Operation     string `json:"operation"`
	ToolID        string `json:"toolId"`
	ToolVersion   string `json:"toolVersion"`
	SchemaVersion int32  `json:"schemaVersion"`
	Payload       []byte `json:"payload"`
}

type wireReceipt struct {
	Revision int64 `json:"revision,string"`
	Change   int64 `json:"change,string"`
}

type wireChange struct {
	Project         string `json:"project"`
	ContentID       string `json:"contentId"`
	ContentRevision string `json:"contentRevision"`
	wireDocument
	wireReceipt
}

type wirePage struct {
	Workspace  string       `json:"workspace"`
	Generation int64        `json:"generation,string"`
	After      int64        `json:"after,string"`
	Head       int64        `json:"head,string"`
	Changes    []wireChange `json:"changes"`
}

var (
	errMedia = errors.New("unsupported content type")
	errSize  = errors.New("body too large")
)

// Bound arrays before decoding into slices. encoding/json otherwise ignores
// duplicate fields and also accepts a JSON array for []byte.
func checkEnvelope(d *json.Decoder, depth int) bool {
	token, err := d.Token()
	if err != nil || token == nil || depth > 5 {
		return false
	}
	switch token {
	case json.Delim('{'):
		seen := make(map[string]bool)
		for d.More() {
			key, err := d.Token()
			name, ok := key.(string)
			if err != nil || !ok || len(name) > 32 || !identifier.MatchString(name) {
				return false
			}
			field := strings.ToLower(name)
			if seen[field] || len(seen) >= 8 {
				return false
			}
			seen[field] = true
			if field == "payload" {
				value, err := d.Token()
				if _, ok := value.(string); err != nil || !ok {
					return false
				}
			} else if !checkEnvelope(d, depth+1) {
				return false
			}
		}
		end, err := d.Token()
		return err == nil && end == json.Delim('}')
	case json.Delim('['):
		for n := 0; d.More(); n++ {
			if n >= maxDocuments || !checkEnvelope(d, depth+1) {
				return false
			}
		}
		end, err := d.Token()
		return err == nil && end == json.Delim(']')
	default:
		return depth > 0
	}
}

// JSON unmarshalling alone folds duplicate keys and replaces lone UTF-16
// surrogates with U+FFFD, while the Web and native project codecs reject them.
// Check the original bytes without normalizing any opaque extension numbers.
func projectText(raw []byte) bool {
	if !utf8.Valid(raw) {
		return false
	}
	for i := 0; i+1 < len(raw); i++ {
		if raw[i] != '\\' {
			continue
		}
		i++ // skip escaped backslashes as a pair
		if raw[i] != 'u' || i+4 >= len(raw) {
			continue
		}
		v, _ := strconv.ParseUint(string(raw[i+1:i+5]), 16, 16)
		if v < 0xd800 || v > 0xdfff {
			continue
		}
		if v > 0xdbff || i+10 >= len(raw) || string(raw[i+5:i+7]) != "\\u" {
			return false
		}
		low, _ := strconv.ParseUint(string(raw[i+7:i+11]), 16, 16)
		if low < 0xdc00 || low > 0xdfff {
			return false
		}
		i += 10
	}
	return true
}

func projectValue(d *json.Decoder, depth int) bool {
	token, err := d.Token()
	if err != nil || depth > 24 {
		return false
	}
	if token != json.Delim('{') && token != json.Delim('[') {
		return true
	}
	seen := map[string]bool{}
	for d.More() {
		if token == json.Delim('{') {
			key, err := d.Token()
			k, ok := key.(string)
			if err != nil || !ok || seen[k] || k == "__proto__" || k == "prototype" || k == "constructor" {
				return false
			}
			seen[k] = true
		}
		if !projectValue(d, depth+1) {
			return false
		}
	}
	_, err = d.Token()
	return err == nil
}

func projectString(raw json.RawMessage) string {
	var s string
	if json.Unmarshal(raw, &s) != nil {
		return ""
	}
	return s
}

func projectCaption(s string) bool {
	return len(s) <= 360 && len(utf16.Encode([]rune(s))) <= 120 &&
		strings.IndexFunc(s, unicode.IsControl) == -1 &&
		strings.TrimFunc(s, func(r rune) bool { return unicode.IsSpace(r) || r == '\ufeff' }) != ""
}

// The v1 envelope always carries the plan, even on legacy guides. Match
// project-domain and the SQLite bridge or an invalid legacy row stalls v2 too.
func validPlanEnvelope(rawRoom, rawItems json.RawMessage) bool {
	cm := func(b json.RawMessage) int {
		n, err := strconv.ParseUint(string(b), 10, 32)
		if err != nil || n > 100_000 {
			return -1
		}
		return int(n)
	}
	var room map[string]json.RawMessage
	if json.Unmarshal(rawRoom, &room) != nil || len(room) != 2 {
		return false
	}
	width, depth := cm(room["width"]), cm(room["depth"])
	d := json.NewDecoder(bytes.NewReader(rawItems))
	if token, err := d.Token(); err != nil || token != json.Delim('[') || width <= 0 || depth <= 0 {
		return false
	}
	ids := map[string]bool{}
	for d.More() {
		var item map[string]json.RawMessage
		if len(ids) >= 256 || d.Decode(&item) != nil || len(item) != 7 {
			return false
		}
		id := projectString(item["id"])
		if !identifier.MatchString(id) || ids[id] || !projectCaption(projectString(item["label"])) {
			return false
		}
		ids[id] = true
		switch projectString(item["kind"]) {
		case "table", "display", "bench", "plant":
		default:
			return false
		}
		x, y := cm(item["x"]), cm(item["y"])
		w, h := cm(item["width"]), cm(item["depth"])
		if x < 0 || y < 0 || w <= 0 || h <= 0 || x+w > width || y+h > depth {
			return false
		}
	}
	end, err := d.Token()
	return err == nil && end == json.Delim(']')
}

// The tool registry must still validate tool-specific opaque extensions.
func validProjectEnvelope(doc Document) bool {
	if doc.Artifact != "document" || doc.SchemaVersion < 1 || doc.SchemaVersion > maxProjectVersion ||
		!projectText(doc.Payload) || !projectValue(json.NewDecoder(bytes.NewReader(doc.Payload)), 1) {
		return false
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(doc.Payload, &fields) != nil || string(fields["v"]) != strconv.Itoa(int(doc.SchemaVersion)) ||
		!identifier.MatchString(projectString(fields["id"])) || !projectCaption(projectString(fields["title"])) {
		return false
	}
	ext := fields["extensions"]
	if ext != nil && ext[0] != '{' {
		return false
	}
	if doc.SchemaVersion == 2 {
		return len(fields) == 4 && ext != nil
	}
	if ext != nil {
		delete(fields, "extensions")
	}
	return len(fields) == 5 && validPlanEnvelope(fields["room"], fields["items"])
}

func readJSON(w http.ResponseWriter, r *http.Request, limit int64, dst any) error {
	media, params, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || len(r.Header.Values("Content-Type")) != 1 || media != "application/json" ||
		(params["charset"] != "" && !strings.EqualFold(params["charset"], "utf-8")) ||
		r.Header.Get("Content-Encoding") != "" {
		return errMedia
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		return errSize
	}
	if err != nil || !utf8.Valid(raw) {
		return ErrInvalid
	}
	probe := json.NewDecoder(bytes.NewReader(raw))
	if !checkEnvelope(probe, 0) {
		return ErrInvalid
	}
	if _, err := probe.Token(); err != io.EOF {
		return ErrInvalid
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if d.Decode(dst) != nil {
		return ErrInvalid
	}
	return nil
}
