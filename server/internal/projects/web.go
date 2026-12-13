package projects

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const webCookie = "__Host-bagyt"

func webHash(token []byte) [32]byte {
	// A Web session cannot be replayed as a NativeSync bearer or vice versa.
	return sha256.Sum256(append([]byte("bagyt:web:1:"), token...))
}

// IssueWebSession is an internal handoff *after* identity and device verification.
// No user-controlled route may supply this Actor. Sync permission is still checked
// independently for every workspace read, mutation and replay.
func IssueWebSession(ctx context.Context, pool *pgxpool.Pool, verified Actor, lifetime time.Duration) (*http.Cookie, error) {
	if !validID(verified.Account) || !validID(verified.Device) || lifetime < time.Second || lifetime > 24*time.Hour {
		return nil, ErrInvalid
	}
	token := make([]byte, 32)
	rand.Read(token)
	hash := webHash(token)
	seconds := int(lifetime / time.Second)
	err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		// Take the same lock as withdrawal BEFORE inserting the new session.
		// Guardians can have no workspace; they never gain project access.
		rows, err := tx.Query(ctx, `SELECT id::text,generation FROM bagyt.workspaces
            WHERE owner_id=$1 ORDER BY id LIMIT 2 FOR SHARE`, verified.Account)
		if err != nil {
			return err
		}
		type owned struct {
			space      string
			generation int64
		}
		spaces, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (owned, error) {
			var s owned
			err := row.Scan(&s.space, &s.generation)
			return s, err
		})
		if err != nil {
			return err
		}
		if len(spaces) > 1 {
			return ErrDenied // no implicit choice between destinations
		}
		if len(spaces) == 1 {
			if err := checkManaged(ctx, tx, spaces[0].space, spaces[0].generation); err != nil {
				return err
			}
		}
		if verified.session != nil {
			if err := verified.checkSession(ctx, tx); err != nil {
				return err
			}
		}
		tag, err := tx.Exec(ctx, `INSERT INTO bagyt.device_sessions(token_hash,account_id,device_id,expires_at)
        SELECT $1,a.id,d.id,clock_timestamp()+make_interval(secs=>$4)
        FROM bagyt.accounts a JOIN bagyt.devices d ON d.account_id=a.id
        WHERE a.id=$2 AND d.id=$3 AND a.disabled_at IS NULL AND d.revoked_at IS NULL FOR SHARE OF a,d`,
			hash[:], verified.Account, verified.Device, seconds)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrDenied
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &http.Cookie{Name: webCookie, Value: base64.RawURLEncoding.EncodeToString(token), Path: "/",
		Secure: true, HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: seconds}, nil
}

// WebSync uses an explicitly configured HTTPS origin, no CORS or proxy headers.
// Not mounted by cmd/bagyt until identity, consent and the tool registry are ready.
func WebSync(pool *pgxpool.Pool, allow func(Document) bool, origin string) http.Handler {
	u, err := url.Parse(origin)
	if err != nil || u.Scheme != "https" || u.Hostname() != "127.0.0.1" || u.Port() == "" || origin != "https://"+u.Host {
		return syncAPI{}.handler()
	}
	auth := func(r *http.Request, db *pgxpool.Pool) (Actor, error) {
		if r.TLS == nil || r.Host != u.Host || len(r.Header.Values("Authorization")) != 0 {
			return Actor{}, errSession
		}
		// GET may omit Origin. A non-simple header is mandatory even on reads.
		origins := r.Header.Values("Origin")
		if (len(origins) != 0 || r.Method != http.MethodGet) && (len(origins) != 1 || origins[0] != origin) {
			return Actor{}, ErrDenied
		}
		scope := r.Header.Values("X-Bagyt-Sync")
		cookies := r.CookiesNamed(webCookie)
		if len(scope) != 1 || len(cookies) != 1 || len(cookies[0].Value) != 43 {
			return Actor{}, errSession
		}
		token, err := base64.RawURLEncoding.Strict().DecodeString(cookies[0].Value)
		if err != nil || len(token) != 32 {
			return Actor{}, errSession
		}
		a, err := sessionActor(r, db, webHash(token))
		if err != nil {
			return Actor{}, err
		}
		if r.Method == http.MethodGet && r.URL.Path == "/v1/session" && scope[0] == "managed-session:1" {
			return a, nil
		}
		// Scope is a stale-tab guard, never authority. A rotated cookie for
		// another device cannot replay the old device's pending operations.
		if !strings.EqualFold(scope[0], a.Account+":"+a.Device) {
			return Actor{}, ErrDenied
		}
		return a, nil
	}
	api := syncAPI{pool: pool, allow: allow, authenticate: auth}
	api.session = api.destination
	return api.handler()
}

// Resolve a unique active destination from the HttpOnly session alone. Never
// read a project, issue credentials, grant permission or infer a family here.
func (s syncAPI) destination(_ http.ResponseWriter, r *http.Request, a Actor) (any, error) {
	if r.Method != http.MethodGet || r.URL.RawQuery != "" || r.ContentLength != 0 ||
		r.Header.Get("X-Bagyt-Sync") != "managed-session:1" {
		return nil, ErrInvalid
	}
	ctx := r.Context()
	var workspace string
	var generation int64
	err := s.pool.QueryRow(ctx, `SELECT min(id::text),min(generation) FROM bagyt.workspaces
        WHERE owner_id=$1 HAVING count(*)=1`, a.Account).Scan(&workspace, &generation)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrDenied
	}
	if err != nil {
		return nil, err
	}
	if err := workspaceTx(ctx, s.pool, a, workspace, generation, false, func(pgx.Tx, int64) error { return nil }); err != nil {
		return nil, err
	}
	return map[string]string{"account": a.Account, "device": a.Device, "workspace": workspace,
		"generation": strconv.FormatInt(generation, 10)}, nil
}
