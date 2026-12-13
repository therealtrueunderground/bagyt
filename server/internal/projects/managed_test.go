package projects

import (
	"encoding/base64"
	"errors"
	"net/http/httptest"
	"testing"
	"time"

	"bagyt.local/server/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
)

func testSession(t *testing.T, pool *pgxpool.Pool, verified Actor) Actor {
	t.Helper()
	cookie, err := IssueWebSession(t.Context(), pool, verified, 10*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	token, err := base64.RawURLEncoding.Strict().DecodeString(cookie.Value)
	if err != nil {
		t.Fatal(err)
	}
	a, err := sessionActor(httptest.NewRequestWithContext(t.Context(), "GET", "https://127.0.0.1/", nil), pool, webHash(token))
	if err != nil {
		t.Fatal(err)
	}
	return a
}

// Synthetic root of trust, confined to the temporary database in Go tests.
// There is no claim that an actual guardian was identified or gave consent.
func syntheticGuardian(t *testing.T, pool *pgxpool.Pool) Actor {
	t.Helper()
	var a Actor
	if err := pool.QueryRow(t.Context(), `
    WITH g AS (INSERT INTO bagyt.accounts(id) VALUES(gen_random_uuid()) RETURNING id)
    INSERT INTO bagyt.devices(account_id,id) SELECT id,gen_random_uuid() FROM g
    RETURNING account_id::text,id::text`).Scan(&a.Account, &a.Device); err != nil {
		t.Fatal(err)
	}
	return testSession(t, pool, a)
}

func testDecision(t *testing.T, pool *pgxpool.Pool) syncDecision {
	t.Helper()
	d := syncDecision{Policy: syncPolicy, Expires: time.Now().Add(time.Hour)}
	if err := pool.QueryRow(t.Context(), "SELECT gen_random_uuid()::text").Scan(&d.Receipt); err != nil {
		t.Fatal(err)
	}
	return d
}

// Existing storage tests have fixed IDs and exercise upgrades from schema 001.
func authorizeFixture(t *testing.T, pool *pgxpool.Pool, space string) {
	t.Helper()
	g := syntheticGuardian(t, pool)
	if _, err := pool.Exec(t.Context(), `INSERT INTO bagyt.guardian_links(workspace_id,owner_id,guardian_id)
        SELECT id,owner_id,$2 FROM bagyt.workspaces WHERE id=$1`, space, g.Account); err != nil {
		t.Fatal(err)
	}
	if err := grantSync(t.Context(), pool, g, space, 1, testDecision(t, pool)); err != nil {
		t.Fatal(err)
	}
}

func managedFixture(t *testing.T, pool *pgxpool.Pool) (Actor, Actor, string) {
	t.Helper()
	ctx := t.Context()
	g := syntheticGuardian(t, pool)
	space, err := createManaged(ctx, pool, g)
	if err != nil {
		t.Fatal(err)
	}
	if err = grantSync(ctx, pool, g, space, 1, testDecision(t, pool)); err != nil {
		t.Fatal(err)
	}
	child, err := enrollDevice(ctx, pool, g, space, 1)
	if err != nil {
		t.Fatal(err)
	}
	return testSession(t, pool, child), g, space
}

func TestManagedLifecycle(t *testing.T) {
	pool := database(t)
	ctx := t.Context()
	if err := migrations.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	want := func(err, expected error) {
		t.Helper()
		if !errors.Is(err, expected) {
			t.Fatalf("got %v, expected %v", err, expected)
		}
	}
	g := syntheticGuardian(t, pool)
	stranger := syntheticGuardian(t, pool)
	space, err := createManaged(ctx, pool, g)
	want(err, nil)
	d := testDecision(t, pool)
	_, err = enrollDevice(ctx, pool, g, space, 1)
	want(err, ErrDenied)
	want(grantSync(ctx, pool, stranger, space, 1, d), ErrDenied)
	bare := Actor{Account: g.Account, Device: g.Device}
	want(grantSync(ctx, pool, bare, space, 1, d), errSession)
	wrong := d
	wrong.Policy += "-old"
	want(grantSync(ctx, pool, g, space, 1, wrong), ErrInvalid)
	wrong = d
	wrong.Expires = time.Now().Add(-time.Minute)
	want(grantSync(ctx, pool, g, space, 1, wrong), ErrDenied)
	want(grantSync(ctx, pool, g, space, 1, d), nil)
	want(grantSync(ctx, pool, g, space, 1, d), ErrDenied)
	child, err := enrollDevice(ctx, pool, g, space, 1)
	want(err, nil)
	child = testSession(t, pool, child)
	second, err := enrollDevice(ctx, pool, g, space, 1)
	want(err, nil)
	second = testSession(t, pool, second)
	checkDevices := func(count int) {
		t.Helper()
		devices, err := managedDevices(ctx, pool, g, space, 1)
		want(err, nil)
		if len(devices) != count || (count == 1 && devices[0] != child.Device) {
			t.Fatalf("expected %d active devices, got %d", count, len(devices))
		}
	}
	checkDevices(2)
	want(revokeDevice(ctx, pool, stranger, space, 1, second.Device), ErrDenied)
	want(revokeDevice(ctx, pool, child, space, 1, second.Device), ErrDenied)
	want(revokeDevice(ctx, pool, g, space, 1, second.Device), nil)
	checkDevices(1)
	_, err = IssueWebSession(ctx, pool, Actor{Account: second.Account, Device: second.Device}, time.Minute)
	want(err, ErrDenied)
	s := guest()
	s.Workspace = space
	_, err = ImportGuest(ctx, pool, second, s)
	want(err, ErrDenied)
	_, err = ImportGuest(ctx, pool, child, s)
	want(err, nil)
	_, err = Changes(ctx, pool, g, Cursor{space, 1, 0}, 1)
	want(err, ErrDenied) // guardian permission does not imply access to drafts
	want(withdrawSync(ctx, pool, stranger, space, 1), ErrDenied)
	// Fail the final write after the consent, generation and snapshot
	// updates. A partial withdrawal must not survive or claim success.
	_, err = pool.Exec(ctx, `ALTER TABLE bagyt.device_sessions ADD CONSTRAINT block_withdraw
        CHECK (revoked_at IS NULL) NOT VALID`)
	want(err, nil)
	if err := withdrawSync(ctx, pool, g, space, 1); err == nil {
		t.Fatal("reported withdrawal despite failed session revocation")
	}
	_, err = pool.Exec(ctx, "ALTER TABLE bagyt.device_sessions DROP CONSTRAINT block_withdraw")
	want(err, nil)
	_, err = Changes(ctx, pool, child, Cursor{space, 1, 0}, 1)
	want(err, nil)
	want(withdrawSync(ctx, pool, g, space, 1), nil)
	_, err = ImportGuest(ctx, pool, child, s)
	want(err, ErrDenied) // even successful old receipts are no longer visible
	_, err = IssueWebSession(ctx, pool, Actor{Account: child.Account, Device: child.Device}, time.Minute)
	want(err, ErrDenied)
	want(grantSync(ctx, pool, g, space, 2, d), ErrDenied) // no reused receipt
	want(grantSync(ctx, pool, g, space, 2, testDecision(t, pool)), nil)
	want(withdrawSync(ctx, pool, g, space, 1), ErrDenied)
	_, err = IssueWebSession(ctx, pool, child, time.Minute)
	want(err, errSession) // a stale session cannot renew itself
	_, err = Changes(ctx, pool, child, Cursor{space, 2, 0}, 1)
	want(err, errSession) // new decision does not restore old sessions
	fresh := testSession(t, pool, Actor{Account: child.Account, Device: child.Device})
	_, err = ImportGuest(ctx, pool, fresh, s)
	want(err, ErrDenied)
	page, err := Changes(ctx, pool, fresh, Cursor{space, 2, 0}, 3)
	want(err, nil)
	if len(page.Changes) != 3 {
		t.Fatal("withdrawal erased previously committed projects")
	}
	// The clock and policy source, not just sync_until, must still agree.
	_, err = pool.Exec(ctx, `UPDATE bagyt.sync_consents SET policy='obsolete' WHERE generation=2`)
	want(err, nil)
	_, err = Changes(ctx, pool, fresh, Cursor{space, 2, 0}, 1)
	want(err, ErrDenied)
	_, err = pool.Exec(ctx, `UPDATE bagyt.sync_consents SET policy=$1,
        recorded_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute' WHERE generation=2`, syncPolicy)
	want(err, nil)
	_, err = Changes(ctx, pool, fresh, Cursor{space, 2, 0}, 1)
	want(err, ErrDenied)
	want(withdrawSync(ctx, pool, g, space, 2), nil)
}
