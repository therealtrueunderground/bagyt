package main

import (
	"context"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestProbes(t *testing.T) {
	ok := false
	calls := 0
	mux := health(func(ctx context.Context) error {
		calls++
		if _, deadline := ctx.Deadline(); !deadline {
			t.Fatal("probe needs a deadline")
		}
		if !ok {
			return errors.New("internal PostgreSQL error: secret")
		}
		return nil
	})
	for _, c := range []struct {
		path, method string
		status       int
	}{
		{"/livez", "GET", 204}, {"/readyz", "GET", 503},
		{"/v1/projects", "GET", 404}, {"/readyz", "POST", 405},
		{"/v1/changes", "GET", 404}, {"/v1/imports", "POST", 404},
		{"/v1/session", "GET", 404}, {"/v1/family", "GET", 404},
		{"/v1/workspaces/w/projects/p/artifacts/a", "PUT", 404},
		{"/readyz", "GET", 204},
	} {
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, httptest.NewRequest(c.method, c.path, nil))
		if res.Code != c.status || strings.Contains(res.Body.String(), "secret") {
			t.Fatalf("%v: %d, %q", c, res.Code, res.Body)
		}
		if c.status == 503 {
			ok = true
		}
	}
	if calls != 2 {
		t.Fatalf("unexpected checks: %d", calls)
	}
}

func TestExplicitConfiguration(t *testing.T) {
	if run(context.Background(), nil, "") == nil || run(context.Background(), []string{"migrate"}, "") == nil {
		t.Fatal("missing explicit command or DSN")
	}
	if err := run(context.Background(), []string{"serve"}, "postgres://secret@host:badport/"); err == nil || strings.Contains(err.Error(), "secret") {
		t.Fatal("invalid DSN not sanitized")
	}
}
