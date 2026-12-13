// Package projects implements private project synchronization. Its store
// types are not wire types. Only the transport resolves a device session.
package projects

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"regexp"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrInvalid  = errors.New("invalid synchronization command")
	errUpgrade  = errors.New("project reader upgrade required")
	ErrCursor   = errors.New("change stream requires a new snapshot")
	ErrDenied   = errors.New("access denied or target unavailable")
	ErrConflict = errors.New("base revision no longer current")
	ErrReuse    = errors.New("operation ID already used with different input")
	uuid        = regexp.MustCompile("^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$")
	identifier  = regexp.MustCompile("^[A-Za-z0-9_-]{1,96}$")
	version     = regexp.MustCompile("^[A-Za-z0-9._+-]{1,80}$")
)

// Actor must come from a verified session, never a request body.
type Actor struct {
	Account, Device string
	// Present for every transport request. Direct in-package store tests use
	// pre-authorized actors to exercise the storage layer independently.
	session *[sha256.Size]byte
	// Reader ceiling for this sync request only; never an authorization.
	// Zero is reserved for internal operations (e.g. revoking family access).
	syncVersion int32
}

// Mutation targets ONE existing tool, never the whole workspace.
// The tool codec must validate Payload before submitting it here.
type Mutation struct {
	Workspace, Project, Artifact, Operation string
	Generation, Base                        int64
	ToolID, ToolVersion                     string
	SchemaVersion                           int32
	Payload                                 []byte
}

type Receipt struct{ Revision, Change int64 }

// Document carries one small, codec-validated artifact. Store exact bytes,
// including unknown extensions; this package never re-encodes the payload.
type Document struct {
	Artifact, ToolID, ToolVersion string
	SchemaVersion                 int32
	Payload                       []byte
}

func (m Mutation) document() Document {
	return Document{m.Artifact, m.ToolID, m.ToolVersion, m.SchemaVersion, m.Payload}
}

func (d Document) valid() bool {
	return identifier.MatchString(d.Artifact) && identifier.MatchString(d.ToolID) && version.MatchString(d.ToolVersion) &&
		d.SchemaVersion > 0 && len(d.Payload) > 0 && len(d.Payload) <= 1<<20
}

func validID(s string) bool {
	return uuid.MatchString(s) && s != "00000000-0000-0000-0000-000000000000"
}

func (m Mutation) validate(a Actor) error {
	if !validID(a.Account) || !validID(a.Device) || !validID(m.Operation) || !validID(m.Workspace) ||
		!identifier.MatchString(m.Project) || m.Generation < 1 || m.Base < 0 || !m.document().valid() {
		return ErrInvalid
	}
	return nil
}

// Keep the V1 digest format stable across upgrades. Encoding []byte as base64
// binds retries to exact content even when an editor does not know the payload.
func (m Mutation) digest() [32]byte {
	data, err := json.Marshal([]any{"revision:1", m.Workspace, m.Project, m.Artifact, m.Generation, m.Base, m.ToolID, m.ToolVersion, m.SchemaVersion, m.Payload})
	if err != nil {
		panic(err)
	} // scalar types and bytes only
	return sha256.Sum256(data)
}

// All readers and writers take the workspace lock first, including retries.
// The owner edge is the only allowed membership in V1. With READ COMMITTED
// the next query sees receipts committed while waiting for the lock.
func workspaceTx(ctx context.Context, pool *pgxpool.Pool, a Actor, workspace string, generation int64,
	write bool, run func(pgx.Tx, int64) error) error {
	if !validID(a.Account) || !validID(a.Device) || !validID(workspace) || generation < 1 {
		return ErrInvalid
	}
	return pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		lock := "FOR SHARE"
		if write {
			lock = "FOR UPDATE"
		}
		var head int64
		err := tx.QueryRow(ctx, `
    SELECT head FROM bagyt.workspaces
    WHERE id=$1 AND owner_id=$2 AND generation=$3 AND deleted_at IS NULL
      AND sync_until>clock_timestamp() `+lock, workspace, a.Account, generation).Scan(&head)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrDenied
		}
		if err != nil {
			return err
		}
		var valid bool
		err = tx.QueryRow(ctx, `
    SELECT TRUE FROM bagyt.accounts a JOIN bagyt.devices d ON d.account_id=a.id
    WHERE a.id=$1 AND d.id=$2 AND a.disabled_at IS NULL AND d.revoked_at IS NULL
    FOR SHARE OF a,d`, a.Account, a.Device).Scan(&valid)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrDenied
		}
		if err != nil {
			return err
		}
		if a.session != nil {
			if err := a.checkSession(ctx, tx); err != nil {
				return err
			}
		}
		if err := checkManaged(ctx, tx, workspace, generation); err != nil {
			return err
		}
		// Never filter out incompatible documents or advance a cursor past one.
		// Check AFTER locking and authorization, not in a racy session preflight:
		// another device could have upgraded the stream before this write/retry.
		if a.syncVersion != 0 && head != 0 {
			var newer bool
			err := tx.QueryRow(ctx, `
    SELECT EXISTS (
        SELECT 1 FROM bagyt.artifact_revisions r
        JOIN bagyt.artifacts f ON (f.workspace_id,f.project_id,f.id)=(r.workspace_id,r.project_id,r.artifact_id)
        WHERE r.workspace_id=$1 AND r.artifact_id='document' AND f.tool_id='bagyt-project'
          AND r.schema_version>1 AND r.schema_version>$2
    )`, workspace, a.syncVersion).Scan(&newer)
			if err != nil {
				return err
			}
			if newer {
				return errUpgrade
			}
		}
		if err := run(tx, head); err != nil {
			return err
		}
		// Locks prevent revocation races, but cannot freeze the expiry clock.
		if err := checkManaged(ctx, tx, workspace, generation); err != nil {
			return err
		}
		if a.session != nil {
			return a.checkSession(ctx, tx)
		}
		return nil
	})
}

func putRevision(ctx context.Context, tx pgx.Tx, a Actor, workspace, project string, d Document, receipt Receipt) error {
	// A stale client may pick up a v2 import from a newer tab's shared outbox.
	// An incompatible document aborts the whole authorized transaction.
	if a.syncVersion != 0 && d.ToolID == "bagyt-project" && d.SchemaVersion > a.syncVersion {
		return errUpgrade
	}
	_, err := tx.Exec(ctx, `
    INSERT INTO bagyt.artifact_revisions
    (workspace_id,project_id,artifact_id,revision,change_no,tool_version,schema_version,payload)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
		workspace, project, d.Artifact, receipt.Revision, receipt.Change, d.ToolVersion, d.SchemaVersion, d.Payload)
	return err
}

func Commit(ctx context.Context, pool *pgxpool.Pool, a Actor, m Mutation) (Receipt, error) {
	if err := m.validate(a); err != nil {
		return Receipt{}, err
	}
	digest := m.digest()
	var receipt Receipt
	err := workspaceTx(ctx, pool, a, m.Workspace, m.Generation, true, func(tx pgx.Tx, head int64) error {
		var permitted bool
		err := tx.QueryRow(ctx, `
    SELECT TRUE FROM bagyt.projects p
    JOIN bagyt.artifacts f ON (f.workspace_id,f.project_id)=(p.workspace_id,p.id)
    WHERE p.workspace_id=$1 AND p.id=$2 AND f.id=$3 AND f.tool_id=$4
      AND p.deleted_at IS NULL AND f.deleted_at IS NULL
    FOR SHARE OF p,f`, m.Workspace, m.Project, m.Artifact, m.ToolID).Scan(&permitted)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrDenied
		}
		if err != nil {
			return err
		}

		var stored []byte
		err = tx.QueryRow(ctx, `
    SELECT t.digest,r.revision,t.change_no
    FROM bagyt.receipts t JOIN bagyt.artifact_revisions r USING (workspace_id,change_no)
    WHERE t.workspace_id=$1 AND t.device_id=$2 AND t.operation_id=$3`,
			m.Workspace, a.Device, m.Operation).Scan(&stored, &receipt.Revision, &receipt.Change)
		if err == nil {
			if !bytes.Equal(stored, digest[:]) {
				return ErrReuse
			}
			return nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		var latest int64
		var schema int32
		err = tx.QueryRow(ctx, `
    SELECT revision,schema_version FROM bagyt.artifact_revisions
    WHERE workspace_id=$1 AND project_id=$2 AND artifact_id=$3
    ORDER BY revision DESC LIMIT 1`, m.Workspace, m.Project, m.Artifact).Scan(&latest, &schema)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if latest != m.Base {
			return ErrConflict
		}
		if m.Artifact == "document" && m.ToolID == "bagyt-project" && latest > 0 && m.SchemaVersion != schema {
			return ErrInvalid // copy different envelopes into new projects, never implicitly migrate a shared slot
		}

		receipt = Receipt{Revision: latest + 1, Change: head + 1}
		if _, err = tx.Exec(ctx, "UPDATE bagyt.workspaces SET head=$2 WHERE id=$1", m.Workspace, receipt.Change); err != nil {
			return err
		}
		if err := putRevision(ctx, tx, a, m.Workspace, m.Project, m.document(), receipt); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
    INSERT INTO bagyt.receipts
    (workspace_id,account_id,device_id,operation_id,digest,change_no)
    VALUES ($1,$2,$3,$4,$5,$6)`, m.Workspace, a.Account, a.Device, m.Operation, digest[:], receipt.Change)
		return err
	})
	if err != nil {
		return Receipt{}, err
	}
	return receipt, nil
}
