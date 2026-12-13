package projects

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"image/png"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// FamilyChoice is one explicit, saved raster chosen by the owner. Neither a
// project capability nor a bearer code. Not mounted on the public server.
type FamilyChoice struct {
	Workspace, Project, Artifact, Grant, Recipient string
	Generation, Revision                           int64
	ExpiresAt                                      time.Time
	PNG                                            []byte
}

const familyBytes = 512 << 10

func familyPNG(raw []byte) ([]byte, error) {
	if len(raw) == 0 || len(raw) > familyBytes {
		return nil, ErrInvalid
	}
	cfg, err := png.DecodeConfig(bytes.NewReader(raw))
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 2048 || cfg.Height > 2048 ||
		cfg.Width*cfg.Height > 2_500_000 {
		return nil, ErrInvalid
	}
	image, err := png.Decode(bytes.NewReader(raw))
	if err != nil {
		return nil, ErrInvalid
	}
	// Only image pixels cross the boundary (no text chunks or appended bytes).
	var out bytes.Buffer
	if err := (&png.Encoder{CompressionLevel: png.BestSpeed}).Encode(&out, image); err != nil || out.Len() > familyBytes {
		return nil, ErrInvalid
	}
	return out.Bytes(), nil
}

func issueFamilyGrant(ctx context.Context, pool *pgxpool.Pool, owner Actor, c FamilyChoice) error {
	if owner.session == nil || !validID(c.Grant) || !validID(c.Recipient) ||
		!identifier.MatchString(c.Project) || !identifier.MatchString(c.Artifact) ||
		c.Revision < 1 || c.Recipient == owner.Account || c.ExpiresAt.IsZero() {
		return ErrDenied
	}
	image, err := familyPNG(c.PNG)
	if err != nil {
		return err
	}
	digest := sha256.Sum256(image)
	return workspaceTx(ctx, pool, owner, c.Workspace, c.Generation, true, func(tx pgx.Tx, _ int64) error {
		// Reserve this reference in the same transaction as the grant. A
		// failed issuance rolls it back; removing the PNG never frees the ID.
		key, err := tx.Exec(ctx, `
INSERT INTO bagyt.family_grant_keys(workspace_id,id) VALUES ($1,$2)
ON CONFLICT DO NOTHING`, c.Workspace, c.Grant)
		if err != nil {
			return err
		}
		if key.RowsAffected() != 1 {
			return ErrDenied
		}
		_, err = tx.Exec(ctx, `
DELETE FROM bagyt.family_grants WHERE workspace_id=$1 AND expires_at<=clock_timestamp()`, c.Workspace)
		if err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `
INSERT INTO bagyt.family_grants
    (workspace_id,owner_id,recipient_id,id,generation,project_id,artifact_id,source_revision,expires_at,digest,png)
SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11
FROM bagyt.guardian_links l JOIN bagyt.accounts g ON g.id=l.guardian_id
JOIN bagyt.sync_consents c ON c.workspace_id=l.workspace_id AND c.generation=$5
JOIN bagyt.projects p ON p.workspace_id=l.workspace_id AND p.id=$6
JOIN bagyt.artifacts f ON f.workspace_id=p.workspace_id AND f.project_id=p.id AND f.id=$7
WHERE l.workspace_id=$1 AND l.owner_id=$2 AND l.guardian_id=$3
  AND l.revoked_at IS NULL AND g.disabled_at IS NULL
  AND p.deleted_at IS NULL AND f.deleted_at IS NULL
  AND $9::timestamptz<=c.expires_at
  AND $9::timestamptz BETWEEN clock_timestamp() + interval '1 minute' AND clock_timestamp() + interval '24 hours'
  AND $8=(SELECT max(revision) FROM bagyt.artifact_revisions
      WHERE workspace_id=$1 AND project_id=$6 AND artifact_id=$7)
  AND (SELECT count(*) FROM bagyt.family_grants WHERE workspace_id=$1) < 32
ON CONFLICT (workspace_id,id) DO NOTHING`,
			c.Workspace, owner.Account, c.Recipient, c.Grant, c.Generation,
			c.Project, c.Artifact, c.Revision, c.ExpiresAt.UTC(), digest[:], image)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrDenied
		}
		return nil
	})
}

// Only the verified, still-linked guardian gets these bytes. No listing,
// source metadata, original document, or project access is conferred.
func readFamilyGrant(ctx context.Context, pool *pgxpool.Pool, guardian Actor, workspace, grant string, generation int64) ([]byte, error) {
	if guardian.session == nil || !validID(grant) {
		return nil, ErrDenied
	}
	var raster []byte
	err := guardianTx(ctx, pool, guardian, workspace, generation, func(tx pgx.Tx, owner string) error {
		if err := checkManaged(ctx, tx, workspace, generation); err != nil {
			return err
		}
		var digest []byte
		err := tx.QueryRow(ctx, `
SELECT s.png,s.digest FROM bagyt.family_grants s
JOIN bagyt.projects p ON p.workspace_id=s.workspace_id AND p.id=s.project_id
JOIN bagyt.artifacts f ON f.workspace_id=s.workspace_id AND f.project_id=s.project_id AND f.id=s.artifact_id
WHERE s.workspace_id=$1 AND s.id=$2 AND s.owner_id=$3 AND s.recipient_id=$4 AND s.generation=$5
 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND p.deleted_at IS NULL AND f.deleted_at IS NULL
FOR SHARE OF s,p,f`, workspace, grant, owner, guardian.Account, generation).Scan(&raster, &digest)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrDenied
		}
		if err != nil {
			return err
		}
		hash := sha256.Sum256(raster)
		if !bytes.Equal(hash[:], digest) {
			return ErrDenied
		}
		var current bool
		err = tx.QueryRow(ctx, "SELECT expires_at>clock_timestamp() FROM bagyt.family_grants WHERE workspace_id=$1 AND id=$2", workspace, grant).Scan(&current)
		if err != nil {
			return err
		}
		if !current {
			return ErrDenied
		}
		return checkManaged(ctx, tx, workspace, generation)
	})
	if err != nil {
		return nil, err
	}
	return raster, nil
}

func revokeFamilyGrant(ctx context.Context, pool *pgxpool.Pool, owner Actor, workspace, grant string, generation int64) error {
	if owner.session == nil || !validID(grant) {
		return ErrDenied
	}
	return workspaceTx(ctx, pool, owner, workspace, generation, true, func(tx pgx.Tx, _ int64) error {
		tag, err := tx.Exec(ctx, `
UPDATE bagyt.family_grants SET revoked_at=COALESCE(revoked_at,clock_timestamp()),png=NULL
WHERE workspace_id=$1 AND id=$2 AND owner_id=$3 AND generation=$4`, workspace, grant, owner.Account, generation)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrDenied
		}
		return nil
	})
}
