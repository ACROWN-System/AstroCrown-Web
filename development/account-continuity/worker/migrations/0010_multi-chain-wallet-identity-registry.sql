-- Namespace-aware wallet identity registry foundation.
-- This is a shadow registry for migration safety: existing EVM account-auth routes
-- remain authoritative in this phase. New wallet families are NOT enabled here.
--
-- The registry stores public wallet identity and proof metadata only. It never
-- stores private keys, seed phrases, signing material, RPC credentials or tokens.

CREATE TABLE IF NOT EXISTS auth_wallet_identity_registry (
  identity_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE CASCADE,
  wallet_role TEXT NOT NULL CHECK (wallet_role IN ('primary', 'linked')),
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

-- Every account has at most one active primary identity, regardless of chain.
CREATE UNIQUE INDEX IF NOT EXISTS auth_wallet_identity_one_primary_per_account_idx
  ON auth_wallet_identity_registry(account_id)
  WHERE wallet_role = 'primary' AND active = 1;

-- An EVM EOA is the same signing identity across EVM networks; do not let the
-- same address acquire different AstroCrown identities by changing chain ID.
CREATE UNIQUE INDEX IF NOT EXISTS auth_wallet_identity_active_evm_address_idx
  ON auth_wallet_identity_registry(address_key)
  WHERE chain_namespace = 'eip155' AND active = 1;

-- Other namespaces are chain-specific and use their canonical address key.
CREATE UNIQUE INDEX IF NOT EXISTS auth_wallet_identity_active_chain_address_idx
  ON auth_wallet_identity_registry(chain_namespace, chain_reference, address_key)
  WHERE chain_namespace <> 'eip155' AND active = 1;

CREATE INDEX IF NOT EXISTS auth_wallet_identity_account_role_idx
  ON auth_wallet_identity_registry(account_id, wallet_role, active, created_at);

-- Backfill the already-qualified EVM primary owner wallets.
INSERT INTO auth_wallet_identity_registry (
  identity_id, account_id, wallet_role, chain_namespace, chain_reference,
  address, address_key, address_format, wallet_family, proof_method,
  provider_brand, created_at, active, revoked_at, permission_scope, permission_authorized_at
)
SELECT
  'primary:' || wallet_id, account_id, 'primary', 'eip155', CAST(chain_id AS TEXT),
  address, lower(address), 'evm-checksummed-hex', 'evm-eoa', 'eip191-personal-sign',
  '', created_at, 1, NULL, NULL, NULL
FROM auth_primary_wallets
WHERE active = 1;

-- Backfill optional EVM wallet links while preserving their separate role and
-- the existing wallet-capabilities-only permission lifecycle.
INSERT INTO auth_wallet_identity_registry (
  identity_id, account_id, wallet_role, chain_namespace, chain_reference,
  address, address_key, address_format, wallet_family, proof_method,
  provider_brand, created_at, active, revoked_at, permission_scope, permission_authorized_at
)
SELECT
  'linked:' || link_id, account_id, 'linked', 'eip155', CAST(chain_id AS TEXT),
  address, lower(address), 'evm-checksummed-hex', family, 'eip191-personal-sign',
  '', linked_at, active, revoked_at, permission_scope, permission_authorized_at
FROM auth_linked_wallets;

-- New legacy EVM owner rows are mirrored into the registry atomically.
CREATE TRIGGER IF NOT EXISTS auth_primary_wallets_registry_insert
AFTER INSERT ON auth_primary_wallets
WHEN NEW.active = 1
BEGIN
  INSERT INTO auth_wallet_identity_registry (
    identity_id, account_id, wallet_role, chain_namespace, chain_reference,
    address, address_key, address_format, wallet_family, proof_method,
    provider_brand, created_at, active, revoked_at, permission_scope, permission_authorized_at
  ) VALUES (
    'primary:' || NEW.wallet_id, NEW.account_id, 'primary', 'eip155', CAST(NEW.chain_id AS TEXT),
    NEW.address, lower(NEW.address), 'evm-checksummed-hex', 'evm-eoa', NEW.proof_type,
    '', NEW.created_at, 1, NULL, NULL, NULL
  );
END;

-- Additional-wallet changes are mirrored, but their role can never be promoted
-- to primary. Revocation remains a permission change, not an ownership change.
CREATE TRIGGER IF NOT EXISTS auth_linked_wallets_registry_insert
AFTER INSERT ON auth_linked_wallets
BEGIN
  INSERT INTO auth_wallet_identity_registry (
    identity_id, account_id, wallet_role, chain_namespace, chain_reference,
    address, address_key, address_format, wallet_family, proof_method,
    provider_brand, created_at, active, revoked_at, permission_scope, permission_authorized_at
  ) VALUES (
    'linked:' || NEW.link_id, NEW.account_id, 'linked', 'eip155', CAST(NEW.chain_id AS TEXT),
    NEW.address, lower(NEW.address), 'evm-checksummed-hex', NEW.family, 'eip191-personal-sign',
    '', NEW.linked_at, NEW.active, NEW.revoked_at, NEW.permission_scope, NEW.permission_authorized_at
  );
END;

CREATE TRIGGER IF NOT EXISTS auth_linked_wallets_registry_update
AFTER UPDATE OF chain_id, address, active, revoked_at, permission_scope, permission_authorized_at
ON auth_linked_wallets
BEGIN
  INSERT INTO auth_wallet_identity_registry (
    identity_id, account_id, wallet_role, chain_namespace, chain_reference,
    address, address_key, address_format, wallet_family, proof_method,
    provider_brand, created_at, active, revoked_at, permission_scope, permission_authorized_at
  ) VALUES (
    'linked:' || NEW.link_id, NEW.account_id, 'linked', 'eip155', CAST(NEW.chain_id AS TEXT),
    NEW.address, lower(NEW.address), 'evm-checksummed-hex', NEW.family, 'eip191-personal-sign',
    '', NEW.linked_at, NEW.active, NEW.revoked_at, NEW.permission_scope, NEW.permission_authorized_at
  )
  ON CONFLICT(identity_id) DO UPDATE SET
    chain_reference = excluded.chain_reference,
    address = excluded.address,
    address_key = excluded.address_key,
    wallet_family = excluded.wallet_family,
    active = excluded.active,
    revoked_at = excluded.revoked_at,
    permission_scope = excluded.permission_scope,
    permission_authorized_at = excluded.permission_authorized_at;
END;

-- The permanent owner identity is immutable in both the new registry and the
-- legacy table still used by the current EVM authentication implementation.
CREATE TRIGGER IF NOT EXISTS auth_wallet_identity_registry_primary_no_update
BEFORE UPDATE ON auth_wallet_identity_registry
WHEN OLD.wallet_role = 'primary'
BEGIN
  SELECT RAISE(ABORT, 'The permanent primary wallet identity is immutable.');
END;


CREATE TRIGGER IF NOT EXISTS auth_wallet_identity_registry_role_immutable
BEFORE UPDATE OF identity_id, account_id, wallet_role ON auth_wallet_identity_registry
WHEN OLD.identity_id <> NEW.identity_id
  OR OLD.account_id <> NEW.account_id
  OR OLD.wallet_role <> NEW.wallet_role
BEGIN
  SELECT RAISE(ABORT, 'A wallet identity cannot be moved to another account or promoted to primary.');
END;

CREATE TRIGGER IF NOT EXISTS auth_wallet_identity_registry_no_delete
BEFORE DELETE ON auth_wallet_identity_registry
BEGIN
  SELECT RAISE(ABORT, 'Wallet identity history cannot be deleted; linked wallets must be revoked.');
END;

CREATE TRIGGER IF NOT EXISTS auth_primary_wallets_no_update
BEFORE UPDATE ON auth_primary_wallets
BEGIN
  SELECT RAISE(ABORT, 'The permanent primary wallet identity is immutable.');
END;

CREATE TRIGGER IF NOT EXISTS auth_primary_wallets_no_delete
BEFORE DELETE ON auth_primary_wallets
BEGIN
  SELECT RAISE(ABORT, 'The permanent primary wallet identity cannot be deleted.');
END;
