-- Session issuance is a separate trusted operation. No fixture or cleartext secret.
CREATE TABLE bagyt.device_sessions (
    token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
    account_id uuid NOT NULL,
    device_id uuid NOT NULL,
    expires_at timestamptz NOT NULL CHECK (isfinite(expires_at)),
    revoked_at timestamptz,
    FOREIGN KEY (account_id, device_id) REFERENCES bagyt.devices
);
