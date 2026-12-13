package projects

import (
	"bufio"
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"bagyt.local/server/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Actual application storage module, browser, Go TLS handlers and temporary
// PostgreSQL. Never mount fixture, seed users or return secrets in cmd/bagyt.
func TestBrowserSync(t *testing.T) {
	if os.Getenv("BAGYT_WEB_SYNC") != "1" {
		t.Skip("explicit BAGYT_WEB_SYNC=1, Playwright and an isolated PG bin directory required")
	}
	pool := database(t)
	ctx := t.Context()
	if err := migrations.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	child, guardian, space := managedFixture(t, pool)
	tablet, err := enrollDevice(ctx, pool, guardian, space, 1)
	if err != nil {
		t.Fatal(err)
	}
	sessions := make([]map[string]string, 0, 2)
	for _, actor := range []Actor{child, tablet} {
		c, err := IssueWebSession(ctx, pool, actor, 5*time.Minute)
		if err != nil || !c.Secure || !c.HttpOnly || c.Path != "/" || c.Domain != "" ||
			c.SameSite != http.SameSiteStrictMode || c.MaxAge != 300 {
			t.Fatal("web session cookie", err)
		}
		sessions = append(sessions, map[string]string{
			"account": actor.Account, "device": actor.Device, "workspace": space, "generation": "1",
			"value": c.Value, "name": c.Name,
		})
	}
	// Refuse unknown schemas; the browser runs the actual project codec.
	// This limited fixture registry is not a release tool validator.
	accept := func(d Document) bool {
		return d.Artifact == "document" && d.ToolID == "bagyt-project" && d.ToolVersion == "1.0" &&
			(d.SchemaVersion == 1 || d.SchemaVersion == 2) && json.Valid(d.Payload)
	}
	mux := http.NewServeMux()
	server := httptest.NewUnstartedServer(mux)
	origin := "https://" + server.Listener.Addr().String()
	sync := WebSync(pool, accept, origin)
	var firstPost, firstPut, withdrawn, leakedBody atomic.Bool
	native := nativePeer(t, pool, guardian, space, accept, &withdrawn)
	mux.HandleFunc("/v1/", func(w http.ResponseWriter, r *http.Request) {
		if withdrawn.Load() && r.Method != http.MethodGet {
			leakedBody.Store(true)
		}
		response := httptest.NewRecorder()
		sync.ServeHTTP(response, r)
		// Simulate a gateway losing the first successful response *after* commit.
		if response.Code == 200 && ((r.Method == "POST" && !firstPost.Swap(true)) ||
			(r.Method == "PUT" && !firstPut.Swap(true))) {
			w.WriteHeader(503)
			return
		}
		for k, values := range response.Header() {
			w.Header()[k] = values
		}
		w.WriteHeader(response.Code)
		_, _ = w.Write(response.Body.Bytes())
	})
	mux.HandleFunc("GET /_store", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; connect-src 'self'")
		_, _ = w.Write([]byte("<!doctype html><title>BAĞYT: isolated contract test</title>"))
	})
	// Only the opt-in built SPA, confined to a dedicated build directory.
	// Never serve repository sources, directory listings or fixture controls.
	dist := os.Getenv("BAGYT_MANAGED_WEB_DIST")
	if dist != "" {
		cache, err := filepath.Abs("../../../.cache")
		if err != nil || !filepath.IsAbs(dist) || !strings.HasPrefix(filepath.Clean(dist), cache+string(os.PathSeparator)) {
			t.Fatal("BAGYT_MANAGED_WEB_DIST must be a build inside the repository .cache directory")
		}
		root, err := os.OpenRoot(dist)
		if err != nil {
			t.Fatal(err)
		}
		defer root.Close()
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				http.NotFound(w, r)
				return
			}
			name := strings.TrimPrefix(r.URL.Path, "/")
			if name == "" {
				name = "index.html"
			}
			if name != "index.html" && name != "sw.js" && !strings.HasPrefix(name, "assets/") {
				http.NotFound(w, r)
				return
			}
			f, err := root.Open(name)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			defer f.Close()
			info, err := f.Stat()
			if err != nil || !info.Mode().IsRegular() {
				http.NotFound(w, r)
				return
			}
			http.ServeContent(w, r, name, info.ModTime(), f)
		})
	}
	server.StartTLS()
	defer server.Close()
	key := sha256.Sum256(server.Certificate().RawSubjectPublicKeyInfo)
	input, err := json.Marshal(map[string]any{"origin": origin, "sessions": sessions,
		"pin": base64.StdEncoding.EncodeToString(key[:]), "portal": dist != ""})
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.CommandContext(ctx, "node", "../../../packages/project-store/test/account-browser.cjs")
	// The parent test controls consent through pipes. No fixture-only HTTP
	// route, query flag or browser credential can change a permission.
	in, err := cmd.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	var stderr, progress bytes.Buffer
	cmd.Stderr = &stderr
	if err = cmd.Start(); err != nil {
		t.Fatal(err)
	}
	if _, err = in.Write(append(input, '\n')); err != nil {
		_ = in.Close()
		_ = cmd.Wait()
		t.Fatal(err)
	}
	lines := bufio.NewScanner(stdout)
	lines.Buffer(make([]byte, 4096), 8<<20)
	var controlErr error
	for lines.Scan() {
		if controlErr != nil {
			continue
		}
		if line := lines.Text(); strings.HasPrefix(line, "#native ") {
			reply, bridgeErr := native(strings.TrimPrefix(line, "#native "))
			if bridgeErr != nil {
				controlErr = bridgeErr
				_ = in.Close()
				continue
			}
			if _, err := in.Write(append(reply, '\n')); err != nil {
				controlErr = err
			}
			continue
		}
		if lines.Text() != "#withdraw" {
			progress.WriteString(lines.Text() + "\n")
			continue
		}
		withdrawn.Store(true)
		controlErr = withdrawSync(ctx, pool, guardian, space, 1)
		if controlErr == nil {
			_, controlErr = in.Write([]byte("withdrawn\n"))
		}
		if controlErr != nil {
			_ = in.Close()
		}
		// Native reconnect after withdrawal must be denied by the actual
		// handler, not by prematurely closing this private control pipe.
	}
	_ = in.Close()
	err = cmd.Wait()
	out := append(progress.Bytes(), stderr.Bytes()...)
	for _, s := range sessions {
		if bytes.Contains(out, []byte(s["value"])) {
			t.Fatal("unexpected credential in test output")
		}
	}
	t.Log(string(out))
	if err != nil || controlErr != nil || lines.Err() != nil || !firstPost.Load() || !firstPut.Load() ||
		!withdrawn.Load() || leakedBody.Load() {
		t.Fatal("browser round trip", err, controlErr, lines.Err(), "stale upload", leakedBody.Load())
	}
	// +3 revisions/receipts: Web race, native resolution, identity recovery.
	wantImports, wantRevisions := 1, 8
	if os.Getenv("BAGYT_NATIVE_GUEST_TEST") != "" {
		wantImports++
		wantRevisions++
	}
	if dist != "" {
		wantImports++
		wantRevisions++
	}
	var imports, revisions, receipts int
	if err := pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM bagyt.guest_imports),
        (SELECT count(*) FROM bagyt.artifact_revisions), (SELECT count(*) FROM bagyt.receipts)`).
		Scan(&imports, &revisions, &receipts); err != nil || imports != wantImports || revisions != wantRevisions || receipts != 6 {
		t.Fatalf("unexpected server state: imports=%d revisions=%d receipts=%d err=%v", imports, revisions, receipts, err)
	}
}

// This private Go host is the only process holding the native bearer and
// server trust roots. Browser-controlled data cannot select a URL, verb,
// headers, token, recipient, or database. No test route changes permissions.
func nativePeer(t *testing.T, pool *pgxpool.Pool, guardian Actor, space string, accept func(Document) bool, withdrawn *atomic.Bool) func(string) ([]byte, error) {
	t.Helper()
	ctx := t.Context()
	var actors [2]Actor
	var tokens [2]string
	for i := range actors {
		actor, err := enrollDevice(ctx, pool, guardian, space, 1)
		if err != nil {
			t.Fatal(err)
		}
		secret := make([]byte, 32)
		rand.Read(secret)
		hash := sha256.Sum256(secret)
		if _, err = pool.Exec(ctx, `INSERT INTO bagyt.device_sessions(token_hash,account_id,device_id,expires_at)
            VALUES ($1,$2,$3,clock_timestamp()+interval '5 minutes')`, hash[:], actor.Account, actor.Device); err != nil {
			t.Fatal(err)
		}
		actors[i], tokens[i] = actor, base64.RawURLEncoding.EncodeToString(secret)
	}
	server := httptest.NewTLSServer(managedNativeSync(pool, accept))
	t.Cleanup(server.Close)
	client := server.Client()
	client.Timeout = 10 * time.Second
	client.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	active := 0
	return func(line string) ([]byte, error) {
		// Only accepted from the parent harness, never from the renderer.
		switch line {
		case "rotate":
			active = 1
			return []byte("rotated"), nil
		case "restore":
			active = 0
			return []byte("restored"), nil
		}
		var call struct {
			Action, Version, Project, Base, After string
			Limit                                 int
			Target                                struct{ Account, Device, Workspace, Generation string }
			Body                                  json.RawMessage
		}
		dec := json.NewDecoder(strings.NewReader(line))
		dec.DisallowUnknownFields()
		if dec.Decode(&call) != nil || dec.Decode(&struct{}{}) != io.EOF || call.Version != "2" {
			return nil, ErrInvalid
		}
		a := actors[active]
		method, path, scope := "GET", "", a.Account+":"+a.Device
		if call.Action != "session" && (call.Target.Account != a.Account || call.Target.Device != a.Device ||
			call.Target.Workspace != space || call.Target.Generation != "1") {
			return nil, ErrDenied
		}
		switch call.Action {
		case "session":
			path, scope = "/v1/session", "managed-session:1"
		case "changes":
			if _, ok := decimal(call.After); !ok || call.Limit < 1 || call.Limit > 4 {
				return nil, ErrInvalid
			}
			params := url.Values{"workspace": {space}, "generation": {"1"}, "after": {call.After}, "limit": {strconv.Itoa(call.Limit)}}
			path = "/v1/changes?" + params.Encode()
		case "imports":
			method, path = "POST", "/v1/imports"
		case "commit":
			if n, ok := decimal(call.Base); !ok || n < 1 || !validID(call.Project) {
				return nil, ErrInvalid
			}
			method, path = "PUT", "/v1/workspaces/"+space+"/projects/"+call.Project+"/artifacts/document"
		default:
			return nil, ErrInvalid
		}
		if (method == "GET") != (len(call.Body) == 0) {
			return nil, ErrInvalid
		}
		if method != "GET" && (withdrawn.Load() || active != 0) {
			return nil, ErrDenied // even an attempted stale IPC upload fails the test
		}
		req, err := http.NewRequestWithContext(ctx, method, server.URL+path, bytes.NewReader(call.Body))
		if err != nil {
			return nil, err
		}
		req.Header.Set("X-Bagyt-Sync", scope)
		req.Header.Set(projectVersionHeader, call.Version)
		req.Header.Set("Authorization", "Bearer "+tokens[active])
		if method != "GET" {
			req.Header.Set("Content-Type", "application/json")
		}
		if method == "PUT" {
			req.Header.Set("If-Match", `"`+call.Base+`"`)
		}
		resp, err := client.Do(req)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()
		body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
		if err != nil {
			return nil, err
		}
		return json.Marshal(map[string]any{
			"status": resp.StatusCode, "version": resp.Header.Get(projectVersionHeader), "body": string(body),
		})
	}
}
