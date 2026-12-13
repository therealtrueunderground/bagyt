package projects

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

const familyExpiryBatch = 16

// No project reads or workspace writes: this transaction only locks expired
// grants and never acquires a parent lock after a grant lock. A concurrent
// reader, revocation or another sweeper may own a row; retry it on a later tick.
func expireFamilyBatch(ctx context.Context, pool *pgxpool.Pool) (int64, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	tag, err := pool.Exec(ctx, `
WITH due AS (
    SELECT workspace_id,id FROM bagyt.family_grants
    WHERE expires_at<=statement_timestamp()
    ORDER BY expires_at,workspace_id,id
    LIMIT $1 FOR UPDATE SKIP LOCKED
)
DELETE FROM bagyt.family_grants g USING due
WHERE (g.workspace_id,g.id)=(due.workspace_id,due.id)`, familyExpiryBatch)
	return tag.RowsAffected(), err
}

// RunFamilyExpiry belongs to the private sync worker, not the read-only health
// server. One bounded pass on startup, then one per tick. Its supervisor owns
// cancellation and restart on database errors. Access never depends on a tick.
func RunFamilyExpiry(ctx context.Context, pool *pgxpool.Pool, every time.Duration) error {
	if every <= 0 || pool == nil {
		return ErrInvalid
	}
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		_, err := expireFamilyBatch(ctx, pool)
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if err != nil {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
		}
	}
}
