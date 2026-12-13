-- No users, storage permissions or implicit cloud access are seeded here.
CREATE TABLE bagyt.accounts (
    id uuid PRIMARY KEY,
    disabled_at timestamptz
);

CREATE TABLE bagyt.devices (
    account_id uuid NOT NULL REFERENCES bagyt.accounts,
    id uuid NOT NULL,
    revoked_at timestamptz,
    PRIMARY KEY (account_id, id)
);

CREATE TABLE bagyt.workspaces (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES bagyt.accounts,
    generation bigint NOT NULL DEFAULT 1 CHECK (generation > 0),
    head bigint NOT NULL DEFAULT 0 CHECK (head >= 0),
    -- Projection of the permission decision; NULL denies. Never set by a client.
    sync_until timestamptz,
    deleted_at timestamptz,
    UNIQUE (id, owner_id)
);

CREATE TABLE bagyt.projects (
    workspace_id uuid NOT NULL REFERENCES bagyt.workspaces,
    id text NOT NULL CHECK (id ~ '^[A-Za-z0-9_-]{1,96}$'),
    content_id text NOT NULL CHECK (length(content_id) BETWEEN 1 AND 160),
    content_revision text NOT NULL CHECK (length(content_revision) BETWEEN 1 AND 80),
    deleted_at timestamptz,
    PRIMARY KEY (workspace_id, id)
);

CREATE TABLE bagyt.artifacts (
    workspace_id uuid NOT NULL,
    project_id text NOT NULL,
    id text NOT NULL CHECK (id ~ '^[A-Za-z0-9_-]{1,96}$'),
    tool_id text NOT NULL CHECK (length(tool_id) BETWEEN 1 AND 160),
    deleted_at timestamptz,
    PRIMARY KEY (workspace_id, project_id, id),
    FOREIGN KEY (workspace_id, project_id) REFERENCES bagyt.projects
);

-- Immutable small documents. Exact bytes are retained, not re-encoded from jsonb.
-- Also the ordered change stream for this first mutation type.
CREATE TABLE bagyt.artifact_revisions (
    workspace_id uuid NOT NULL,
    project_id text NOT NULL,
    artifact_id text NOT NULL,
    revision bigint NOT NULL CHECK (revision > 0),
    change_no bigint NOT NULL CHECK (change_no > 0),
    tool_version text NOT NULL CHECK (length(tool_version) BETWEEN 1 AND 80),
    schema_version integer NOT NULL CHECK (schema_version > 0),
    payload bytea NOT NULL CHECK (octet_length(payload) BETWEEN 1 AND 1048576),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (workspace_id, project_id, artifact_id, revision),
    UNIQUE (workspace_id, change_no),
    FOREIGN KEY (workspace_id, project_id, artifact_id) REFERENCES bagyt.artifacts
);

CREATE TABLE bagyt.receipts (
    workspace_id uuid NOT NULL,
    account_id uuid NOT NULL,
    device_id uuid NOT NULL,
    operation_id uuid NOT NULL,
    digest bytea NOT NULL CHECK (octet_length(digest) = 32),
    change_no bigint NOT NULL,
    PRIMARY KEY (workspace_id, device_id, operation_id),
    UNIQUE (workspace_id, change_no),
    FOREIGN KEY (workspace_id, account_id) REFERENCES bagyt.workspaces (id, owner_id),
    FOREIGN KEY (account_id, device_id) REFERENCES bagyt.devices,
    FOREIGN KEY (workspace_id, change_no) REFERENCES bagyt.artifact_revisions (workspace_id, change_no)
);
