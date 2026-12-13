package projects

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"bagyt.local/server/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
)

var owner = Actor{Account: "10000000-0000-4000-8000-000000000001", Device: "20000000-0000-4000-8000-000000000001"}

func mutation() Mutation {
	return Mutation{Workspace: "30000000-0000-4000-8000-000000000001", Project: "room-1", Artifact: "layout",
		Operation: "40000000-0000-4000-8000-000000000001", Generation: 1, ToolID: "layout", ToolVersion: "1.0.0", SchemaVersion: 1, Payload: []byte("sample")}
}

func TestPlanFloorCoveringEnvelope(t *testing.T) {
	const sample = `{"v":1,"id":"test","title":"Оқу","room":{"width":460,"depth":330},"items":[{"id":"table1","kind":"table","label":"Үстел","x":0,"y":0,"width":80,"depth":140}],"extensions":{"plan-rugs-v1":[{"kind":"rug","id":"r","label":"Кілем","width":180,"depth":150,"x":0,"y":0}],"next":{"x":1.00000000000000000001}}}`
	doc := Document{Artifact: "document", SchemaVersion: 1, Payload: []byte(sample)}
	if !validProjectEnvelope(doc) || string(doc.Payload) != sample {
		t.Fatal("floor covering rejected or opaque document changed")
	}
}

func TestEnvelope(t *testing.T) {
	m := mutation()
	if err := m.validate(owner); err != nil {
		t.Fatal(err)
	}
	if err := m.validate(Actor{}); !errors.Is(err, ErrInvalid) {
		t.Fatal("missing actor")
	}
	for _, change := range []func(*Mutation){
		func(x *Mutation) { x.Base = -1 }, func(x *Mutation) { x.Payload = nil },
		func(x *Mutation) { x.Payload = make([]byte, (1<<20)+1) }, func(x *Mutation) { x.Generation = 0 },
		func(x *Mutation) { x.Project = "../anything" }, func(x *Mutation) { x.Operation = "" },
	} {
		bad := m
		change(&bad)
		if !errors.Is(bad.validate(owner), ErrInvalid) {
			t.Fatal("accepted invalid envelope")
		}
	}
	next := m
	next.Base++
	if m.digest() == next.digest() {
		t.Fatal("revision omitted from digest")
	}
	next = m
	next.Payload = []byte("sample ")
	if m.digest() == next.digest() {
		t.Fatal("bytes not distinguished")
	}
}

// Explicitly opt in with a PostgreSQL bin directory. Never read a developer's
// database URL. Use a new private directory and a Unix socket, no TCP listener.
func database(t *testing.T) *pgxpool.Pool {
	t.Helper()
	bin := os.Getenv("BAGYT_PG_BIN")
	if bin == "" {
		t.Skip("set BAGYT_PG_BIN to the directory with initdb and postgres")
	}
	if !filepath.IsAbs(bin) {
		t.Fatal("absolute BAGYT_PG_BIN required")
	}
	root, err := os.MkdirTemp("", "bg-")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := os.RemoveAll(root); err != nil {
			t.Error(err)
		}
	})
	data := filepath.Join(root, "cluster")
	init := exec.CommandContext(t.Context(), filepath.Join(bin, "initdb"), "-D", data, "-U", "bagyt_test", "-A", "trust", "-E", "UTF8", "--no-locale",
		"-c", "shared_buffers=8MB", "-c", "max_connections=10")
	if out, err := init.CombinedOutput(); err != nil {
		t.Fatalf("initdb: %v %s", err, out)
	}
	cmd := exec.Command(filepath.Join(bin, "postgres"), "-D", data, "-k", root, "-h", "", "-p", "5432")
	cmd.Stderr = os.Stderr
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = cmd.Process.Signal(os.Interrupt)
		if err := cmd.Wait(); err != nil {
			t.Error(err)
		}
	})
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig("host=" + root + " user=bagyt_test port=5432 dbname=postgres sslmode=disable pool_max_conns=6")
	if err != nil {
		t.Fatal(err)
	}
	if cfg.ConnConfig.Host != root || !filepath.IsAbs(root) || len(cfg.ConnConfig.Fallbacks) != 0 {
		t.Fatal("refusing any database outside the temporary Unix socket")
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	for {
		if err = pool.Ping(ctx); err == nil {
			return pool
		}
		if ctx.Err() != nil {
			t.Fatal(err)
		}
		time.Sleep(40 * time.Millisecond)
	}
}

func TestPostgres(t *testing.T) {
	pool := database(t)
	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()
	execSQL := func(sql string) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	if migrations.Ready(ctx, pool) == nil {
		t.Fatal("ready before migration")
	}
	done := make(chan error, 2)
	for range 2 {
		go func() { done <- migrations.Apply(ctx, pool) }()
	}
	for range 2 {
		if err := <-done; err != nil {
			t.Fatal(err)
		}
	}
	if err := migrations.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err := migrations.Ready(ctx, pool); err != nil {
		t.Fatal(err)
	}

	execSQL(`
  INSERT INTO bagyt.accounts(id) VALUES ('10000000-0000-4000-8000-000000000001');
  INSERT INTO bagyt.devices(account_id,id) SELECT id,'20000000-0000-4000-8000-000000000001' FROM bagyt.accounts;
  INSERT INTO bagyt.workspaces(id,owner_id) SELECT '30000000-0000-4000-8000-000000000001',id FROM bagyt.accounts;
  INSERT INTO bagyt.projects(workspace_id,id,content_id,content_revision) SELECT id,'room-1','room','1' FROM bagyt.workspaces;
  INSERT INTO bagyt.artifacts(workspace_id,project_id,id,tool_id) SELECT workspace_id,id,'layout','layout' FROM bagyt.projects;
  INSERT INTO bagyt.artifacts(workspace_id,project_id,id,tool_id) SELECT workspace_id,id,'note','layout' FROM bagyt.projects;
 `)
	m := mutation()
	check := func(a Actor, x Mutation, want Receipt, wantErr error) {
		t.Helper()
		got, err := Commit(ctx, pool, a, x)
		if !errors.Is(err, wantErr) || got != want {
			t.Fatalf("got %+v, %v; expected %+v, %v", got, err, want, wantErr)
		}
	}
	check(owner, m, Receipt{}, ErrDenied)
	execSQL("UPDATE bagyt.workspaces SET sync_until=now()+interval '10 minutes'")
	check(owner, m, Receipt{}, ErrDenied) // an expiry projection alone is not consent
	authorizeFixture(t, pool, m.Workspace)
	other := owner
	other.Account = "10000000-0000-4000-8000-000000000002"
	check(other, m, Receipt{}, ErrDenied)
	check(owner, m, Receipt{1, 1}, nil)
	check(owner, m, Receipt{1, 1}, nil)
	changed := m
	changed.Payload = []byte("different")
	check(owner, changed, Receipt{}, ErrReuse)
	changed.Operation = "40000000-0000-4000-8000-000000000002"
	check(owner, changed, Receipt{}, ErrConflict)
	changed.Base = 1
	for _, op := range []string{changed.Operation, "40000000-0000-4000-8000-000000000003"} {
		attempt := changed
		attempt.Operation = op
		go func() { _, err := Commit(ctx, pool, owner, attempt); done <- err }()
	}
	first, second := <-done, <-done
	if first != nil {
		first, second = second, first
	}
	if first != nil || !errors.Is(second, ErrConflict) {
		t.Fatalf("expected one winner and one conflict: %v, %v", first, second)
	}
	note := m
	note.Artifact = "note"
	note.Operation = "40000000-0000-4000-8000-000000000004"
	check(owner, note, Receipt{1, 3}, nil)
	check(owner, m, Receipt{1, 1}, nil)
	// Force failure after the stream counter and revision have been written.
	// Neither may survive if the final receipt insert fails.
	execSQL("ALTER TABLE bagyt.receipts ADD CONSTRAINT refuse CHECK (false) NOT VALID")
	late := note
	late.Base = 1
	late.Operation = "40000000-0000-4000-8000-000000000005"
	if got, err := Commit(ctx, pool, owner, late); err == nil || got != (Receipt{}) {
		t.Fatal("unexpected receipt despite forced constraint failure")
	}
	execSQL("ALTER TABLE bagyt.receipts DROP CONSTRAINT refuse")
	var head, receipts, revisions int
	err := pool.QueryRow(ctx, `SELECT head,(SELECT COUNT(*) FROM bagyt.receipts),(SELECT COUNT(*) FROM bagyt.artifact_revisions) FROM bagyt.workspaces`).Scan(&head, &receipts, &revisions)
	if err != nil || head != 3 || receipts != 3 || revisions != 3 {
		t.Fatalf("inconsistent commit state: %d %d %d %v", head, receipts, revisions, err)
	}
	execSQL("UPDATE bagyt.projects SET deleted_at=now()")
	check(owner, m, Receipt{}, ErrDenied)
	execSQL("UPDATE bagyt.projects SET deleted_at=NULL; UPDATE bagyt.workspaces SET sync_until=now()")
	check(owner, m, Receipt{}, ErrDenied)
	execSQL("UPDATE bagyt.workspaces SET sync_until=now()+interval '10 minutes'; UPDATE bagyt.devices SET revoked_at=now()")
	check(owner, m, Receipt{}, ErrDenied)
	execSQL("UPDATE bagyt.devices SET revoked_at=NULL; UPDATE bagyt.workspaces SET generation=generation+1")
	check(owner, m, Receipt{}, ErrDenied)
	execSQL("UPDATE bagyt.schema_versions SET digest='tampered'")
	if !errors.Is(migrations.Ready(ctx, pool), migrations.ErrSchema) || !errors.Is(migrations.Apply(ctx, pool), migrations.ErrSchema) {
		t.Fatal("accepted migration drift")
	}
}
