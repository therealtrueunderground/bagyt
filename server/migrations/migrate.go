// Package migrations owns the database contract. Serving never runs DDL.
package migrations

import (
	"context"
	"crypto/sha256"
	"embed"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed *.sql
var files embed.FS

var ErrSchema = errors.New("database schema does not match this build")

// Apply runs on an explicitly selected database with a migration role.
func Apply(ctx context.Context, pool *pgxpool.Pool) error {
	return pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		// A single transaction and a fresh snapshot after waiting for another migrator.
		if _, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(1464616019, 1)"); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
            CREATE SCHEMA IF NOT EXISTS bagyt;
            REVOKE ALL ON SCHEMA bagyt FROM PUBLIC;
            CREATE TABLE IF NOT EXISTS bagyt.schema_versions (
                version int PRIMARY KEY, digest text NOT NULL,
                applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
            )`); err != nil {
			return err
		}
		return verify(ctx, tx, true)
	})
}

// Ready tests the real connection, ledger and readability of the required relations.
func Ready(ctx context.Context, pool *pgxpool.Pool) error {
	return pgx.BeginTxFunc(ctx, pool, pgx.TxOptions{AccessMode: pgx.ReadOnly, IsoLevel: pgx.RepeatableRead}, func(tx pgx.Tx) error {
		return verify(ctx, tx, false)
	})
}

func verify(ctx context.Context, tx pgx.Tx, apply bool) error {
	names, err := files.ReadDir(".")
	if err != nil || len(names) == 0 {
		return ErrSchema
	}
	rows, err := tx.Query(ctx, "SELECT version, digest FROM bagyt.schema_versions ORDER BY version LIMIT $1", len(names)+1)
	if err != nil {
		return err
	}
	defer rows.Close()
	var applied []string
	for rows.Next() {
		var version int
		var digest string
		if err := rows.Scan(&version, &digest); err != nil {
			return err
		}
		if version != len(applied)+1 {
			return ErrSchema
		}
		applied = append(applied, digest)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if len(applied) > len(names) {
		return ErrSchema
	}
	for i, entry := range names {
		name := entry.Name()
		if len(name) < 5 || name[:4] != fmt.Sprintf("%03d_", i+1) {
			return ErrSchema
		}
		sql, err := files.ReadFile(name)
		if err != nil {
			return err
		}
		sum := fmt.Sprintf("%x", sha256.Sum256(sql))
		if i < len(applied) {
			if applied[i] != sum {
				return ErrSchema
			}
			continue
		}
		if !apply {
			return ErrSchema
		}
		if _, err = tx.Exec(ctx, string(sql)); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
		if _, err = tx.Exec(ctx, "INSERT INTO bagyt.schema_versions(version,digest) VALUES($1,$2)", i+1, sum); err != nil {
			return err
		}
	}
	_, err = tx.Exec(ctx, `SELECT a.id,d.id,w.generation,w.head,w.sync_until,p.id,f.id,r.payload,r.change_no,t.digest,
        g.import_id,g.digest,g.first_change,g.last_change,s.token_hash,s.revoked_at,s.expires_at,
        l.owner_id,l.guardian_id,l.revoked_at,c.generation,c.policy,c.receipt_id,c.revoked_at,c.expires_at,
        h.recipient_id,h.source_revision,h.digest,h.png,h.revoked_at,h.expires_at,k.workspace_id,k.id
        FROM bagyt.accounts a, bagyt.devices d, bagyt.workspaces w, bagyt.projects p,
        bagyt.artifacts f, bagyt.artifact_revisions r, bagyt.receipts t, bagyt.guest_imports g,
        bagyt.device_sessions s, bagyt.guardian_links l, bagyt.sync_consents c, bagyt.family_grants h,
        bagyt.family_grant_keys k LIMIT 0`)
	return err
}
