package projects

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"bagyt.local/server/migrations"
)

// Written independently of the transport structs, using TestGuestManifest's
// reference digest. The first payload includes a non-JS-safe integer.
const importBody = `{
  "workspace":"30000000-0000-4000-8000-000000000001","generation":"1",
  "importId":"50000000-0000-4000-8000-000000000001",
  "digest":"0d67867f72674bb9a9257b4dc9efe74c434e7ca736fb049689bc3763f3f63140",
  "projects":[
    {"project":"work-1","contentId":"archive","contentRevision":"1.0","artifacts":[
      {"artifact":"text","toolId":"sources","toolVersion":"1.0","schemaVersion":1,"payload":"eyJ0aXRsZSI6IlEiLCJuIjo5MDA3MTk5MjU0NzQwOTkzfQ=="},
      {"artifact":"notes","toolId":"notes","toolVersion":"1.0","schemaVersion":1,"payload":"cHJpdmF0ZSBub3Rl"}]},
    {"project":"work-2","contentId":"studio","contentRevision":"1.0","artifacts":[
      {"artifact":"text","toolId":"lyrics","toolVersion":"1.0","schemaVersion":1,"payload":"eyJ0aXRsZSI6IlEifQ=="}]}
  ]}`

const editBody = `{"generation":"1","operation":"40000000-0000-4000-8000-000000000001",
  "toolId":"sources","toolVersion":"1.0","schemaVersion":1,"payload":"eyJ0aXRsZSI6IlEyIn0="}`

func TestTransportBoundary(t *testing.T) {
	for _, test := range []struct {
		body, media string
		want        error
	}{
		{editBody, "application/json; charset=utf-8", nil},
		{editBody, "text/plain", errMedia},
		{editBody + "{}", "application/json", ErrInvalid},
		{editBody + "!", "application/json", ErrInvalid},
		{`{"generation":1}`, "application/json", ErrInvalid},
		{`{"generation":"1","Generation":"1"}`, "application/json", ErrInvalid},
		{`{"generation":"1","\u0067eneration":"1"}`, "application/json", ErrInvalid},
		{`{"device":"untrusted"}`, "application/json", ErrInvalid},
		{`{"payload":[1]}`, "application/json", ErrInvalid},
		{`{"payload":null}`, "application/json", ErrInvalid},
		{strings.Repeat(" ", 1025), "application/json", errSize},
	} {
		req := httptest.NewRequest("PUT", "https://localhost/", strings.NewReader(test.body))
		req.Header.Set("Content-Type", test.media)
		if err := readJSON(httptest.NewRecorder(), req, 1024, &wireMutation{}); !errors.Is(err, test.want) {
			t.Fatalf("decode: got %v, want %v", err, test.want)
		}
	}
	// A successful JSON decode alone is not enough. Duplicate fields, invalid
	// Unicode or an ambiguous envelope could otherwise wedge every client.
	const valid = `{"v":2,"id":"g","title":"Бірдей","extensions":{"extra":{"large":9007199254740993}}}`
	accept := func(body string) bool {
		return validProjectEnvelope(Document{"document", "bagyt-project", "1.0", 2, []byte(body)})
	}
	for _, title := range []string{"Бірдей", `\ud83d\ude80`, `\\ud800`, "🚀", "�", strings.Repeat("Қ", 120)} {
		if !accept(strings.Replace(valid, "Бірдей", title, 1)) {
			t.Fatal("valid project envelope rejected", title)
		}
	}
	for _, bad := range []string{
		strings.Replace(valid, `"v":2`, `"v":1,"\u0076":2`, 1),
		strings.Replace(valid, `"v":2`, `"v":2.0`, 1),
		strings.Replace(valid, `"v":2`, `"V":2`, 1),
		strings.Replace(valid, `"id":"g"`, `"id":"bad id"`, 1),
		strings.Replace(valid, `"large":`, `"large":1,"large":`, 1),
		strings.Replace(valid, "large", "constructor", 1),
		strings.Replace(valid, "9007199254740993", "1e399", 1),
		strings.Replace(valid, "Бірдей", `\ud83d`, 1),
		strings.Replace(valid, "Бірдей", `\udc00`, 1),
		strings.Replace(valid, "Бірдей", `\ufeff`, 1),
		strings.Replace(valid, "Бірдей", strings.Repeat("🚀", 61), 1),
		strings.Replace(valid, `"extensions":`, `"items":[],"room":{},"extensions":`, 1),
		`{"v":2,"id":"g","title":"Guide","extensions":[]}`,
		`{"v":2,"id":"g","title":"Guide"}`,
		valid + "{}",
	} {
		if accept(bad) {
			t.Fatal("unsafe document accepted", bad)
		}
	}
	// A legacy document must still be readable by both client generations.
	const item = `{"id":"t","kind":"table","label":"Үстел","x":0,"y":0,"width":10,"depth":10}`
	const plan = `{"v":1,"id":"p","title":"Plan","room":{"width":10,"depth":10},"items":[` + item + `]}`
	acceptPlan := func(body string) bool {
		return validProjectEnvelope(Document{"document", "bagyt-project", "1.0", 1, []byte(body)})
	}
	if !acceptPlan(plan) || !acceptPlan(strings.Replace(plan, item, "", 1)) ||
		!acceptPlan(strings.Replace(plan, `"room":`, `"extensions":{"unknown":9007199254740993},"room":`, 1)) {
		t.Fatal("valid legacy envelope rejected")
	}
	for _, bad := range []string{
		strings.Replace(plan, `{"width":10,"depth":10}`, `{}`, 1),
		strings.Replace(plan, `"width":10`, `"width":100001`, 1),
		strings.Replace(plan, `"x":0`, `"x":1`, 1),
		strings.Replace(plan, `"y":0`, `"y":null`, 1),
		strings.Replace(plan, `"y":0`, `"y":-0`, 1),
		strings.Replace(plan, `"x":0`, `"X":0`, 1),
		strings.Replace(plan, `"table"`, `"other"`, 1),
		strings.Replace(plan, item, "null", 1),
		strings.Replace(plan, item, item+","+item, 1),
	} {
		if acceptPlan(bad) {
			t.Fatal("unreadable legacy envelope admitted")
		}
	}
	// TLS, one opaque credential and an explicit registry are mandatory.
	token := "Bearer " + strings.Repeat("A", 43)
	for _, raw := range [][]string{nil, {"Bearer opaque"}, {token, token}, {token + "="}, {"Basic " + token}} {
		req := httptest.NewRequest("GET", "https://localhost/v1/changes", nil)
		req.Header["Authorization"] = raw
		if _, err := resolveSession(req, nil); !errors.Is(err, errSession) {
			t.Fatal("accepted ambiguous credentials")
		}
	}
	req := httptest.NewRequest("GET", "http://localhost/v1/changes", nil)
	req.Header.Set("Authorization", token)
	if _, err := resolveSession(req, nil); !errors.Is(err, errSession) {
		t.Fatal("accepted insecure transport")
	}
	res := httptest.NewRecorder()
	NativeSync(nil, nil).ServeHTTP(res, req)
	if res.Code != 503 {
		t.Fatal("unconfigured service did not fail closed")
	}
}

func FuzzTransportEnvelope(f *testing.F) {
	for _, seed := range []string{importBody, `{"payload":[]}`, `{"projects":[[[[[{}]]]]]}`, `{}`, `null`} {
		f.Add(seed)
	}
	f.Fuzz(func(t *testing.T, raw string) {
		req := httptest.NewRequest("POST", "https://localhost/v1/imports", strings.NewReader(raw))
		req.Header.Set("Content-Type", "application/json")
		var got wireImport
		err := readJSON(httptest.NewRecorder(), req, 8192, &got)
		if err == nil && (len(raw) > 8192 || !json.Valid([]byte(raw)) || len(got.Projects) > maxDocuments) {
			t.Fatal("accepted malformed or unbounded input")
		}
	})
}

func TestNativeSync(t *testing.T) {
	pool := database(t)
	ctx := t.Context()
	if err := migrations.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	tablet := Actor{Account: owner.Account, Device: "20000000-0000-4000-8000-000000000002"}
	other := Actor{Account: "10000000-0000-4000-8000-000000000002", Device: owner.Device}
	space := guest().Workspace
	exec("INSERT INTO bagyt.accounts(id) VALUES ($1),($2)", owner.Account, other.Account)
	exec("INSERT INTO bagyt.workspaces(id,owner_id,sync_until) VALUES ($1,$2,now()+interval '1 hour')", space, owner.Account)
	authorizeFixture(t, pool, space)
	for _, a := range []Actor{owner, tablet, other} {
		exec("INSERT INTO bagyt.devices(account_id,id) VALUES ($1,$2)", a.Account, a.Device)
	}
	issue := func(a Actor, ttl time.Duration) string {
		secret := make([]byte, 32)
		rand.Read(secret)
		digest := sha256.Sum256(secret)
		exec("INSERT INTO bagyt.device_sessions(token_hash,account_id,device_id,expires_at) VALUES ($1,$2,$3,$4)",
			digest[:], a.Account, a.Device, time.Now().Add(ttl))
		return base64.RawURLEncoding.EncodeToString(secret)
	}
	a, b, stranger := issue(owner, time.Hour), issue(tablet, time.Hour), issue(other, time.Hour)
	expired := issue(owner, -time.Minute)

	server := httptest.NewTLSServer(NativeSync(pool, func(d Document) bool {
		if d.ToolID == "bagyt-project" {
			return d.ToolVersion == "1.0" && json.Valid(d.Payload)
		}
		return d.SchemaVersion == 1 && d.ToolVersion == "1.0" &&
			((d.ToolID == "notes" && bytes.Equal(d.Payload, []byte("private note"))) ||
				((d.ToolID == "sources" || d.ToolID == "lyrics") && json.Valid(d.Payload)))
	}))
	defer server.Close()
	// Separate connection pools: no shared cookies, credentials or local cursor.
	clients := make(map[string]*http.Client)
	call := func(token, method, path, body, tag string, want int, versions ...string) string {
		t.Helper()
		client := clients[token]
		if client == nil {
			tr := server.Client().Transport.(*http.Transport).Clone()
			client = &http.Client{Transport: tr, Timeout: 5 * time.Second}
			clients[token] = client
			t.Cleanup(client.CloseIdleConnections)
		}
		req, err := http.NewRequestWithContext(ctx, method, server.URL+path, strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		for _, v := range versions {
			req.Header.Add("X-Bagyt-Project-Version", v)
		}
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		// These claims must never influence the server-side identity.
		req.Header.Set("X-Account-ID", owner.Account)
		req.Header.Set("X-Device-ID", owner.Device)
		if tag != "" {
			req.Header.Set("If-Match", tag)
		}
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if want == 200 && resp.Header.Get("X-Bagyt-Project-Version") != "2" {
			t.Fatal("missing authenticated version negotiation")
		}
		raw, err := io.ReadAll(resp.Body)
		if err != nil || resp.StatusCode != want || resp.Header.Get("Cache-Control") != "private, no-store" {
			t.Fatalf("%s %s: status %d want %d, err %v, response %s", method, path, resp.StatusCode, want, err, raw)
		}
		if want != 200 && (bytes.Contains(raw, []byte(space)) || bytes.Contains(raw, []byte("payload")) || len(raw) > 64) {
			t.Fatal("private data escaped in an error")
		}
		return strings.TrimSpace(string(raw))
	}
	const imports = "/v1/imports"
	feed := "/v1/changes?workspace=" + space + "&generation=1&limit=2&after="
	edit := "/v1/workspaces/" + space + "/projects/work-1/artifacts/text"
	for _, token := range []string{"", strings.Repeat("A", 43), expired} {
		call(token, "POST", imports, importBody, "", 401)
		call(token, "GET", feed+"0", "", "", 401)
	}
	call(stranger, "POST", imports, importBody, "", 403)
	call(a, "POST", imports, strings.Replace(importBody, "0d67867f", "1d67867f", 1), "", 400)
	call(a, "POST", imports, strings.Replace(importBody, "{", `{"account":"fake",`, 1), "", 400)
	call(a, "GET", feed+"0&after=2", "", "", 400)
	call(a, "GET", feed+"0&device="+tablet.Device, "", "", 400)
	call(a, "GET", feed+"1", "", "", 409)
	if got := call(a, "GET", feed+"0", "", "", 200); !strings.HasSuffix(got, `"after":"0","head":"0","changes":[]}`) {
		t.Fatal("failed import changed stream")
	}
	// Retry the identical manifest as if the first response were lost.
	call(a, "POST", imports, importBody, "", 200)
	ack := call(a, "POST", imports, importBody, "", 200)
	if ack != `{"digest":"0d67867f72674bb9a9257b4dc9efe74c434e7ca736fb049689bc3763f3f63140","firstChange":"1","lastChange":"3"}` {
		t.Fatalf("unexpected ACK %s", ack)
	}
	call(stranger, "GET", feed+"0", "", "", 403)
	var page wirePage
	first := call(b, "GET", feed+"0", "", "", 200)
	if json.Unmarshal([]byte(first), &page) != nil || page.After != 2 || page.Head != 3 || len(page.Changes) != 2 ||
		!bytes.Equal(page.Changes[0].Payload, guest().Projects[0].Artifacts[0].Payload) {
		t.Fatalf("unexpected first page %s", first)
	}
	if call(b, "GET", feed+"0", "", "", 200) != first {
		t.Fatal("replay diverged")
	}
	for _, tag := range []string{"", "*", `W/"1"`, `"1","2"`, `"01"`} {
		call(b, "PUT", edit, editBody, tag, 428)
	}
	call(stranger, "PUT", edit, editBody, `"1"`, 403)
	call(b, "PUT", edit, strings.Replace(editBody, "1.0", "9.0", 1), `"1"`, 400)
	for range 2 {
		if call(b, "PUT", edit, editBody, `"1"`, 200) != `{"revision":"2","change":"4"}` {
			t.Fatal("mutation replay did not preserve receipt")
		}
	}
	call(a, "PUT", edit, editBody, `"1"`, 412)
	call(b, "PUT", edit, strings.Replace(editBody, "IlEy", "IlEz", 1), `"1"`, 409)
	// A must start from its own cursor, not B's cursor or the import ACK.
	// Both sessions fetch until caught up, without transferring a project file.
	for token, after := range map[string]int64{a: 0, b: page.After} {
		var incoming wirePage
		for after < 4 {
			raw := call(token, "GET", feed+fmt.Sprint(after), "", "", 200)
			if json.Unmarshal([]byte(raw), &incoming) != nil || len(incoming.Changes) != 2 ||
				incoming.After != after+2 || incoming.Head != 4 || incoming.Changes[0].Change != after+1 {
				t.Fatalf("unexpected catch-up page: %s", raw)
			}
			after = incoming.After
			if after == incoming.Head {
				break
			}
		}
		if incoming.Changes[0].Project != "work-2" || incoming.Changes[1].Revision != 2 ||
			string(incoming.Changes[1].Payload) != `{"title":"Q2"}` {
			t.Fatal("did not receive tablet revision")
		}
	}
	// A stale tab could send a queued v2 manifest from a newer app even if
	// the workspace has not yet seen any v2 data. No partial imports.
	const upgrade = `{"error":"upgrade_required"}`
	const plan = `{"v":1,"id":"p","title":"Plan","room":{"width":10,"depth":10},"items":[]}`
	const guide = `{"v":2,"id":"g","title":"Guide","extensions":{"x":{"a":9007199254740993}}}`
	const planKey = "60000000-0000-4000-8000-000000000003"
	const guideKey = "60000000-0000-4000-8000-000000000004"
	manifest := func(schema int32, body, key, kind, rev string) string {
		t.Helper()
		s := GuestSnapshot{Workspace: space, Generation: 1, ImportID: "50000000-0000-4000-8000-000000000002"}
		wire := wireImport{Workspace: space, Generation: 1, ImportID: s.ImportID}
		for i, d := range []Document{
			{"document", "bagyt-project", "1.0", 1, []byte(plan)},
			{"document", "bagyt-project", "1.0", schema, []byte(body)},
		} {
			id := []string{planKey, key}[i]
			s.Projects = append(s.Projects, GuestProject{id, kind, rev, []Document{d}})
			wire.Projects = append(wire.Projects, wireProject{id, kind, rev, []wireDocument{wireDocument(d)}})
		}
		sum, err := s.Fingerprint()
		if err != nil {
			t.Fatal(err)
		}
		wire.Digest = fmt.Sprintf("%x", sum)
		data, err := json.Marshal(wire)
		if err != nil {
			t.Fatal(err)
		}
		return string(data)
	}
	mixed := manifest(2, guide, guideKey, "workspace", "1.0")
	// The generic store permits these, but the app cannot consume them.
	// Each manifest has a valid digest and must be rejected before commit.
	call(a, "POST", imports, manifest(2, guide, "work-4", "workspace", "1.0"), "", 400, "2")
	call(a, "POST", imports, manifest(2, guide, guideKey, "other", "1.0"), "", 400, "2")
	call(a, "POST", imports, manifest(2, guide, guideKey, "workspace", "2.0"), "", 400, "2")
	for _, headers := range [][]string{{""}, {"0"}, {"02"}, {"2", "2"}, {"1, 2"}, {"3"}} {
		call(a, "GET", feed+"4", "", "", 400, headers...)
	}
	call(a, "POST", imports, manifest(1, guide, guideKey, "workspace", "1.0"), "", 400, "2") // valid digest, false schema
	invalidPlan := strings.Replace(plan, `{"width":10,"depth":10}`, `{}`, 1)
	call(a, "POST", imports, manifest(1, invalidPlan, guideKey, "workspace", "1.0"), "", 400, "2")
	ambiguous := strings.Replace(guide, `"v":2`, `"v":1,"\u0076":2`, 1)
	call(a, "POST", imports, manifest(2, ambiguous, guideKey, "workspace", "1.0"), "", 400, "2")
	call(stranger, "POST", imports, mixed, "", 403)
	if call(b, "POST", imports, mixed, "", 409) != upgrade {
		t.Fatal("legacy client sent a v2 import")
	}
	call(b, "GET", feed+"4", "", "", 200, "1")
	ack = call(a, "POST", imports, mixed, "", 200, "2")
	if !strings.HasSuffix(ack, `"firstChange":"5","lastChange":"6"}`) {
		t.Fatal("rejected import wrote changes")
	}
	// No per-client filtered pages, even for a cursor before the first
	// v2 document. No mutation, acknowledgment or identity leak either.
	for _, got := range []string{
		call(b, "GET", feed+"0", "", "", 409),
		call(b, "GET", feed+"4", "", "", 409, "1"),
		call(b, "POST", imports, importBody, "", 409),
		call(a, "PUT", edit, editBody, `"2"`, 409),
	} {
		if got != upgrade {
			t.Fatal("expected only upgrade_required")
		}
	}
	call(stranger, "GET", feed+"4", "", "", 403)
	call(stranger, "GET", feed+"4", "", "", 403, "2")
	if call(a, "POST", imports, mixed, "", 200, "2") != ack {
		t.Fatal("replay after upgrade changed the receipt")
	}
	update := func(v int32, payload string) string {
		t.Helper()
		data, err := json.Marshal(wireMutation{1, "40000000-0000-4000-8000-000000000003",
			"bagyt-project", "1.0", v, []byte(payload)})
		if err != nil {
			t.Fatal(err)
		}
		return string(data)
	}
	guidePath := "/v1/workspaces/" + space + "/projects/" + guideKey + "/artifacts/document"
	call(b, "PUT", guidePath, update(1, plan), `"1"`, 400, "2") // downgrade
	call(b, "PUT", guidePath, update(1, guide), `"1"`, 400, "2")
	call(b, "PUT", guidePath, update(2, ambiguous), `"1"`, 400, "2")
	call(b, "PUT", strings.Replace(guidePath, guideKey, planKey, 1), update(2, guide), `"1"`, 400, "2")
	raw := call(b, "GET", feed+"4", "", "", 200, "2")
	if json.Unmarshal([]byte(raw), &page) != nil || page.After != 6 || page.Head != 6 || len(page.Changes) != 2 ||
		page.Changes[0].SchemaVersion != 1 || string(page.Changes[0].Payload) != plan ||
		page.Changes[1].SchemaVersion != 2 || string(page.Changes[1].Payload) != guide {
		t.Fatal("mixed page lost or re-encoded after upgrade")
	}
	modified := strings.Replace(guide, "Guide", "Updated", 1)
	if call(b, "PUT", guidePath, update(2, modified), `"1"`, 200, "2") != `{"revision":"2","change":"7"}` {
		t.Fatal("upgraded edit lost its revision")
	}
	raw = call(a, "GET", feed+"6", "", "", 200, "2")
	if json.Unmarshal([]byte(raw), &page) != nil || page.After != 7 || page.Head != 7 ||
		len(page.Changes) != 1 || string(page.Changes[0].Payload) != modified {
		t.Fatal("failed to resume from the retained cursor")
	}
	t.Log("v1 → mixed v1/v2: stale access refused without data or cursor, upgraded resume and replay exact")

	// Resolve then revoke before entering the transaction: no stale admission.
	req := httptest.NewRequest("GET", server.URL+feed+"0", nil)
	req.Header.Set("Authorization", "Bearer "+b)
	actor, err := resolveSession(req, pool)
	if err != nil {
		t.Fatal(err)
	}
	exec("UPDATE bagyt.device_sessions SET revoked_at=now() WHERE device_id=$1", tablet.Device)
	if _, err = Changes(ctx, pool, actor, Cursor{space, 1, 0}, 1); !errors.Is(err, errSession) {
		t.Fatal("revoked session still admitted inside transaction")
	}
	call(b, "GET", feed+"0", "", "", 401)
	call(b, "PUT", edit, editBody, `"1"`, 401)
	call(a, "GET", feed+"4", "", "", 200, "2")
	exec("UPDATE bagyt.devices SET revoked_at=now() WHERE account_id=$1 AND id=$2", owner.Account, owner.Device)
	call(a, "POST", imports, importBody, "", 403)
	call(a, "GET", feed+"0", "", "", 403)
}
