-- Account-owned Token Studio projects.
-- This migration file is not applied automatically by application deployment.
-- Project identity is scoped to the authenticated account; client-supplied account IDs are never stored as authority.

CREATE TABLE IF NOT EXISTS token_studio_projects (
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  project_name TEXT NOT NULL,
  project_json TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT,
  deleted_at TEXT,
  PRIMARY KEY (account_id, project_id),
  CHECK (length(project_name) BETWEEN 1 AND 80),
  CHECK (length(CAST(project_json AS BLOB)) <= 40960)
);

CREATE UNIQUE INDEX IF NOT EXISTS token_studio_projects_account_name_unique_idx
  ON token_studio_projects(account_id, project_name COLLATE NOCASE)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS token_studio_projects_account_updated_idx
  ON token_studio_projects(account_id, updated_at DESC, project_id);

CREATE INDEX IF NOT EXISTS token_studio_projects_account_deleted_idx
  ON token_studio_projects(account_id, deleted_at, updated_at DESC);
