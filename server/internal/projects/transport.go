package projects

import (
	"bytes"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

// NativeSync is deliberately not mounted by cmd/bagyt. It needs a trusted
// tool registry validating exact payloads and a TLS server with bounded IO.
// Browser cookies and guest uploads without an authenticated destination are
// not supported by this handler.
func NativeSync(pool *pgxpool.Pool, allow func(Document) bool) http.Handler {
	return syncAPI{pool: pool, allow: allow, authenticate: resolveSession}.handler()
}

// managedNativeSync is a private, scope-bound peer of WebSync. No cookie or
// browser origin is accepted and the check cannot be downgraded by omitting
// X-Bagyt-Sync. The production command does not mount either managed handler.
func managedNativeSync(pool *pgxpool.Pool, allow func(Document) bool) http.Handler {
	auth := func(r *http.Request, db *pgxpool.Pool) (Actor, error) {
		if len(r.Header.Values("Cookie")) != 0 || len(r.Header.Values("Origin")) != 0 {
			return Actor{}, errSession
		}
		a, err := resolveSession(r, db)
		if err != nil {
			return Actor{}, err
		}
		scope := r.Header.Values("X-Bagyt-Sync")
		want := a.Account + ":" + a.Device
		if r.Method == http.MethodGet && r.URL.Path == "/v1/session" {
			want = "managed-session:1"
		}
		if len(scope) != 1 || scope[0] != want {
			return Actor{}, ErrDenied
		}
		return a, nil
	}
	api := syncAPI{pool: pool, allow: allow, authenticate: auth}
	api.session = api.destination
	return api.handler()
}

func (s syncAPI) handler() http.Handler {
	mux := http.NewServeMux()
	if s.session != nil {
		mux.HandleFunc("GET /v1/session", s.protected(s.session))
	}
	mux.HandleFunc("POST /v1/imports", s.protected(s.importGuest))
	mux.HandleFunc("GET /v1/changes", s.protected(s.changes))
	mux.HandleFunc("PUT /v1/workspaces/{workspace}/projects/{project}/artifacts/{artifact}", s.protected(s.commit))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if s.pool == nil || s.allow == nil || s.authenticate == nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		mux.ServeHTTP(w, r)
	})
}

type syncAPI struct {
	pool         *pgxpool.Pool
	allow        func(Document) bool
	authenticate func(*http.Request, *pgxpool.Pool) (Actor, error)
	session      func(http.ResponseWriter, *http.Request, Actor) (any, error)
}

var errPrecondition = errors.New("strong revision required")

const projectVersionHeader = "X-Bagyt-Project-Version"
const maxProjectVersion = 2

func projectVersion(h http.Header) (int32, error) {
	values := h.Values(projectVersionHeader)
	if len(values) == 0 {
		return 1, nil // clients released before version negotiation
	}
	if len(values) == 1 {
		if n, ok := decimal(values[0]); ok && n >= 1 && n <= maxProjectVersion {
			return int32(n), nil
		}
	}
	return 0, ErrInvalid
}

func (s syncAPI) protected(handle func(http.ResponseWriter, *http.Request, Actor) (any, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		a, err := s.authenticate(r, s.pool)
		var result any
		if err == nil {
			a.syncVersion, err = projectVersion(r.Header)
		}
		if err == nil {
			w.Header().Set(projectVersionHeader, strconv.Itoa(maxProjectVersion))
			result, err = handle(w, r, a)
		}
		w.Header().Set("Content-Type", "application/json")
		if err != nil {
			status, code := http.StatusServiceUnavailable, "unavailable"
			switch {
			case errors.Is(err, errSession):
				w.Header().Set("WWW-Authenticate", "Bearer")
				status, code = http.StatusUnauthorized, "session_required"
			case errors.Is(err, ErrDenied):
				status, code = http.StatusForbidden, "denied"
			case errors.Is(err, ErrInvalid):
				status, code = http.StatusBadRequest, "invalid"
			case errors.Is(err, errSize):
				status, code = http.StatusRequestEntityTooLarge, "too_large"
			case errors.Is(err, errMedia):
				status, code = http.StatusUnsupportedMediaType, "unsupported"
			case errors.Is(err, errPrecondition):
				status, code = http.StatusPreconditionRequired, "revision_required"
			case errors.Is(err, errUpgrade):
				status, code = http.StatusConflict, "upgrade_required"
			case errors.Is(err, ErrCursor):
				status, code = http.StatusConflict, "resnapshot"
			case errors.Is(err, ErrReuse):
				status, code = http.StatusConflict, "id_reused"
			case errors.Is(err, ErrConflict):
				status, code = http.StatusConflict, "already_exists"
				if r.Method == http.MethodPut {
					status, code = http.StatusPreconditionFailed, "revision_conflict"
				}
			}
			w.WriteHeader(status)
			result = map[string]string{"error": code}
		}
		// If the connection is lost, the client must retry the original ID.
		_ = json.NewEncoder(w).Encode(result)
	}
}

func (s syncAPI) admit(d Document) error {
	if d.ToolID == "bagyt-project" && !validProjectEnvelope(d) {
		return ErrInvalid
	}
	d.Payload = bytes.Clone(d.Payload)
	if !s.allow(d) {
		return ErrInvalid
	}
	return nil
}

func (s syncAPI) importGuest(w http.ResponseWriter, r *http.Request, a Actor) (any, error) {
	if r.URL.RawQuery != "" {
		return nil, ErrInvalid
	}
	var body wireImport
	if err := readJSON(w, r, 6<<20, &body); err != nil {
		return nil, err
	}
	snapshot := GuestSnapshot{Workspace: body.Workspace, Generation: body.Generation, ImportID: body.ImportID}
	for _, p := range body.Projects {
		project := GuestProject{Project: p.Project, ContentID: p.ContentID, ContentRevision: p.ContentRevision}
		for _, d := range p.Artifacts {
			project.Artifacts = append(project.Artifacts, Document(d))
		}
		snapshot.Projects = append(snapshot.Projects, project)
	}
	sum, err := snapshot.Fingerprint()
	if err != nil || hex.EncodeToString(sum[:]) != body.Digest {
		return nil, ErrInvalid
	}
	for _, p := range snapshot.Projects {
		for _, d := range p.Artifacts {
			// This codec sends exactly one document per generated destination
			// UUID. Match parsePage, not the broader generic store contract.
			if d.ToolID == "bagyt-project" && (!validID(p.Project) || len(p.Artifacts) != 1 ||
				p.ContentID != "workspace" || p.ContentRevision != "1.0") {
				return nil, ErrInvalid
			}
			if err := s.admit(d); err != nil {
				return nil, err
			}
		}
	}
	ack, err := ImportGuest(r.Context(), s.pool, a, snapshot)
	if err != nil {
		return nil, err
	}
	return wireAck{hex.EncodeToString(ack.Digest[:]), ack.FirstChange, ack.LastChange}, nil
}

func decimal(raw string) (int64, bool) {
	n, err := strconv.ParseInt(raw, 10, 64)
	return n, err == nil && n >= 0 && raw == strconv.FormatInt(n, 10)
}

func (s syncAPI) commit(w http.ResponseWriter, r *http.Request, a Actor) (any, error) {
	if r.URL.RawQuery != "" || len(r.Header.Values("If-None-Match")) > 0 {
		return nil, ErrInvalid
	}
	tag := r.Header.Get("If-Match")
	base, ok := decimal(strings.Trim(tag, `"`))
	if len(r.Header.Values("If-Match")) != 1 || !ok || base == 0 || tag != `"`+strconv.FormatInt(base, 10)+`"` {
		return nil, errPrecondition
	}
	var body wireMutation
	if err := readJSON(w, r, 2<<20, &body); err != nil {
		return nil, err
	}
	m := Mutation{
		Workspace: r.PathValue("workspace"), Project: r.PathValue("project"), Artifact: r.PathValue("artifact"),
		Operation: body.Operation, Generation: body.Generation, Base: base, ToolID: body.ToolID,
		ToolVersion: body.ToolVersion, SchemaVersion: body.SchemaVersion, Payload: body.Payload,
	}
	if err := m.validate(a); err != nil {
		return nil, err
	}
	if err := s.admit(m.document()); err != nil {
		return nil, err
	}
	ack, err := Commit(r.Context(), s.pool, a, m)
	if err != nil {
		return nil, err
	}
	return wireReceipt{ack.Revision, ack.Change}, nil
}

func (s syncAPI) changes(_ http.ResponseWriter, r *http.Request, a Actor) (any, error) {
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil || len(q) != 4 || r.Method != http.MethodGet || r.ContentLength != 0 {
		return nil, ErrInvalid
	}
	for _, name := range []string{"workspace", "generation", "after", "limit"} {
		if len(q[name]) != 1 {
			return nil, ErrInvalid
		}
	}
	generation, g := decimal(q.Get("generation"))
	after, c := decimal(q.Get("after"))
	limit, n := decimal(q.Get("limit"))
	if !g || !c || !n || limit > 8 {
		return nil, ErrInvalid
	}
	page, err := Changes(r.Context(), s.pool, a, Cursor{q.Get("workspace"), generation, after}, int(limit))
	if err != nil {
		return nil, err
	}
	out := wirePage{page.Next.Workspace, generation, page.Next.After, page.Head, make([]wireChange, len(page.Changes))}
	for i, change := range page.Changes {
		out.Changes[i] = wireChange{change.Project, change.ContentID, change.ContentRevision,
			wireDocument(change.Document), wireReceipt(change.Receipt)}
	}
	return out, nil
}
