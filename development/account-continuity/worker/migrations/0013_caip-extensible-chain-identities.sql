-- CAIP-2/CAIP-10 extensibility for future wallet and chain adapters.
-- This migration widens storage formats; it does NOT enable new authentication adapters.
-- Only explicit entries in PRIMARY_WALLET_AUTH_ADAPTERS can authenticate an account.
--
-- Current identity records are live identity metadata and are normalised to the
-- canonical CAIP-2 references for Solana mainnet and TRON mainnet.
-- Historical agreement receipts are append-only evidence: their original chain
-- references are preserved exactly as recorded.
--
-- Outstanding one-use challenges are ephemeral and deliberately invalidated.
-- Their signed messages embed the former chain reference; users must request a
-- fresh challenge after migration rather than verifying a stale/non-canonical one.

CREATE TABLE auth_wallet_identity_registry_next (
  identity_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE CASCADE,
  wallet_role TEXT NOT NULL CHECK (wallet_role IN ('primary', 'linked')),
  chain_namespace TEXT NOT NULL CHECK (
    length(chain_namespace) BETWEEN 3 AND 8
    AND chain_namespace NOT GLOB '*[^a-z0-9-]*'
  ),
  chain_reference TEXT NOT NULL CHECK (
    length(chain_reference) BETWEEN 1 AND 32
    AND chain_reference NOT GLOB '*[^A-Za-z0-9_-]*'
  ),
  address TEXT NOT NULL CHECK (
    length(address) BETWEEN 1 AND 128
    AND address NOT GLOB '*[^A-Za-z0-9.%_-]*'
  ),
  address_key TEXT NOT NULL CHECK (
    length(address_key) BETWEEN 1 AND 128
    AND address_key NOT GLOB '*[^A-Za-z0-9.%_-]*'
  ),
  address_format TEXT NOT NULL CHECK (length(address_format) BETWEEN 1 AND 64),
  wallet_family TEXT NOT NULL CHECK (length(wallet_family) BETWEEN 1 AND 64),
  proof_method TEXT NOT NULL CHECK (length(proof_method) BETWEEN 1 AND 96),
  provider_brand TEXT NOT NULL DEFAULT '' CHECK (length(provider_brand) <= 64),
  created_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  revoked_at TEXT,
  permission_scope TEXT,
  permission_authorized_at TEXT,
  CHECK (
    (wallet_role = 'primary' AND active = 1 AND revoked_at IS NULL
      AND permission_scope IS NULL AND permission_authorized_at IS NULL)
    OR
    (wallet_role = 'linked' AND permission_scope = 'wallet-capabilities-only'
      AND (
        (active = 1 AND revoked_at IS NULL AND permission_authorized_at IS NOT NULL)
        OR
        (active = 0 AND revoked_at IS NOT NULL AND permission_authorized_at IS NULL)
      ))
  ),
  CHECK (chain_namespace <> 'eip155' OR address_key = lower(address))
);

INSERT INTO auth_wallet_identity_registry_next (
  identity_id, account_id, wallet_role, chain_namespace, chain_reference,
  address, address_key, address_format, wallet_family, proof_method,
  provider_brand, created_at, active, revoked_at, permission_scope, permission_authorized_at
)
SELECT
  identity_id, account_id, wallet_role, chain_namespace,
  CASE
    WHEN chain_namespace = 'solana' AND chain_reference = 'mainnet'
      THEN '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
    WHEN chain_namespace = 'tron' AND lower(chain_reference) = '0x2b6653dc'
      THEN '728126428'
    ELSE chain_reference
  END,
  address, address_key, address_format, wallet_family, proof_method,
  provider_brand, created_at, active, revoked_at, permission_scope, permission_authorized_at
FROM auth_wallet_identity_registry;

DROP TABLE auth_wallet_identity_registry;
ALTER TABLE auth_wallet_identity_registry_next RENAME TO auth_wallet_identity_registry;

-- EOAs are the same signing identity across EVM networks. Contract accounts
-- are chain-specific and must not be collapsed into the EOA uniqueness rule.
CREATE UNIQUE INDEX auth_wallet_identity_one_primary_per_account_idx
  ON auth_wallet_identity_registry(account_id)
  WHERE wallet_role = 'primary' AND active = 1;

CREATE UNIQUE INDEX auth_wallet_identity_active_evm_address_idx
  ON auth_wallet_identity_registry(address_key)
  WHERE chain_namespace = 'eip155' AND wallet_family = 'evm-eoa' AND active = 1;

CREATE UNIQUE INDEX auth_wallet_identity_active_chain_address_idx
  ON auth_wallet_identity_registry(chain_namespace, chain_reference, address_key)
  WHERE active = 1 AND (chain_namespace <> 'eip155' OR wallet_family <> 'evm-eoa');

CREATE INDEX auth_wallet_identity_account_role_idx
  ON auth_wallet_identity_registry(account_id, wallet_role, active, created_at);

-- Recreate identity immutability/history triggers removed with the old table.
CREATE TRIGGER auth_wallet_identity_registry_primary_no_update
BEFORE UPDATE ON auth_wallet_identity_registry
WHEN OLD.wallet_role = 'primary'
BEGIN
  SELECT RAISE(ABORT, 'The permanent primary wallet identity is immutable.');
END;

CREATE TRIGGER auth_wallet_identity_registry_role_immutable
BEFORE UPDATE OF identity_id, account_id, wallet_role ON auth_wallet_identity_registry
WHEN OLD.identity_id <> NEW.identity_id
  OR OLD.account_id <> NEW.account_id
  OR OLD.wallet_role <> NEW.wallet_role
BEGIN
  SELECT RAISE(ABORT, 'A wallet identity cannot be moved to another account or promoted to primary.');
END;

CREATE TRIGGER auth_wallet_identity_registry_no_delete
BEFORE DELETE ON auth_wallet_identity_registry
BEGIN
  SELECT RAISE(ABORT, 'Wallet identity history cannot be deleted; linked wallets must be revoked.');
END;

-- Challenges are short-lived, one-use authentication material. All outstanding
-- challenges are discarded because Solana/TRON challenge messages are chain-ID-bound.
DROP TABLE auth_wallet_identity_challenges;

CREATE TABLE auth_wallet_identity_challenges (
  challenge_id TEXT PRIMARY KEY,
  chain_namespace TEXT NOT NULL CHECK (
    length(chain_namespace) BETWEEN 3 AND 8
    AND chain_namespace NOT GLOB '*[^a-z0-9-]*'
  ),
  chain_reference TEXT NOT NULL CHECK (
    length(chain_reference) BETWEEN 1 AND 32
    AND chain_reference NOT GLOB '*[^A-Za-z0-9_-]*'
  ),
  address TEXT NOT NULL CHECK (
    length(address) BETWEEN 1 AND 128
    AND address NOT GLOB '*[^A-Za-z0-9.%_-]*'
  ),
  address_key TEXT NOT NULL CHECK (
    length(address_key) BETWEEN 1 AND 128
    AND address_key NOT GLOB '*[^A-Za-z0-9.%_-]*'
  ),
  address_format TEXT NOT NULL CHECK (length(address_format) BETWEEN 1 AND 64),
  wallet_family TEXT NOT NULL CHECK (length(wallet_family) BETWEEN 1 AND 64),
  proof_method TEXT NOT NULL CHECK (length(proof_method) BETWEEN 1 AND 96),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 8192),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  used_at TEXT,
  CHECK (chain_namespace <> 'eip155' OR address_key = lower(address))
);

CREATE INDEX auth_wallet_identity_challenges_expiry_idx
  ON auth_wallet_identity_challenges(expires_at, used_at, created_at);

CREATE INDEX auth_wallet_identity_challenges_identity_idx
  ON auth_wallet_identity_challenges(chain_namespace, chain_reference, address_key, used_at, expires_at);

-- Agreement receipts are immutable historical evidence. Rebuild only to widen
-- their future namespace constraints; do not rewrite historical chain references.
CREATE TABLE auth_agreement_acceptances_next (
  acceptance_id TEXT PRIMARY KEY,
  account_id TEXT,
  consent_scope TEXT NOT NULL CHECK (consent_scope IN ('account', 'wallet')),
  wallet_identity_hash TEXT NOT NULL CHECK (length(wallet_identity_hash) BETWEEN 20 AND 128),
  chain_namespace TEXT NOT NULL CHECK (
    length(chain_namespace) BETWEEN 3 AND 8
    AND chain_namespace NOT GLOB '*[^a-z0-9-]*'
  ),
  chain_reference TEXT NOT NULL CHECK (
    length(chain_reference) BETWEEN 1 AND 32
    AND chain_reference NOT GLOB '*[^A-Za-z0-9_-]*'
  ),
  provider_id TEXT NOT NULL CHECK (length(provider_id) BETWEEN 1 AND 80),
  account_terms_version TEXT,
  wallet_terms_version TEXT NOT NULL,
  privacy_policy_version TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  CHECK (
    (consent_scope = 'account' AND account_id IS NOT NULL AND account_terms_version IS NOT NULL)
    OR
    (consent_scope = 'wallet' AND account_id IS NULL AND account_terms_version IS NULL)
  )
);

INSERT INTO auth_agreement_acceptances_next (
  acceptance_id, account_id, consent_scope, wallet_identity_hash, chain_namespace,
  chain_reference, provider_id, account_terms_version, wallet_terms_version,
  privacy_policy_version, accepted_at
)
SELECT
  acceptance_id, account_id, consent_scope, wallet_identity_hash, chain_namespace,
  chain_reference, provider_id, account_terms_version, wallet_terms_version,
  privacy_policy_version, accepted_at
FROM auth_agreement_acceptances;

DROP TABLE auth_agreement_acceptances;
ALTER TABLE auth_agreement_acceptances_next RENAME TO auth_agreement_acceptances;

CREATE INDEX auth_agreement_acceptances_account_idx
  ON auth_agreement_acceptances(account_id, accepted_at);

CREATE INDEX auth_agreement_acceptances_wallet_digest_idx
  ON auth_agreement_acceptances(wallet_identity_hash, accepted_at);

CREATE INDEX auth_agreement_acceptances_scope_idx
  ON auth_agreement_acceptances(consent_scope, accepted_at);

CREATE TRIGGER auth_agreement_acceptances_no_update
BEFORE UPDATE ON auth_agreement_acceptances
BEGIN
  SELECT RAISE(ABORT, 'agreement acceptance records are append-only');
END;

CREATE TRIGGER auth_agreement_acceptances_no_delete
BEFORE DELETE ON auth_agreement_acceptances
BEGIN
  SELECT RAISE(ABORT, 'agreement acceptance records are append-only');
END;
