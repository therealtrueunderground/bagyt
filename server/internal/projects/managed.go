package projects

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Only for isolated synthetic fixtures. There is deliberately no registration,
// identity verification or receipt-issuance endpoint. A trusted service must
// verify the representative and their decision BEFORE invoking these methods.
const syncPolicy = "synthetic:kz:private-project-sync:v1"

type syncDecision struct {
	Receipt, Policy string
	Expires         time.Time
}

func deniedOnMissing(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrDenied
	}
	return err
}

// Caller holds the workspace lock. Check both the decision and its projection;
// neither a stale sync_until nor a bare link is permission to transfer data.
func checkManaged(ctx context.Context, tx pgx.Tx, workspace string, generation int64) error {
	var valid bool
	return deniedOnMissing(tx.QueryRow(ctx, `
    SELECT TRUE FROM bagyt.workspaces w
    JOIN bagyt.guardian_links l ON (l.workspace_id,l.owner_id)=(w.id,w.owner_id)
    JOIN bagyt.sync_consents c ON (c.workspace_id,c.guardian_id,c.generation)=(w.id,l.guardian_id,w.generation)
    JOIN bagyt.accounts g ON g.id=l.guardian_id
    WHERE w.id=$1 AND w.generation=$2 AND w.deleted_at IS NULL AND w.sync_until>clock_timestamp()
      AND l.revoked_at IS NULL AND g.disabled_at IS NULL AND c.policy=$3
      AND c.revoked_at IS NULL AND c.expires_at>clock_timestamp()
    FOR SHARE OF l,c,g`, workspace, generation, syncPolicy).Scan(&valid))
}

func checkGuardian(ctx context.Context, tx pgx.Tx, g Actor) error {
	if g.session == nil || !validID(g.Account) || !validID(g.Device) {
		return errSession
	}
	var ok bool
	if err := tx.QueryRow(ctx, `
    SELECT TRUE FROM bagyt.accounts a JOIN bagyt.devices d ON d.account_id=a.id
    WHERE a.id=$1 AND d.id=$2 AND a.disabled_at IS NULL AND d.revoked_at IS NULL
    FOR SHARE OF a,d`, g.Account, g.Device).Scan(&ok); err != nil {
		return deniedOnMissing(err)
	}
	return g.checkSession(ctx, tx)
}

// Provision only the private space and verified relationship. No child device,
// session, consent or data is manufactured as a side effect.
func createManaged(ctx context.Context, pool *pgxpool.Pool, guardian Actor) (string, error) {
	var space string
	err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if err := checkGuardian(ctx, tx, guardian); err != nil {
			return err
		}
		if err := tx.QueryRow(ctx, `
        WITH child AS (INSERT INTO bagyt.accounts(id) VALUES(gen_random_uuid()) RETURNING id),
        space AS (INSERT INTO bagyt.workspaces(id,owner_id) SELECT gen_random_uuid(),id FROM child RETURNING id,owner_id)
        INSERT INTO bagyt.guardian_links(workspace_id,owner_id,guardian_id)
        SELECT id,owner_id,$1 FROM space RETURNING workspace_id::text`, guardian.Account).Scan(&space); err != nil {
			return err
		}
		return guardian.checkSession(ctx, tx)
	})
	if err != nil {
		return "", err
	}
	return space, nil
}

// Serialize with project changes and replays. Consent administration itself
// must remain possible when there is no active consent or after it expires.
func guardianTx(ctx context.Context, pool *pgxpool.Pool, guardian Actor, workspace string, generation int64,
	run func(pgx.Tx, string) error) error {
	if !validID(workspace) || generation < 1 || !validID(guardian.Account) {
		return ErrInvalid
	}
	return pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		var ownerID string
		if err := tx.QueryRow(ctx, `
        SELECT owner_id::text FROM bagyt.workspaces
        WHERE id=$1 AND generation=$2 AND deleted_at IS NULL FOR UPDATE`, workspace, generation).Scan(&ownerID); err != nil {
			return deniedOnMissing(err)
		}
		var linked bool
		if err := tx.QueryRow(ctx, `
        SELECT TRUE FROM bagyt.guardian_links l JOIN bagyt.accounts a ON a.id=l.owner_id
        WHERE l.workspace_id=$1 AND l.owner_id=$2 AND l.guardian_id=$3
          AND l.revoked_at IS NULL AND a.disabled_at IS NULL FOR SHARE OF l,a`,
			workspace, ownerID, guardian.Account).Scan(&linked); err != nil {
			return deniedOnMissing(err)
		}
		if err := checkGuardian(ctx, tx, guardian); err != nil {
			return err
		}
		if err := run(tx, ownerID); err != nil {
			return err
		}
		return guardian.checkSession(ctx, tx)
	})
}

// Never replace an earlier decision in-place, even after timeout. Closing that
// generation first is what prevents a disconnected device's queue from reviving.
func grantSync(ctx context.Context, pool *pgxpool.Pool, guardian Actor, workspace string, generation int64, d syncDecision) error {
	if !validID(d.Receipt) || d.Policy != syncPolicy || d.Expires.IsZero() {
		return ErrInvalid
	}
	return guardianTx(ctx, pool, guardian, workspace, generation, func(tx pgx.Tx, ownerID string) error {
		tag, err := tx.Exec(ctx, `
        WITH decision AS (
            INSERT INTO bagyt.sync_consents(workspace_id,owner_id,guardian_id,generation,policy,receipt_id,expires_at)
            SELECT $1,$2,$3,$4,$5,$6,$7 WHERE $7::timestamptz>clock_timestamp()
            ON CONFLICT DO NOTHING RETURNING workspace_id,expires_at
        )
        UPDATE bagyt.workspaces w SET sync_until=d.expires_at FROM decision d WHERE w.id=d.workspace_id`,
			workspace, ownerID, guardian.Account, generation, d.Policy, d.Receipt, d.Expires)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrDenied
		}
		return checkManaged(ctx, tx, workspace, generation)
	})
}

func withdrawSync(ctx context.Context, pool *pgxpool.Pool, guardian Actor, workspace string, generation int64) error {
	return guardianTx(ctx, pool, guardian, workspace, generation, func(tx pgx.Tx, ownerID string) error {
		tag, err := tx.Exec(ctx, `
        WITH closed AS (
            UPDATE bagyt.sync_consents SET revoked_at=clock_timestamp()
            WHERE workspace_id=$1 AND generation=$2 AND revoked_at IS NULL RETURNING workspace_id
        )
        UPDATE bagyt.workspaces w SET generation=generation+1,sync_until=NULL FROM closed c WHERE w.id=c.workspace_id`,
			workspace, generation)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrDenied
		}
		// The copy, not just its permission, is withdrawn in this same commit.
		if _, err = tx.Exec(ctx, `UPDATE bagyt.family_grants SET revoked_at=clock_timestamp(),png=NULL
            WHERE workspace_id=$1 AND revoked_at IS NULL`, workspace); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `UPDATE bagyt.device_sessions SET revoked_at=clock_timestamp()
            WHERE account_id=$1 AND revoked_at IS NULL`, ownerID)
		return err
	})
}

// Only a currently linked guardian can pair or revoke a device. No reusable
// invitation, child identity or device ID comes from an unverified request.
func enrollDevice(ctx context.Context, pool *pgxpool.Pool, guardian Actor, workspace string, generation int64) (Actor, error) {
	var child Actor
	err := guardianTx(ctx, pool, guardian, workspace, generation, func(tx pgx.Tx, ownerID string) error {
		if err := checkManaged(ctx, tx, workspace, generation); err != nil {
			return err
		}
		child.Account = ownerID
		return tx.QueryRow(ctx, `INSERT INTO bagyt.devices(account_id,id)
            VALUES($1,gen_random_uuid()) RETURNING id::text`, ownerID).Scan(&child.Device)
	})
	if err != nil {
		return Actor{}, err
	}
	return child, nil
}

func managedDevices(ctx context.Context, pool *pgxpool.Pool, guardian Actor, workspace string, generation int64) ([]string, error) {
	var devices []string
	err := guardianTx(ctx, pool, guardian, workspace, generation, func(tx pgx.Tx, ownerID string) error {
		rows, err := tx.Query(ctx, `SELECT id::text FROM bagyt.devices
            WHERE account_id=$1 AND revoked_at IS NULL ORDER BY id`, ownerID)
		if err != nil {
			return err
		}
		devices, err = pgx.CollectRows(rows, pgx.RowTo[string])
		return err
	})
	if err != nil {
		return nil, err
	}
	return devices, nil
}

func revokeDevice(ctx context.Context, pool *pgxpool.Pool, guardian Actor, workspace string, generation int64, device string) error {
	if !validID(device) {
		return ErrInvalid
	}
	return guardianTx(ctx, pool, guardian, workspace, generation, func(tx pgx.Tx, ownerID string) error {
		tag, err := tx.Exec(ctx, `UPDATE bagyt.devices SET revoked_at=clock_timestamp()
            WHERE account_id=$1 AND id=$2 AND revoked_at IS NULL`, ownerID, device)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrDenied
		}
		_, err = tx.Exec(ctx, `UPDATE bagyt.device_sessions SET revoked_at=clock_timestamp()
            WHERE account_id=$1 AND device_id=$2 AND revoked_at IS NULL`, ownerID, device)
		return err
	})
}
