package projects

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	maxProjects  = 16
	maxDocuments = 64
	maxBytes     = 4 << 20
)

// GuestSnapshot is a frozen, explicitly selected set of new projects. Allocate
// stable destination IDs once, independent of the title or embedded source ID.
type GuestSnapshot struct {
	Workspace, ImportID string
	Generation          int64
	Projects            []GuestProject
}

type GuestProject struct {
	Project, ContentID, ContentRevision string
	Artifacts                           []Document
}

// FirstChange..LastChange addresses every document in manifest order at
// revision 1. It is an acknowledgment, NOT a replacement for a pull cursor.
type ImportReceipt struct {
	Digest                  [32]byte
	FirstChange, LastChange int64
}

// Fingerprint binds the target, order, IDs, versions and exact contents.
// SHA-256 over LF-terminated JSON arrays; no float or map encoding. Payloads
// contribute their lowercase SHA-256 hex so a frozen manifest stays small.
func (s GuestSnapshot) Fingerprint() ([32]byte, error) {
	if !validID(s.Workspace) || !validID(s.ImportID) || s.Generation < 1 ||
		len(s.Projects) == 0 || len(s.Projects) > maxProjects {
		return [32]byte{}, ErrInvalid
	}
	h := sha256.New()
	write := func(fields ...any) {
		line, err := json.Marshal(fields)
		if err != nil {
			panic(err) // fixed scalar types only
		}
		h.Write(line)
		h.Write([]byte{'\n'})
	}
	write("guest:1", s.Workspace, s.Generation, s.ImportID)
	total, count := 0, 0
	projects := make(map[string]bool)
	for _, p := range s.Projects {
		if !identifier.MatchString(p.Project) || !identifier.MatchString(p.ContentID) ||
			!version.MatchString(p.ContentRevision) || projects[p.Project] ||
			len(p.Artifacts) == 0 || len(p.Artifacts) > maxDocuments-count {
			return [32]byte{}, ErrInvalid
		}
		projects[p.Project] = true
		count += len(p.Artifacts)
		write("project", p.Project, p.ContentID, p.ContentRevision)
		artifacts := make(map[string]bool)
		for _, d := range p.Artifacts {
			if !d.valid() || artifacts[d.Artifact] || len(d.Payload) > maxBytes-total {
				return [32]byte{}, ErrInvalid
			}
			artifacts[d.Artifact] = true
			total += len(d.Payload)
			digest := sha256.Sum256(d.Payload)
			write("artifact", d.Artifact, d.ToolID, d.ToolVersion, d.SchemaVersion, hex.EncodeToString(digest[:]))
		}
	}
	return [32]byte(h.Sum(nil)), nil
}

// ImportGuest cannot replace anything, not even a tombstone. Just as for
// Commit, a trusted caller must validate tool semantics and permission first.
// No blob references, quota allocation or untrusted transport decoding here.
func ImportGuest(ctx context.Context, pool *pgxpool.Pool, a Actor, s GuestSnapshot) (ImportReceipt, error) {
	sum, err := s.Fingerprint()
	if err != nil {
		return ImportReceipt{}, err
	}
	ack := ImportReceipt{Digest: sum}
	err = workspaceTx(ctx, pool, a, s.Workspace, s.Generation, true, func(tx pgx.Tx, head int64) error {
		var stored []byte
		err := tx.QueryRow(ctx, `
    SELECT digest,first_change,last_change FROM bagyt.guest_imports
    WHERE workspace_id=$1 AND import_id=$2 AND account_id=$3`,
			s.Workspace, s.ImportID, a.Account).Scan(&stored, &ack.FirstChange, &ack.LastChange)
		if err == nil {
			if !bytes.Equal(stored, sum[:]) {
				return ErrReuse
			}
			// Even if a deletion did not rotate the generation, do not
			// confirm an import that no longer exists in full.
			var live int64
			err = tx.QueryRow(ctx, `
    SELECT count(*) FROM (
        SELECT 1 FROM bagyt.artifact_revisions r
        JOIN bagyt.projects p ON (p.workspace_id,p.id)=(r.workspace_id,r.project_id)
        JOIN bagyt.artifacts f ON (f.workspace_id,f.project_id,f.id)=(r.workspace_id,r.project_id,r.artifact_id)
        WHERE r.workspace_id=$1 AND r.change_no BETWEEN $2 AND $3
          AND p.deleted_at IS NULL AND f.deleted_at IS NULL FOR SHARE OF p,f
    ) AS active`, s.Workspace, ack.FirstChange, ack.LastChange).Scan(&live)
			if err == nil && live != ack.LastChange-ack.FirstChange+1 {
				return ErrDenied
			}
			return err
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}

		ack.FirstChange, ack.LastChange = head+1, head
		for _, p := range s.Projects {
			result, err := tx.Exec(ctx, `
    INSERT INTO bagyt.projects(workspace_id,id,content_id,content_revision)
    VALUES ($1,$2,$3,$4) ON CONFLICT (workspace_id,id) DO NOTHING`,
				s.Workspace, p.Project, p.ContentID, p.ContentRevision)
			if err != nil {
				return err
			}
			if result.RowsAffected() != 1 {
				return ErrConflict
			}
			for _, d := range p.Artifacts {
				_, err := tx.Exec(ctx, `
    INSERT INTO bagyt.artifacts(workspace_id,project_id,id,tool_id)
    VALUES ($1,$2,$3,$4)`, s.Workspace, p.Project, d.Artifact, d.ToolID)
				if err != nil {
					return err
				}
				ack.LastChange++
				if err = putRevision(ctx, tx, a, s.Workspace, p.Project, d, Receipt{Revision: 1, Change: ack.LastChange}); err != nil {
					return err
				}
			}
		}
		if _, err = tx.Exec(ctx, "UPDATE bagyt.workspaces SET head=$2 WHERE id=$1", s.Workspace, ack.LastChange); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
    INSERT INTO bagyt.guest_imports(workspace_id,account_id,device_id,import_id,digest,first_change,last_change)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, s.Workspace, a.Account, a.Device, s.ImportID, sum[:], ack.FirstChange, ack.LastChange)
		return err
	})
	if err != nil {
		return ImportReceipt{}, err
	}
	return ack, nil
}
