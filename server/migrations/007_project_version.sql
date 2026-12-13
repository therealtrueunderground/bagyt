-- Check the whole immutable stream under the workspace lock without scanning
-- every historical v1 payload on each page, preflight, retry or mutation.
CREATE INDEX bagyt_project_reader_floor ON bagyt.artifact_revisions(workspace_id, schema_version)
    WHERE artifact_id = 'document' AND schema_version > 1;
