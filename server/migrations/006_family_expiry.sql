-- A periodic sweep must not reread all (potentially toasted) PNGs. Preserve
-- only the two opaque identifiers after removal, so a delayed request cannot
-- recycle the reference of an expired or revoked family snapshot.
CREATE INDEX family_expiry ON bagyt.family_grants(expires_at,workspace_id,id);
CREATE TABLE bagyt.family_grant_keys (
    workspace_id uuid NOT NULL REFERENCES bagyt.workspaces(id) ON DELETE CASCADE,
    id uuid NOT NULL,
    PRIMARY KEY (workspace_id,id)
);
INSERT INTO bagyt.family_grant_keys(workspace_id,id)
    SELECT workspace_id,id FROM bagyt.family_grants;
