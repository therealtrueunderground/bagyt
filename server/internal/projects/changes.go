package projects

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// After is exclusive. Clients must persist Next atomically with the returned
// data, never jump straight to Head, and isolate cursors by account/workspace.
type Cursor struct {
	Workspace         string
	Generation, After int64
}

type Change struct {
	Project, ContentID, ContentRevision string
	Document
	Receipt
}

type Page struct {
	Next    Cursor
	Head    int64
	Changes []Change
}

// Changes reads at most eight 1 MiB documents. An expired generation is denied;
// any gap (for example, a deleted project) requires a fresh authorized snapshot.
// Never move past a gap or return a partial page on failure.
func Changes(ctx context.Context, pool *pgxpool.Pool, a Actor, c Cursor, limit int) (Page, error) {
	if c.After < 0 || limit < 1 || limit > 8 {
		return Page{}, ErrInvalid
	}
	page := Page{Next: c}
	err := workspaceTx(ctx, pool, a, c.Workspace, c.Generation, false, func(tx pgx.Tx, head int64) error {
		if c.After > head {
			return ErrCursor
		}
		page.Head = head
		end := c.After + min(head-c.After, int64(limit))
		rows, err := tx.Query(ctx, `
    SELECT r.change_no,r.revision,p.id,p.content_id,p.content_revision,
           f.id,f.tool_id,r.tool_version,r.schema_version,r.payload
    FROM bagyt.artifact_revisions r
    JOIN bagyt.projects p ON (p.workspace_id,p.id)=(r.workspace_id,r.project_id)
    JOIN bagyt.artifacts f ON (f.workspace_id,f.project_id,f.id)=(r.workspace_id,r.project_id,r.artifact_id)
    WHERE r.workspace_id=$1 AND r.change_no>$2 AND r.change_no<=$3
      AND p.deleted_at IS NULL AND f.deleted_at IS NULL
    ORDER BY r.change_no FOR SHARE OF p,f`, c.Workspace, c.After, end)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var d Change
			if err := rows.Scan(&d.Change, &d.Revision, &d.Project, &d.ContentID, &d.ContentRevision,
				&d.Artifact, &d.ToolID, &d.ToolVersion, &d.SchemaVersion, &d.Payload); err != nil {
				return err
			}
			if d.Change != page.Next.After+1 {
				return ErrCursor
			}
			page.Changes = append(page.Changes, d)
			page.Next.After = d.Change
		}
		if err := rows.Err(); err != nil {
			return err
		}
		if page.Next.After != end {
			return ErrCursor
		}
		return nil
	})
	if err != nil {
		return Page{}, err
	}
	return page, nil
}
