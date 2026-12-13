package projects

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"reflect"
	"testing"
	"time"

	"bagyt.local/server/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
)

func guest() GuestSnapshot {
	return GuestSnapshot{
		Workspace: mutation().Workspace, Generation: 1, ImportID: "50000000-0000-4000-8000-000000000001",
		Projects: []GuestProject{
			{"work-1", "archive", "1.0", []Document{
				{"text", "sources", "1.0", 1, []byte(`{"title":"Q","n":9007199254740993}`)},
				{"notes", "notes", "1.0", 1, []byte("private note")},
			}},
			{"work-2", "studio", "1.0", []Document{
				{"text", "lyrics", "1.0", 1, []byte(`{"title":"Q"}`)},
			}},
		},
	}
}

func TestGuestManifest(t *testing.T) {
	// Independently encoded SHA-256 over compact UTF-8 JSON lines.
	sum, err := guest().Fingerprint()
	if err != nil || fmt.Sprintf("%x", sum) != "0d67867f72674bb9a9257b4dc9efe74c434e7ca736fb049689bc3763f3f63140" {
		t.Fatalf("manifest v1 changed: %x %v", sum, err)
	}
	for _, change := range []func(*GuestSnapshot){
		func(s *GuestSnapshot) { s.Generation++ },
		func(s *GuestSnapshot) { s.Projects[0].ContentRevision = "2" },
		func(s *GuestSnapshot) { s.Projects[0], s.Projects[1] = s.Projects[1], s.Projects[0] },
		func(s *GuestSnapshot) { s.Projects[0].Artifacts[0].Payload = []byte("different") },
	} {
		s := guest()
		change(&s)
		if next, err := s.Fingerprint(); err != nil || sum == next {
			t.Fatal("manifest failed to bind input")
		}
	}
	for _, change := range []func(*GuestSnapshot){
		func(s *GuestSnapshot) { s.Generation = 0 },
		func(s *GuestSnapshot) { s.ImportID = "bad" },
		func(s *GuestSnapshot) { s.Projects = nil },
		func(s *GuestSnapshot) { s.Projects = make([]GuestProject, maxProjects+1) },
		func(s *GuestSnapshot) { s.Projects[0].ContentID = "../x" },
		func(s *GuestSnapshot) { s.Projects[0].Project = s.Projects[1].Project },
		func(s *GuestSnapshot) { s.Projects[0].Artifacts = nil },
		func(s *GuestSnapshot) { s.Projects[0].Artifacts = make([]Document, maxDocuments+1) },
		func(s *GuestSnapshot) { s.Projects[0].Artifacts[0].Artifact = "notes" },
		func(s *GuestSnapshot) { s.Projects[0].Artifacts[0].Payload = nil },
		func(s *GuestSnapshot) { s.Projects[0].Artifacts[0].Payload = make([]byte, 1<<20+1) },
		func(s *GuestSnapshot) {
			data := make([]byte, 1<<20)
			for i := range 4 {
				d := Document{fmt.Sprintf("extra-%d", i), "sources", "1", 1, data}
				s.Projects[0].Artifacts = append(s.Projects[0].Artifacts, d)
			}
		},
	} {
		s := guest()
		change(&s)
		if _, err := s.Fingerprint(); !errors.Is(err, ErrInvalid) {
			t.Fatal("accepted invalid guest snapshot")
		}
	}
}

// Hold a lock compatible with receipt reads but not INSERT. Observe the real
// writer blocked after all documents and the head were written, then cancel
// its context. This exercises a lost connection, not only a SQL constraint.
func interrupt(t *testing.T, ctx context.Context, pool *pgxpool.Pool, s GuestSnapshot) {
	t.Helper()
	blocker, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer blocker.Rollback(context.Background())
	if _, err = blocker.Exec(ctx, "LOCK TABLE bagyt.guest_imports IN SHARE MODE"); err != nil {
		t.Fatal(err)
	}
	transfer, cancel := context.WithCancel(ctx)
	defer cancel()
	type attempt struct {
		ack ImportReceipt
		err error
	}
	result := make(chan attempt, 1)
	go func() {
		ack, err := ImportGuest(transfer, pool, owner, s)
		result <- attempt{ack, err}
	}()
	for {
		var waiting bool
		err = blocker.QueryRow(ctx, `SELECT EXISTS(
            SELECT FROM pg_locks WHERE relation='bagyt.guest_imports'::regclass
            AND mode='RowExclusiveLock' AND NOT granted)`).Scan(&waiting)
		if err != nil {
			t.Fatal(err)
		}
		if waiting {
			break
		}
		select {
		case got := <-result:
			t.Fatalf("import ended before the final insert: %+v", got)
		case <-time.After(time.Millisecond):
		}
	}
	cancel()
	select {
	case got := <-result:
		if got.err == nil || got.ack != (ImportReceipt{}) {
			t.Fatal("cancelled import returned a receipt")
		}
	case <-ctx.Done():
		t.Fatal("cancelled writer did not stop")
	}
}

func TestGuestSync(t *testing.T) {
	pool := database(t)
	ctx, cancel := context.WithTimeout(t.Context(), 15*time.Second)
	defer cancel()
	sql := func(query string) {
		t.Helper()
		if _, err := pool.Exec(ctx, query); err != nil {
			t.Fatal(err)
		}
	}
	// Start with a populated v1 database and its original migration digest.
	first, err := os.ReadFile("../../migrations/001_projects.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql(`CREATE SCHEMA bagyt;
    CREATE TABLE bagyt.schema_versions(version int PRIMARY KEY, digest text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT clock_timestamp());
    INSERT INTO bagyt.schema_versions(version,digest)
        VALUES (1,'96be9518c9089bd6eae491f6e09ee494c55cc99d7e58edaca8d4acbfd1d8409e');` + string(first))
	sql(`
    INSERT INTO bagyt.accounts(id) VALUES
        ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
    INSERT INTO bagyt.devices(account_id,id) SELECT id,'20000000-0000-4000-8000-000000000001' FROM bagyt.accounts;
    INSERT INTO bagyt.devices(account_id,id) VALUES
        ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002');
    INSERT INTO bagyt.workspaces(id,owner_id,sync_until) VALUES
        ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',now()+interval '1 hour'),
        ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',now()+interval '1 hour')`)
	if !errors.Is(migrations.Ready(ctx, pool), migrations.ErrSchema) {
		t.Fatal("ready on schema v1")
	}
	if err := migrations.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err := migrations.Ready(ctx, pool); err != nil {
		t.Fatal(err)
	}

	s := guest()
	begin := Cursor{Workspace: s.Workspace, Generation: s.Generation}
	if _, err := Changes(ctx, pool, owner, begin, 1); !errors.Is(err, ErrDenied) {
		t.Fatal("migration minted authorization from a legacy expiry")
	}
	authorizeFixture(t, pool, s.Workspace)
	other := Actor{Account: "10000000-0000-4000-8000-000000000002", Device: owner.Device}
	tablet := Actor{Account: owner.Account, Device: "20000000-0000-4000-8000-000000000002"}
	checkReadError := func(actor Actor, c Cursor, n int, want error) {
		t.Helper()
		page, err := Changes(ctx, pool, actor, c, n)
		if !errors.Is(err, want) || !reflect.DeepEqual(page, Page{}) {
			t.Fatalf("unexpected page/error: %+v %v; want %v", page, err, want)
		}
	}
	checkImportError := func(actor Actor, in GuestSnapshot, want error) {
		t.Helper()
		ack, err := ImportGuest(ctx, pool, actor, in)
		if !errors.Is(err, want) || ack != (ImportReceipt{}) {
			t.Fatalf("unexpected ack/error: %+v %v; want %v", ack, err, want)
		}
	}
	checkReadError(owner, begin, 0, ErrInvalid)
	checkReadError(owner, begin, 9, ErrInvalid)
	ahead := begin
	ahead.After = 1
	checkReadError(owner, ahead, 1, ErrCursor)
	checkImportError(other, s, ErrDenied)

	interrupt(t, ctx, pool, s)
	// Also fail the very last insert, after both projects, revisions and head.
	sql("ALTER TABLE bagyt.guest_imports ADD CONSTRAINT refuse CHECK (false) NOT VALID")
	if ack, err := ImportGuest(ctx, pool, owner, s); err == nil || ack != (ImportReceipt{}) {
		t.Fatal("acknowledged an interrupted transfer")
	}
	sql("ALTER TABLE bagyt.guest_imports DROP CONSTRAINT refuse")
	var empty bool
	err = pool.QueryRow(ctx, `SELECT NOT EXISTS(SELECT FROM bagyt.projects)
        AND NOT EXISTS(SELECT FROM bagyt.artifacts) AND NOT EXISTS(SELECT FROM bagyt.artifact_revisions)
        AND NOT EXISTS(SELECT FROM bagyt.guest_imports) AND NOT EXISTS(SELECT FROM bagyt.workspaces WHERE head<>0)`).Scan(&empty)
	if err != nil || !empty || !reflect.DeepEqual(s, guest()) {
		t.Fatal("partial import or altered guest original", err)
	}

	// Competing retries of the same frozen manifest commit only once.
	sum, _ := s.Fingerprint()
	want := ImportReceipt{Digest: sum, FirstChange: 1, LastChange: 3}
	retry := func() error {
		ack, err := ImportGuest(ctx, pool, owner, s)
		if err != nil || ack != want {
			return fmt.Errorf("import returned %+v %v", ack, err)
		}
		return nil
	}
	done := make(chan error, 2)
	for range 2 {
		go func() { done <- retry() }()
	}
	for range 2 {
		if err := <-done; err != nil {
			t.Fatal(err)
		}
	}
	pool.Reset() // a client lost its ACK and reconnects on a new connection
	if err := retry(); err != nil {
		t.Fatal(err)
	}
	bad := guest()
	bad.Projects[0].Artifacts[0].Payload = []byte("substitution")
	checkImportError(owner, bad, ErrReuse)
	bad.ImportID = "50000000-0000-4000-8000-000000000002"
	bad.Projects[0].Project = "first-would-succeed"
	checkImportError(owner, bad, ErrConflict) // second project already exists
	if err := pool.QueryRow(ctx, `SELECT NOT EXISTS(SELECT FROM bagyt.projects WHERE id='first-would-succeed')`).Scan(&empty); err != nil || !empty {
		t.Fatal("conflicting batch partially published", err)
	}

	page, err := Changes(ctx, pool, tablet, begin, 2)
	if err != nil || page.Head != 3 || page.Next.After != 2 || len(page.Changes) != 2 ||
		page.Changes[0].Project != "work-1" || !reflect.DeepEqual(page.Changes[0].Document, s.Projects[0].Artifacts[0]) ||
		page.Changes[1].Artifact != "notes" {
		t.Fatal("first sync page", page, err)
	}
	pool.Reset()
	replayed, err := Changes(ctx, pool, tablet, begin, 2)
	if err != nil || !reflect.DeepEqual(page, replayed) {
		t.Fatal("replaying unapplied page after reconnect", err)
	}
	m := mutation()
	m.Project, m.Artifact, m.ToolID, m.Base = "work-1", "text", "sources", 1
	m.Payload = []byte("second version")
	if r, err := Commit(ctx, pool, owner, m); err != nil || r != (Receipt{2, 4}) {
		t.Fatal("edit after import", r, err)
	}
	if _, err := Commit(ctx, pool, tablet, m); !errors.Is(err, ErrConflict) {
		t.Fatal("stale device overwrote revision", err)
	}
	if err := retry(); err != nil {
		t.Fatal(err)
	}
	page, err = Changes(ctx, pool, tablet, page.Next, 8)
	if err != nil || page.Next.After != 4 || page.Head != 4 || len(page.Changes) != 2 ||
		page.Changes[0].Project != "work-2" || page.Changes[0].ContentID != "studio" ||
		page.Changes[1].Receipt != (Receipt{2, 4}) || !bytes.Equal(page.Changes[1].Payload, m.Payload) {
		t.Fatal("missed or reordered changes", page, err)
	}
	last, err := Changes(ctx, pool, tablet, page.Next, 1)
	if err != nil || len(last.Changes) != 0 || last.Next != page.Next || last.Head != 4 {
		t.Fatal("non-empty tail", err)
	}

	denied := func(actor Actor) {
		t.Helper()
		checkReadError(actor, begin, 8, ErrDenied)
		checkImportError(actor, s, ErrDenied)
		if got, err := Commit(ctx, pool, actor, m); !errors.Is(err, ErrDenied) || got != (Receipt{}) {
			t.Fatal("leaked commit acknowledgment", err)
		}
	}
	denied(other) // valid account with a valid same-named device in a different family
	sql("UPDATE bagyt.devices SET revoked_at=now()")
	denied(owner)
	sql("UPDATE bagyt.devices SET revoked_at=NULL; UPDATE bagyt.accounts SET disabled_at=now()")
	denied(owner)
	sql("UPDATE bagyt.accounts SET disabled_at=NULL; UPDATE bagyt.workspaces SET sync_until=now()")
	denied(owner)
	sql("UPDATE bagyt.workspaces SET sync_until=now()+interval '1 hour'; UPDATE bagyt.projects SET deleted_at=now() WHERE id='work-2'")
	checkReadError(owner, begin, 8, ErrCursor)
	checkImportError(owner, s, ErrDenied)
	sql("UPDATE bagyt.workspaces SET generation=generation+1")
	denied(owner)
}
