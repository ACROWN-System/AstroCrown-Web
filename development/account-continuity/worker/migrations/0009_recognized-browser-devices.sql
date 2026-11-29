-- Optional, opt-in browser recognition. The random token is held in an
-- HttpOnly first-party cookie and stored only as a SHA-256 hash. It is never
-- accepted by activeAccount() and cannot authenticate, recover or authorise.
-- No user-agent, IP address, browser fingerprint, device serial or wallet secret
-- is stored. One browser token may be associated with multiple AstroCrown accounts.
CREATE TABLE IF NOT EXISTS auth_recognized_browsers (
  device_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  wallet_provider_hint TEXT NOT NULL DEFAULT '' CHECK (length(wallet_provider_hint) <= 64),
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  UNIQUE (account_id, token_hash),
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS auth_recognized_browsers_token_active_idx
  ON auth_recognized_browsers(token_hash, expires_at, revoked_at);

CREATE INDEX IF NOT EXISTS auth_recognized_browsers_account_active_idx
  ON auth_recognized_browsers(account_id, expires_at, revoked_at);
