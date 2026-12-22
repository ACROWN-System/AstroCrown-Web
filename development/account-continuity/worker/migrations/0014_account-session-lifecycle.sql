-- Add server-observed inactivity tracking without changing existing absolute expiries.
-- Existing sessions begin their activity window at their original sign-in time.
ALTER TABLE auth_sessions
  ADD COLUMN last_activity_at INTEGER NOT NULL DEFAULT 0
  CHECK (last_activity_at >= 0);

UPDATE auth_sessions
SET last_activity_at = created_at
WHERE last_activity_at = 0;

CREATE INDEX IF NOT EXISTS auth_sessions_activity_expiry_idx
  ON auth_sessions(account_id, expires_at, last_activity_at);
