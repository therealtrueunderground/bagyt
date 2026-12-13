-- An explicit grant for a single chosen raster. Never a project membership.
CREATE TABLE bagyt.family_grants (
    workspace_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    recipient_id uuid NOT NULL,
    id uuid NOT NULL,
    generation bigint NOT NULL CHECK (generation > 0),
    project_id text NOT NULL,
    artifact_id text NOT NULL,
    source_revision bigint NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    digest bytea NOT NULL CHECK (octet_length(digest)=32),
    png bytea CHECK (octet_length(png) BETWEEN 1 AND 524288),
    PRIMARY KEY (workspace_id, id),
    CHECK ((revoked_at IS NULL)=(png IS NOT NULL)),
    FOREIGN KEY (workspace_id,owner_id) REFERENCES bagyt.workspaces(id,owner_id) ON DELETE CASCADE,
    FOREIGN KEY (recipient_id) REFERENCES bagyt.accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id,project_id,artifact_id,source_revision)
        REFERENCES bagyt.artifact_revisions(workspace_id,project_id,artifact_id,revision) ON DELETE CASCADE,
    CHECK (owner_id <> recipient_id)
);
