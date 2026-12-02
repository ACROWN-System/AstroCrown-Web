-- Append-only agreement receipts for independent wallet connections and account sign-ins.
-- Wallet identity is stored only as a keyed HMAC digest; no raw public address,
-- signature, provider secret or wallet credential is retained in this ledger.

CREATE TABLE IF NOT EXISTS auth_agreement_acceptances (
  acceptance_id TEXT PRIMARY KEY,
  account_id TEXT,
  consent_scope TEXT NOT NULL CHECK (consent_scope IN ('account', 'wallet')),
  wallet_identity_hash TEXT NOT NULL CHECK (length(wallet_identity_hash) BETWEEN 20 AND 128),
  chain_namespace TEXT NOT NULL CHECK (chain_namespace IN ('eip155', 'tron', 'solana', 'bip122')),
  chain_reference TEXT NOT NULL CHECK (length(chain_reference) BETWEEN 1 AND 128),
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

CREATE INDEX IF NOT EXISTS auth_agreement_acceptances_account_idx
  ON auth_agreement_acceptances(account_id, accepted_at);

CREATE INDEX IF NOT EXISTS auth_agreement_acceptances_wallet_digest_idx
  ON auth_agreement_acceptances(wallet_identity_hash, accepted_at);

CREATE INDEX IF NOT EXISTS auth_agreement_acceptances_scope_idx
  ON auth_agreement_acceptances(consent_scope, accepted_at);

-- Preserve the original acceptance evidence. Corrections or superseding
-- acceptances are represented by new rows, never by overwriting history.
CREATE TRIGGER IF NOT EXISTS auth_agreement_acceptances_no_update
BEFORE UPDATE ON auth_agreement_acceptances
BEGIN
  SELECT RAISE(ABORT, 'agreement acceptance records are append-only');
END;

CREATE TRIGGER IF NOT EXISTS auth_agreement_acceptances_no_delete
BEFORE DELETE ON auth_agreement_acceptances
BEGIN
  SELECT RAISE(ABORT, 'agreement acceptance records are append-only');
END;
