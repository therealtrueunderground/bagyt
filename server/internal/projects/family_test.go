package projects

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"testing"
	"time"

	"bagyt.local/server/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
)

func sampleFamilyPNG(t testing.TB) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, 3, 2))
	img.SetNRGBA(0, 1, color.NRGBA{R: 230, G: 120, B: 44, A: 255})
	var out bytes.Buffer
	if err := png.Encode(&out, img); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func TestFamilyRasterBoundary(t *testing.T) {
	const extra = "opaque-fixture-data"
	raw := append(sampleFamilyPNG(t), extra...)
	got, err := familyPNG(raw)
	if err != nil || bytes.Contains(got, []byte(extra)) {
		t.Fatal("PNG not normalized", err)
	}
	img, err := png.Decode(bytes.NewReader(got))
	if err != nil || img.Bounds().Dx() != 3 || img.Bounds().Dy() != 2 ||
		color.NRGBAModel.Convert(img.At(0, 1)) != (color.NRGBA{R: 230, G: 120, B: 44, A: 255}) {
		t.Fatal("canonical preview changed the pixels", err)
	}
	var giant bytes.Buffer
	if err := png.Encode(&giant, image.NewGray(image.Rect(0, 0, 2049, 1))); err != nil {
		t.Fatal(err)
	}
	for _, invalid := range [][]byte{nil, raw[:30], []byte("not a PNG"), giant.Bytes(), make([]byte, familyBytes+1)} {
		if _, err := familyPNG(invalid); !errors.Is(err, ErrInvalid) {
			t.Fatal("accepted invalid image")
		}
	}
}

func FuzzFamilyRaster(f *testing.F) {
	f.Add(sampleFamilyPNG(f))
	f.Add([]byte("synthetic"))
	f.Fuzz(func(t *testing.T, raw []byte) {
		clean, err := familyPNG(raw)
		if err != nil {
			return
		}
		cfg, err := png.DecodeConfig(bytes.NewReader(clean))
		if err != nil || len(clean) > familyBytes || cfg.Width > 2048 ||
			cfg.Height > 2048 || cfg.Width*cfg.Height > 2_500_000 {
			t.Fatal("accepted raster escaped the output boundary")
		}
	})
}

func familyFixture(t *testing.T, pool *pgxpool.Pool) (Actor, Actor, FamilyChoice) {
	t.Helper()
	ctx := t.Context()
	if err := migrations.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	child, guardian, workspace := managedFixture(t, pool)
	m := mutation()
	m.Workspace = workspace
	_, err := ImportGuest(ctx, pool, child, GuestSnapshot{
		Workspace: workspace, ImportID: m.Operation, Generation: 1,
		Projects: []GuestProject{{Project: m.Project, ContentID: "test-source", ContentRevision: "v1", Artifacts: []Document{m.document()}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	c := FamilyChoice{Workspace: workspace, Project: m.Project, Artifact: m.Artifact,
		Grant: "40000000-0000-4000-8000-000000000007", Recipient: guardian.Account,
		Generation: 1, Revision: 1, ExpiresAt: time.Now().Add(15 * time.Minute), PNG: sampleFamilyPNG(t)}
	return child, guardian, c
}

func TestManagedFamilyGrant(t *testing.T) {
	pool := database(t)
	ctx := t.Context()
	child, guardian, c := familyFixture(t, pool)
	workspace := c.Workspace
	assertDenied := func(err error) {
		t.Helper()
		if !errors.Is(err, ErrDenied) {
			t.Fatal("expected no access, got", err)
		}
	}
	assertDenied(issueFamilyGrant(ctx, pool, guardian, c))
	bad := c
	bad.Revision = 2
	assertDenied(issueFamilyGrant(ctx, pool, child, bad))
	bad = c
	bad.ExpiresAt = time.Now().Add(48 * time.Hour)
	assertDenied(issueFamilyGrant(ctx, pool, child, bad))
	bad.ExpiresAt = time.Now().Add(2 * time.Hour) // valid TTL, beyond the decision
	assertDenied(issueFamilyGrant(ctx, pool, child, bad))
	if err := issueFamilyGrant(ctx, pool, child, c); err != nil {
		t.Fatal(err)
	}
	read := func(actor Actor) ([]byte, error) {
		return readFamilyGrant(ctx, pool, actor, workspace, c.Grant, c.Generation)
	}
	pixels, err := read(guardian)
	expected, _ := familyPNG(c.PNG)
	if err != nil || !bytes.Equal(pixels, expected) {
		t.Fatal("paired guardian could not open only the raster", err)
	}
	for _, actor := range []Actor{child, {Account: guardian.Account, Device: guardian.Device}} {
		content, err := read(actor)
		assertDenied(err)
		if len(content) != 0 {
			t.Fatal("denial returned bytes")
		}
	}
	assertDenied(revokeFamilyGrant(ctx, pool, guardian, workspace, c.Grant, 1))
	if err := revokeFamilyGrant(ctx, pool, child, workspace, c.Grant, 1); err != nil {
		t.Fatal(err)
	}
	_, err = read(guardian)
	assertDenied(err)
	assertDenied(issueFamilyGrant(ctx, pool, child, c))
	var erased bool
	if err := pool.QueryRow(ctx, "SELECT png IS NULL FROM bagyt.family_grants WHERE workspace_id=$1 AND id=$2", workspace, c.Grant).
		Scan(&erased); err != nil || !erased {
		t.Fatal("revocation kept the raster", err)
	}
	c.Grant = "40000000-0000-4000-8000-000000000008"
	if err := issueFamilyGrant(ctx, pool, child, c); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, "UPDATE bagyt.family_grants SET expires_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2", workspace, c.Grant); err != nil {
		t.Fatal(err)
	}
	_, err = read(guardian)
	assertDenied(err)
	c.Grant = "40000000-0000-4000-8000-000000000009"
	if err := issueFamilyGrant(ctx, pool, child, c); err != nil {
		t.Fatal(err)
	}
	if err := withdrawSync(ctx, pool, guardian, workspace, 1); err != nil {
		t.Fatal(err)
	}
	_, err = read(guardian)
	assertDenied(err)
	assertDenied(issueFamilyGrant(ctx, pool, child, c))
	if err := pool.QueryRow(ctx, "SELECT png IS NULL FROM bagyt.family_grants WHERE workspace_id=$1 AND id=$2", workspace, c.Grant).
		Scan(&erased); err != nil || !erased {
		t.Fatal("consent withdrawal kept the raster", err)
	}
}

// No owner activity triggers a deletion here. A locked old row is skipped on
// startup and removed on a subsequent tick, without disturbing a live sibling.
func TestFamilyExpiry(t *testing.T) {
	pool := database(t)
	child, guardian, live := familyFixture(t, pool)
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	stale := live
	for i := range familyExpiryBatch + 2 {
		stale.Grant = fmt.Sprintf("40000000-0000-4000-8001-%012d", i)
		if err := issueFamilyGrant(ctx, pool, child, stale); err != nil {
			t.Fatal(err)
		}
	}
	if err := issueFamilyGrant(ctx, pool, child, live); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `UPDATE bagyt.family_grants SET expires_at=statement_timestamp()
        WHERE workspace_id=$1 AND id<>$2`, live.Workspace, live.Grant); err != nil {
		t.Fatal(err)
	}
	if p, err := readFamilyGrant(ctx, pool, guardian, live.Workspace, stale.Grant, 1); !errors.Is(err, ErrDenied) || p != nil {
		t.Fatal("expiry cannot wait for cleanup", err)
	}
	lock, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer lock.Rollback(context.Background())
	if tag, err := lock.Exec(ctx, `SELECT id FROM bagyt.family_grants WHERE workspace_id=$1 AND id=$2 FOR UPDATE`,
		live.Workspace, stale.Grant); err != nil || tag.RowsAffected() != 1 {
		t.Fatal("lock fixture", err)
	}
	if n, err := expireFamilyBatch(ctx, pool); err != nil || n != familyExpiryBatch {
		t.Fatal("unexpected batch size", n, err)
	}
	worker, stop := context.WithCancel(ctx)
	defer stop()
	done := make(chan error, 1)
	go func() { done <- RunFamilyExpiry(worker, pool, 25*time.Millisecond) }()
	await := func(want int) {
		t.Helper()
		for {
			var remaining int
			err := pool.QueryRow(ctx, "SELECT count(*) FROM bagyt.family_grants WHERE workspace_id=$1", live.Workspace).Scan(&remaining)
			if err != nil || remaining < want {
				t.Fatalf("waiting for %d rows: got %d, %v", want, remaining, err)
			}
			if remaining == want {
				return
			}
			select {
			case err := <-done:
				t.Fatal("expiry worker exited early", err)
			case <-ctx.Done():
				t.Fatal("cleanup deadline", ctx.Err())
			case <-time.After(5 * time.Millisecond):
			}
		}
	}
	await(2)
	if err := lock.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
	await(1)
	stop()
	if err := <-done; !errors.Is(err, context.Canceled) {
		t.Fatal("expiry worker shutdown", err)
	}
	if n, err := expireFamilyBatch(ctx, pool); err != nil || n != 0 {
		t.Fatal("non-idempotent cleanup", n, err)
	}
	p, err := readFamilyGrant(ctx, pool, guardian, live.Workspace, live.Grant, 1)
	expected, _ := familyPNG(live.PNG)
	if err != nil || !bytes.Equal(p, expected) {
		t.Fatal("live snapshot changed during cleanup", err)
	}
	if err := issueFamilyGrant(ctx, pool, child, stale); !errors.Is(err, ErrDenied) {
		t.Fatal("recycled expired grant reference", err)
	}
}
