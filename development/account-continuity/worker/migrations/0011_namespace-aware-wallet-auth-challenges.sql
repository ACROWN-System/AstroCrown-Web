-- Namespace-aware one-time challenges for primary wallet authentication.
-- The existing EVM API remains backward compatible. Only proof adapters listed
-- by PRIMARY_WALLET_AUTH_ADAPTERS may consume a challenge for account sign-in.
-- Signatures and wallet secrets are never persisted in this table.

CREATE TABLE IF NOT EXISTS auth_wallet_identity_challenges (
  challenge_id TEXT PRIMARY KEY,
  chain_namespace TEXT NOT NULL CHECK (chain_namespace IN ('eip155', 'tron', 'solana', 'bip122')),
  chain_reference TEXT NOT NULL CHECK (
    length(chain_reference) BETWEEN 1 AND 128
    AND chain_reference NOT GLOB '*[^A-Za-z0-9._-]*'
    AND (
      chain_namespace <> 'eip155'
      OR (
        chain_reference NOT GLOB '*[^0-9]*'
        AND CAST(chain_reference AS INTEGER) > 0
        AND CAST(chain_reference AS INTEGER) <= 9007199254740991
      )
    )
  ),
  address TEXT NOT NULL CHECK (length(address) BETWEEN 1 AND 128),
  address_key TEXT NOT NULL CHECK (length(address_key) BETWEEN 1 AND 128),
  address_format TEXT NOT NULL CHECK (length(address_format) BETWEEN 1 AND 64),
  wallet_family TEXT NOT NULL CHECK (length(wallet_family) BETWEEN 1 AND 64),
  proof_method TEXT NOT NULL CHECK (length(proof_method) BETWEEN 1 AND 96),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 8192),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  used_at TEXT,
  CHECK (chain_namespace <> 'eip155' OR address_key = lower(address))
);

CREATE INDEX IF NOT EXISTS auth_wallet_identity_challenges_expiry_idx
  ON auth_wallet_identity_challenges(expires_at, used_at, created_at);

CREATE INDEX IF NOT EXISTS auth_wallet_identity_challenges_identity_idx
  ON auth_wallet_identity_challenges(chain_namespace, chain_reference, address_key, used_at, expires_at);
