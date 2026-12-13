-- One import can create multiple immutable revisions. It is not an ordinary
-- single-document operation; replay must acknowledge the full original range.
CREATE TABLE bagyt.guest_imports (
    workspace_id uuid NOT NULL,
    account_id uuid NOT NULL,
    device_id uuid NOT NULL,
    import_id uuid NOT NULL,
    digest bytea NOT NULL CHECK (octet_length(digest) = 32),
    first_change bigint NOT NULL,
    last_change bigint NOT NULL CHECK (last_change >= first_change),
    PRIMARY KEY (workspace_id, import_id),
    FOREIGN KEY (workspace_id, account_id) REFERENCES bagyt.workspaces (id, owner_id),
    FOREIGN KEY (account_id, device_id) REFERENCES bagyt.devices,
    FOREIGN KEY (workspace_id, first_change) REFERENCES bagyt.artifact_revisions (workspace_id, change_no),
    FOREIGN KEY (workspace_id, last_change) REFERENCES bagyt.artifact_revisions (workspace_id, change_no)
);
