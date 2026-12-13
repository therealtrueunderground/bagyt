-- V1: one verified representative per managed workspace. There is no
-- backfill from sync_until: a legacy projection is not a consent receipt.
CREATE TABLE bagyt.guardian_links (
    workspace_id uuid PRIMARY KEY,
    owner_id uuid NOT NULL,
    guardian_id uuid NOT NULL REFERENCES bagyt.accounts,
    revoked_at timestamptz,
    CHECK (owner_id <> guardian_id),
    FOREIGN KEY (workspace_id, owner_id) REFERENCES bagyt.workspaces (id, owner_id),
    UNIQUE (workspace_id, owner_id, guardian_id)
);

-- This is an authorization projection, not a store of identity documents.
-- receipt_id references a separate verified decision; no IDs are generated here.
CREATE TABLE bagyt.sync_consents (
    workspace_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    guardian_id uuid NOT NULL,
    generation bigint NOT NULL CHECK (generation > 0),
    policy text NOT NULL CHECK (length(policy) BETWEEN 1 AND 64),
    receipt_id uuid NOT NULL UNIQUE,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    expires_at timestamptz NOT NULL CHECK (isfinite(expires_at) AND expires_at > recorded_at),
    revoked_at timestamptz,
    PRIMARY KEY (workspace_id, generation),
    FOREIGN KEY (workspace_id, owner_id, guardian_id)
        REFERENCES bagyt.guardian_links (workspace_id, owner_id, guardian_id)
);

CREATE INDEX device_active_sessions ON bagyt.device_sessions(account_id, device_id)
    WHERE revoked_at IS NULL;
