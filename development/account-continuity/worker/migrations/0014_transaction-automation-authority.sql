-- Separate wallet-owned transaction automation grants from account login/link permissions.
-- This schema stores proposals and independently verified authorization evidence.
-- It does NOT grant chain authority by itself. All execution adapters remain disabled
-- until their own wallet, chain decoder, read-back, expiry and revocation gates pass.

CREATE TABLE auth_transaction_automation_grants (
  grant_id TEXT PRIMARY KEY CHECK (length(grant_id) = 32 AND grant_id NOT GLOB '*[^a-f0-9]*'),
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE RESTRICT,
  owner_wallet_account_id TEXT NOT NULL CHECK (
    length(owner_wallet_account_id) BETWEEN 1 AND 128
    AND owner_wallet_account_id GLOB 'eip155:*'
  ),
  source_wallet_account_id TEXT NOT NULL CHECK (
    length(source_wallet_account_id) BETWEEN 1 AND 128
    AND source_wallet_account_id GLOB 'eip155:*'
  ),
  source_asset_id TEXT NOT NULL CHECK (
    length(source_asset_id) BETWEEN 1 AND 160
    AND source_asset_id GLOB 'eip155:*/erc20:*'
  ),
  destination_asset_id TEXT NOT NULL CHECK (
    length(destination_asset_id) BETWEEN 1 AND 160
    AND destination_asset_id GLOB 'eip155:*/erc20:*'
  ),
  spender_account_id TEXT NOT NULL CHECK (
    length(spender_account_id) BETWEEN 1 AND 128
    AND spender_account_id GLOB 'eip155:*'
  ),
  recipient_account_id TEXT NOT NULL CHECK (
    length(recipient_account_id) BETWEEN 1 AND 128
    AND recipient_account_id GLOB 'eip155:*'
  ),
  max_per_swap_base_units TEXT NOT NULL CHECK (
    length(max_per_swap_base_units) BETWEEN 1 AND 78
    AND substr(max_per_swap_base_units, 1, 1) BETWEEN '1' AND '9'
    AND max_per_swap_base_units NOT GLOB '*[^0-9]*'
  ),
  daily_cap_base_units TEXT NOT NULL CHECK (
    length(daily_cap_base_units) BETWEEN 1 AND 78
    AND substr(daily_cap_base_units, 1, 1) BETWEEN '1' AND '9'
    AND daily_cap_base_units NOT GLOB '*[^0-9]*'
  ),
  lifetime_cap_base_units TEXT NOT NULL CHECK (
    length(lifetime_cap_base_units) BETWEEN 1 AND 78
    AND substr(lifetime_cap_base_units, 1, 1) BETWEEN '1' AND '9'
    AND lifetime_cap_base_units NOT GLOB '*[^0-9]*'
  ),
  max_slippage_bps INTEGER NOT NULL CHECK (max_slippage_bps BETWEEN 0 AND 300),
  max_trades_per_day INTEGER NOT NULL CHECK (max_trades_per_day BETWEEN 1 AND 100),
  operator_type TEXT NOT NULL CHECK (operator_type IN ('account-owner', 'agent')),
  operator_id TEXT NOT NULL CHECK (length(operator_id) BETWEEN 3 AND 128),
  operator_wallet_account_id TEXT NOT NULL CHECK (
    length(operator_wallet_account_id) BETWEEN 1 AND 128
    AND operator_wallet_account_id GLOB 'eip155:*'
  ),
  operator_identity_hash TEXT NOT NULL CHECK (
    length(operator_identity_hash) = 64
    AND operator_identity_hash NOT GLOB '*[^a-f0-9]*'
  ),
  scope_json TEXT NOT NULL CHECK (json_valid(scope_json)),
  scope_hash TEXT NOT NULL CHECK (
    length(scope_hash) = 64
    AND scope_hash NOT GLOB '*[^a-f0-9]*'
  ),
  status TEXT NOT NULL DEFAULT 'awaiting_chain_authorization'
    CHECK (status IN ('awaiting_chain_authorization', 'active', 'revocation_pending', 'revoked', 'expired')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version = 1),
  usage_version INTEGER NOT NULL DEFAULT 0 CHECK (usage_version >= 0),
  created_at INTEGER NOT NULL CHECK (created_at > 0),
  updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  review_at INTEGER NOT NULL CHECK (review_at > created_at AND review_at < expires_at),
  revoked_at INTEGER,
  CHECK (
    (status = 'revoked' AND revoked_at IS NOT NULL)
    OR (status <> 'revoked' AND revoked_at IS NULL)
  ),
  CHECK (json_extract(scope_json, '$.version') = 1),
  CHECK (json_extract(scope_json, '$.action') = 'swap'),
  CHECK (json_extract(scope_json, '$.sourceWalletAccountId') = source_wallet_account_id),
  CHECK (json_extract(scope_json, '$.sourceAssetId') = source_asset_id),
  CHECK (json_extract(scope_json, '$.destinationAssetId') = destination_asset_id),
  CHECK (json_extract(scope_json, '$.spenderAccountId') = spender_account_id),
  CHECK (json_extract(scope_json, '$.recipientAccountId') = recipient_account_id),
  CHECK (json_extract(scope_json, '$.maxPerSwapBaseUnits') = max_per_swap_base_units),
  CHECK (json_extract(scope_json, '$.dailyCapBaseUnits') = daily_cap_base_units),
  CHECK (json_extract(scope_json, '$.lifetimeCapBaseUnits') = lifetime_cap_base_units),
  CHECK (json_extract(scope_json, '$.maxSlippageBps') = max_slippage_bps),
  CHECK (json_extract(scope_json, '$.maxTradesPerDay') = max_trades_per_day),
  CHECK (json_extract(scope_json, '$.expiresAt') = expires_at),
  CHECK (json_extract(scope_json, '$.reviewAt') = review_at),
  CHECK (json_extract(scope_json, '$.operatorType') = operator_type),
  CHECK (json_extract(scope_json, '$.operatorId') = operator_id),
  CHECK (json_extract(scope_json, '$.operatorWalletAccountId') = operator_wallet_account_id),
  CHECK (json_extract(scope_json, '$.onwardDelegationAllowed') = 0),
  CHECK (
    (operator_type = 'account-owner' AND operator_wallet_account_id = owner_wallet_account_id)
    OR operator_type = 'agent'
  ),
  CHECK (
    length(max_per_swap_base_units) < length(daily_cap_base_units)
    OR (length(max_per_swap_base_units) = length(daily_cap_base_units)
      AND max_per_swap_base_units <= daily_cap_base_units COLLATE BINARY)
  ),
  CHECK (
    length(daily_cap_base_units) < length(lifetime_cap_base_units)
    OR (length(daily_cap_base_units) = length(lifetime_cap_base_units)
      AND daily_cap_base_units <= lifetime_cap_base_units COLLATE BINARY)
  )
);

CREATE INDEX auth_transaction_automation_grants_account_idx
  ON auth_transaction_automation_grants(account_id, created_at DESC, grant_id);
CREATE INDEX auth_transaction_automation_grants_status_expiry_idx
  ON auth_transaction_automation_grants(status, expires_at, review_at);

CREATE TRIGGER auth_transaction_automation_grant_usage_version_step
BEFORE UPDATE OF usage_version ON auth_transaction_automation_grants
WHEN NEW.usage_version <> OLD.usage_version
  AND NEW.usage_version <> OLD.usage_version + 1
BEGIN
  SELECT RAISE(ABORT, 'automation execution usage version must advance exactly one reservation at a time');
END;

CREATE TRIGGER auth_transaction_automation_grants_no_delete
BEFORE DELETE ON auth_transaction_automation_grants
BEGIN
  SELECT RAISE(ABORT, 'transaction automation grant records are permanent audit records');
END;

CREATE TRIGGER auth_transaction_automation_grant_scope_immutable
BEFORE UPDATE OF
  grant_id, account_id, owner_wallet_account_id, source_wallet_account_id,
  source_asset_id, destination_asset_id, spender_account_id, recipient_account_id,
  max_per_swap_base_units, daily_cap_base_units, lifetime_cap_base_units,
  max_slippage_bps, max_trades_per_day, operator_type, operator_id,
  operator_wallet_account_id, operator_identity_hash, scope_json, scope_hash, version,
  created_at, expires_at, review_at
ON auth_transaction_automation_grants
BEGIN
  SELECT RAISE(ABORT, 'transaction automation grant scope and owner are immutable; create a new grant');
END;

CREATE TRIGGER auth_transaction_automation_grant_status_transition
BEFORE UPDATE OF status ON auth_transaction_automation_grants
WHEN OLD.status <> NEW.status
  AND NOT (
    (OLD.status = 'awaiting_chain_authorization' AND NEW.status IN ('active', 'revoked', 'expired'))
    OR (OLD.status = 'active' AND NEW.status IN ('revocation_pending', 'expired'))
    OR (OLD.status = 'revocation_pending' AND NEW.status IN ('revoked', 'expired'))
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid transaction automation grant status transition');
END;

CREATE TABLE auth_transaction_automation_challenges (
  challenge_id TEXT PRIMARY KEY CHECK (length(challenge_id) = 32 AND challenge_id NOT GLOB '*[^a-f0-9]*'),
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE RESTRICT,
  session_token_hash TEXT NOT NULL CHECK (length(session_token_hash) BETWEEN 20 AND 128),
  action TEXT NOT NULL CHECK (action IN ('create', 'revoke')),
  grant_id TEXT NOT NULL CHECK (length(grant_id) = 32 AND grant_id NOT GLOB '*[^a-f0-9]*'),
  owner_wallet_account_id TEXT NOT NULL CHECK (owner_wallet_account_id GLOB 'eip155:*'),
  source_wallet_account_id TEXT NOT NULL CHECK (source_wallet_account_id GLOB 'eip155:*'),
  scope_json TEXT NOT NULL CHECK (json_valid(scope_json)),
  scope_hash TEXT NOT NULL CHECK (length(scope_hash) = 64 AND scope_hash NOT GLOB '*[^a-f0-9]*'),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 12000),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at AND expires_at <= created_at + 300),
  used_at TEXT
);
CREATE INDEX auth_transaction_automation_challenges_expiry_idx
  ON auth_transaction_automation_challenges(expires_at, used_at, created_at);
CREATE INDEX auth_transaction_automation_challenges_account_idx
  ON auth_transaction_automation_challenges(account_id, session_token_hash, action, expires_at);

CREATE TABLE auth_transaction_automation_authorizations (
  authorization_id TEXT PRIMARY KEY CHECK (length(authorization_id) = 32 AND authorization_id NOT GLOB '*[^a-f0-9]*'),
  grant_id TEXT NOT NULL REFERENCES auth_transaction_automation_grants(grant_id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE RESTRICT,
  adapter_id TEXT NOT NULL CHECK (length(adapter_id) BETWEEN 3 AND 96),
  authorization_kind TEXT NOT NULL CHECK (authorization_kind IN ('erc-7715', 'permit2-allowance', 'smart-account-session')),
  source_wallet_account_id TEXT NOT NULL,
  source_asset_id TEXT NOT NULL,
  spender_account_id TEXT NOT NULL,
  allowance_base_units TEXT NOT NULL CHECK (
    length(allowance_base_units) BETWEEN 1 AND 78
    AND substr(allowance_base_units, 1, 1) BETWEEN '1' AND '9'
    AND allowance_base_units NOT GLOB '*[^0-9]*'
  ),
  scope_hash TEXT NOT NULL CHECK (length(scope_hash) = 64 AND scope_hash NOT GLOB '*[^a-f0-9]*'),
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('wallet-permission-readback', 'onchain-transaction-receipt', 'onchain-state-readback')),
  evidence_reference TEXT NOT NULL CHECK (length(evidence_reference) BETWEEN 1 AND 256),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  verified_at INTEGER NOT NULL CHECK (verified_at > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  revoked_at INTEGER,
  revocation_evidence_reference TEXT,
  CHECK (
    (status = 'revoked' AND revoked_at IS NOT NULL AND revocation_evidence_reference IS NOT NULL)
    OR (status <> 'revoked' AND revoked_at IS NULL AND revocation_evidence_reference IS NULL)
  )
);

CREATE UNIQUE INDEX auth_transaction_automation_one_active_authorization_idx
  ON auth_transaction_automation_authorizations(grant_id)
  WHERE status = 'active';
CREATE INDEX auth_transaction_automation_authorizations_account_idx
  ON auth_transaction_automation_authorizations(account_id, status, expires_at);

CREATE INDEX auth_transaction_automation_authorizations_grant_history_idx
  ON auth_transaction_automation_authorizations(account_id, grant_id, created_at DESC, authorization_id DESC);

CREATE TRIGGER auth_transaction_automation_authorization_insert_guard
BEFORE INSERT ON auth_transaction_automation_authorizations
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM auth_transaction_automation_grants g
    WHERE g.grant_id = NEW.grant_id
      AND g.account_id = NEW.account_id
      AND g.status = 'awaiting_chain_authorization'
      AND g.scope_hash = NEW.scope_hash
      AND g.source_wallet_account_id = NEW.source_wallet_account_id
      AND g.source_asset_id = NEW.source_asset_id
      AND g.spender_account_id = NEW.spender_account_id
      AND NEW.expires_at <= g.expires_at
      AND NEW.verified_at >= NEW.created_at
      AND NEW.verified_at <= CAST(strftime('%s', 'now') AS INTEGER)
      AND NEW.expires_at > CAST(strftime('%s', 'now') AS INTEGER)
      AND (
        length(NEW.allowance_base_units) < length(g.lifetime_cap_base_units)
        OR (
          length(NEW.allowance_base_units) = length(g.lifetime_cap_base_units)
          AND NEW.allowance_base_units <= g.lifetime_cap_base_units COLLATE BINARY
        )
      )
  ) THEN RAISE(ABORT, 'chain authorization does not exactly match a pending grant scope') END;
END;

CREATE TRIGGER auth_transaction_automation_authorization_immutable
BEFORE UPDATE OF
  authorization_id, grant_id, account_id, adapter_id, authorization_kind,
  source_wallet_account_id, source_asset_id, spender_account_id,
  allowance_base_units, scope_hash, evidence_type, evidence_reference,
  created_at, expires_at, verified_at
ON auth_transaction_automation_authorizations
BEGIN
  SELECT RAISE(ABORT, 'verified chain authorization evidence is immutable');
END;

CREATE TRIGGER auth_transaction_automation_authorization_status_transition
BEFORE UPDATE OF status ON auth_transaction_automation_authorizations
WHEN OLD.status <> NEW.status
  AND NOT (
    OLD.status = 'active' AND NEW.status IN ('revoked', 'expired')
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid chain authorization status transition');
END;

CREATE TRIGGER auth_transaction_automation_authorization_expiry_guard
BEFORE UPDATE OF status ON auth_transaction_automation_authorizations
WHEN NEW.status = 'expired' AND OLD.status <> 'expired'
  AND NEW.expires_at > CAST(strftime('%s', 'now') AS INTEGER)
BEGIN
  SELECT RAISE(ABORT, 'chain authorization may be marked expired only after its expiry');
END;

CREATE TRIGGER auth_transaction_automation_authorization_revocation_evidence_once
BEFORE UPDATE OF revoked_at, revocation_evidence_reference
ON auth_transaction_automation_authorizations
WHEN OLD.revoked_at IS NOT NULL OR OLD.revocation_evidence_reference IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'chain revocation evidence is immutable once recorded');
END;

CREATE TRIGGER auth_transaction_automation_authorizations_no_delete
BEFORE DELETE ON auth_transaction_automation_authorizations
BEGIN
  SELECT RAISE(ABORT, 'chain authorization evidence cannot be deleted');
END;

CREATE TRIGGER auth_transaction_automation_grant_activation_guard
BEFORE UPDATE OF status ON auth_transaction_automation_grants
WHEN NEW.status = 'active' AND OLD.status <> 'active'
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM auth_transaction_automation_authorizations a
    WHERE a.grant_id = NEW.grant_id
      AND a.account_id = NEW.account_id
      AND a.scope_hash = NEW.scope_hash
      AND a.source_wallet_account_id = NEW.source_wallet_account_id
      AND a.source_asset_id = NEW.source_asset_id
      AND a.spender_account_id = NEW.spender_account_id
      AND a.status = 'active'
      AND a.verified_at > 0
      AND a.expires_at > CAST(strftime('%s', 'now') AS INTEGER)
      AND a.expires_at <= NEW.expires_at
      AND NEW.review_at > CAST(strftime('%s', 'now') AS INTEGER)
  ) THEN RAISE(ABORT, 'grant cannot become active without matching verified on-chain or wallet permission evidence') END;
END;

CREATE TRIGGER auth_transaction_automation_grant_revocation_guard
BEFORE UPDATE OF status ON auth_transaction_automation_grants
WHEN NEW.status = 'revoked' AND OLD.status <> 'revoked'
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM auth_transaction_automation_authorizations a
    WHERE a.grant_id = NEW.grant_id AND a.account_id = NEW.account_id
      AND a.status = 'active'
      AND a.expires_at > CAST(strftime('%s', 'now') AS INTEGER)
  ) THEN RAISE(ABORT, 'grant cannot be marked revoked while chain spending authority remains active') END;
END;

CREATE TRIGGER auth_transaction_automation_grant_revocation_pending_guard
BEFORE UPDATE OF status ON auth_transaction_automation_grants
WHEN NEW.status = 'revocation_pending' AND OLD.status <> 'revocation_pending'
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM auth_transaction_automation_authorizations a
    WHERE a.grant_id = NEW.grant_id AND a.account_id = NEW.account_id
      AND a.status = 'active'
      AND a.expires_at > CAST(strftime('%s', 'now') AS INTEGER)
  ) THEN RAISE(ABORT, 'revocation-pending requires an existing active chain authorization') END;
END;

CREATE TRIGGER auth_transaction_automation_grant_expiry_guard
BEFORE UPDATE OF status ON auth_transaction_automation_grants
WHEN NEW.status = 'expired' AND OLD.status <> 'expired'
  AND NEW.expires_at > CAST(strftime('%s', 'now') AS INTEGER)
BEGIN
  SELECT RAISE(ABORT, 'a grant may be marked expired only after its expiry time');
END;

CREATE TABLE auth_transaction_automation_events (
  event_id TEXT PRIMARY KEY CHECK (length(event_id) = 32 AND event_id NOT GLOB '*[^a-f0-9]*'),
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE RESTRICT,
  grant_id TEXT NOT NULL REFERENCES auth_transaction_automation_grants(grant_id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (length(event_type) BETWEEN 3 AND 96),
  actor_wallet_account_id TEXT,
  metadata_json TEXT NOT NULL CHECK (json_valid(metadata_json)),
  created_at INTEGER NOT NULL
);
CREATE INDEX auth_transaction_automation_events_grant_idx
  ON auth_transaction_automation_events(account_id, grant_id, created_at, event_id);

CREATE TRIGGER auth_transaction_automation_event_account_guard
BEFORE INSERT ON auth_transaction_automation_events
WHEN NOT EXISTS (
  SELECT 1 FROM auth_transaction_automation_grants g
  WHERE g.grant_id = NEW.grant_id AND g.account_id = NEW.account_id
)
BEGIN
  SELECT RAISE(ABORT, 'automation audit event account must own the referenced grant');
END;

CREATE TRIGGER auth_transaction_automation_events_no_update
BEFORE UPDATE ON auth_transaction_automation_events
BEGIN
  SELECT RAISE(ABORT, 'transaction automation audit history is append-only');
END;
CREATE TRIGGER auth_transaction_automation_events_no_delete
BEFORE DELETE ON auth_transaction_automation_events
BEGIN
  SELECT RAISE(ABORT, 'transaction automation audit history is append-only');
END;

CREATE TABLE auth_transaction_automation_reservations (
  reservation_id TEXT PRIMARY KEY CHECK (length(reservation_id) = 32 AND reservation_id NOT GLOB '*[^a-f0-9]*'),
  grant_id TEXT NOT NULL REFERENCES auth_transaction_automation_grants(grant_id) ON DELETE RESTRICT,
  account_id TEXT NOT NULL REFERENCES auth_accounts(account_id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 96),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  scope_hash TEXT NOT NULL CHECK (length(scope_hash) = 64 AND scope_hash NOT GLOB '*[^a-f0-9]*'),
  amount_base_units TEXT NOT NULL CHECK (
    length(amount_base_units) BETWEEN 1 AND 78
    AND substr(amount_base_units, 1, 1) BETWEEN '1' AND '9'
    AND amount_base_units NOT GLOB '*[^0-9]*'
  ),
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('reserved', 'submitted', 'settled', 'released', 'failed')),
  grant_usage_version INTEGER NOT NULL CHECK (grant_usage_version > 0),
  transaction_hash TEXT CHECK (
    transaction_hash IS NULL
    OR (length(transaction_hash) = 66 AND substr(transaction_hash, 1, 2) = '0x'
      AND substr(transaction_hash, 3) NOT GLOB '*[^a-fA-F0-9]*')
  ),
  completed_at INTEGER CHECK (completed_at IS NULL OR completed_at > created_at),
  CHECK (
    (status IN ('reserved', 'submitted') AND completed_at IS NULL)
    OR (status IN ('settled', 'released', 'failed') AND completed_at IS NOT NULL)
  ),
  CHECK (status NOT IN ('submitted', 'settled') OR transaction_hash IS NOT NULL),
  CHECK (status <> 'released' OR transaction_hash IS NULL),
  UNIQUE (account_id, idempotency_key),
  UNIQUE (grant_id, grant_usage_version)
);
CREATE INDEX auth_transaction_automation_reservations_grant_usage_idx
  ON auth_transaction_automation_reservations(grant_id, created_at, status);

CREATE TRIGGER auth_transaction_automation_reservation_insert_guard
BEFORE INSERT ON auth_transaction_automation_reservations
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM auth_transaction_automation_grants g
    WHERE g.grant_id = NEW.grant_id
      AND g.account_id = NEW.account_id
      AND g.status = 'active'
      AND g.usage_version = NEW.grant_usage_version
      AND g.scope_hash = NEW.scope_hash
      AND g.expires_at > CAST(strftime('%s', 'now') AS INTEGER)
      AND g.review_at > CAST(strftime('%s', 'now') AS INTEGER)
  ) THEN RAISE(ABORT, 'execution reservation requires an active, unexpired, reviewed grant usage version') END;
END;

CREATE TRIGGER auth_transaction_automation_reservation_identity_immutable
BEFORE UPDATE OF
  reservation_id, grant_id, account_id, idempotency_key, request_hash,
  scope_hash, amount_base_units, created_at, grant_usage_version
ON auth_transaction_automation_reservations
BEGIN
  SELECT RAISE(ABORT, 'execution reservation identity and amount are immutable');
END;

CREATE TRIGGER auth_transaction_automation_reservation_hash_once
BEFORE UPDATE OF transaction_hash ON auth_transaction_automation_reservations
WHEN OLD.transaction_hash IS NOT NULL OR NEW.transaction_hash IS NULL
  OR NEW.status <> 'submitted'
BEGIN
  SELECT RAISE(ABORT, 'a reservation transaction hash can be recorded exactly once when submitted');
END;

CREATE TRIGGER auth_transaction_automation_reservation_status_transition
BEFORE UPDATE OF status ON auth_transaction_automation_reservations
WHEN OLD.status <> NEW.status
  AND NOT (
    (OLD.status = 'reserved' AND NEW.status IN ('submitted', 'released', 'failed'))
    OR (OLD.status = 'submitted' AND NEW.status IN ('settled', 'failed'))
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid execution reservation status transition');
END;

CREATE TRIGGER auth_transaction_automation_reservation_submission_guard
BEFORE UPDATE OF status ON auth_transaction_automation_reservations
WHEN NEW.status = 'submitted' AND OLD.status = 'reserved'
BEGIN
  SELECT CASE WHEN NEW.transaction_hash IS NULL OR length(NEW.transaction_hash) <> 66
      OR substr(NEW.transaction_hash, 1, 2) <> '0x'
      OR substr(NEW.transaction_hash, 3) GLOB '*[^a-fA-F0-9]*'
    THEN RAISE(ABORT, 'submitted reservations require a valid EVM transaction hash') END;
END;

CREATE TRIGGER auth_transaction_automation_reservation_terminal_immutable
BEFORE UPDATE ON auth_transaction_automation_reservations
WHEN OLD.status IN ('settled', 'released', 'failed')
BEGIN
  SELECT RAISE(ABORT, 'finalized execution reservations are immutable');
END;

CREATE TRIGGER auth_transaction_automation_reservation_completion_once
BEFORE UPDATE OF completed_at ON auth_transaction_automation_reservations
WHEN OLD.completed_at IS NOT NULL OR NEW.completed_at IS NULL
  OR NEW.status NOT IN ('settled', 'released', 'failed')
BEGIN
  SELECT RAISE(ABORT, 'reservation completion timestamp can be recorded once during finalization');
END;

CREATE TRIGGER auth_transaction_automation_reservation_finalization_guard
BEFORE UPDATE OF status ON auth_transaction_automation_reservations
WHEN NEW.status IN ('settled', 'released', 'failed')
BEGIN
  SELECT CASE WHEN NEW.completed_at IS NULL
    THEN RAISE(ABORT, 'final reservation states require independently recorded completion time') END;
  SELECT CASE WHEN NEW.status = 'released' AND OLD.status <> 'reserved'
    THEN RAISE(ABORT, 'a broadcast or submitted swap cannot release its reserved budget') END;
  SELECT CASE WHEN NEW.status IN ('settled', 'failed') AND OLD.status = 'submitted'
      AND (OLD.transaction_hash IS NULL OR length(OLD.transaction_hash) <> 66)
    THEN RAISE(ABORT, 'a submitted execution can only be finalized with its transaction hash') END;
END;

CREATE TRIGGER auth_transaction_automation_reservations_no_delete
BEFORE DELETE ON auth_transaction_automation_reservations
BEGIN
  SELECT RAISE(ABORT, 'transaction automation execution reservations cannot be deleted');
END;
