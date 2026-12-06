import { getAddress, isAddress, recoverMessageAddress } from "viem";

const DAY_SECONDS = 86400;
const MIN_GRANT_SECONDS = 3600;
const MAX_GRANT_SECONDS = 30 * DAY_SECONDS;
const MAX_REVIEW_HORIZON_SECONDS = 7 * DAY_SECONDS;
const MAX_SLIPPAGE_BPS = 300;
const MAX_TRADES_PER_DAY = 100;
const UINT256_MAX = (1n << 256n) - 1n;
const ACTIVE_TRANSACTION_AUTOMATION_ADAPTERS = Object.freeze([]);

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function exactKeys(value, required, optional = []) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort();
  const expected = [...required, ...optional].sort();
  return keys.length === expected.length &&
    keys.every((key, index) => key === expected[index]);
}

function randomHex(bytes = 16) {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(value, (item) => item.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (item) => item.toString(16).padStart(2, "0")).join("");
}

function evmAddress(value, field) {
  if (typeof value !== "string" || !isAddress(value)) {
    throw fail(400, field + " must be a valid EVM address.");
  }
  const address = getAddress(value);
  if (address === "0x0000000000000000000000000000000000000000") {
    throw fail(400, field + " cannot be the zero address.");
  }
  return address;
}

function evmChainReference(value, field) {
  if (typeof value !== "string" || !/^[1-9][0-9]{0,15}$/.test(value)) {
    throw fail(400, field + " must identify a supported EVM chain by its decimal chain ID.");
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw fail(400, field + " is outside the supported EVM chain-ID range.");
  }
  return String(number);
}

function normalizeEvmAccountId(value, field) {
  if (typeof value !== "string") throw fail(400, field + " must be a CAIP-10 EVM account ID.");
  const match = /^eip155:([1-9][0-9]{0,15}):(0x[0-9a-fA-F]{40})$/.exec(value);
  if (!match) throw fail(400, field + " must use the exact eip155:chainId:address format.");
  const chainReference = evmChainReference(match[1], field + " chain ID");
  const address = evmAddress(match[2], field + " address");
  return {
    value: "eip155:" + chainReference + ":" + address,
    namespace: "eip155",
    chainReference,
    address,
  };
}

function normalizeErc20AssetId(value, field) {
  if (typeof value !== "string") throw fail(400, field + " must be a CAIP-19 ERC-20 asset ID.");
  const match = /^eip155:([1-9][0-9]{0,15})\/erc20:(0x[0-9a-fA-F]{40})$/.exec(value);
  if (!match) throw fail(400, field + " must identify an ERC-20 contract using CAIP-19. Tickers and symbols are not asset identifiers.");
  const chainReference = evmChainReference(match[1], field + " chain ID");
  const address = evmAddress(match[2], field + " token contract").toLowerCase();
  return {
    value: "eip155:" + chainReference + "/erc20:" + address,
    namespace: "eip155",
    chainReference,
    address,
  };
}

export function requiresAdditionalSourceWalletProof(sourceWalletAccountId, ownerWalletAccountId) {
  const source = normalizeEvmAccountId(sourceWalletAccountId, "Source wallet");
  const owner = normalizeEvmAccountId(ownerWalletAccountId, "Owner wallet");
  return source.value.toLowerCase() !== owner.value.toLowerCase();
}

function positiveUint256(value, field) {
  if (typeof value !== "string" || !/^[1-9][0-9]{0,77}$/.test(value)) {
    throw fail(400, field + " must be a positive integer string in raw token base units. Zero, decimals, signs and unlimited values are not accepted.");
  }
  const amount = BigInt(value);
  if (amount > UINT256_MAX) throw fail(400, field + " exceeds the uint256 range.");
  return amount.toString();
}

function integerRange(value, field, minimum, maximum) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw fail(400, field + " must be an integer between " + minimum + " and " + maximum + ".");
  }
  return value;
}

function epochSeconds(value, field) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw fail(400, field + " must be a Unix timestamp in whole seconds.");
  }
  return value;
}

export async function normalizeTransactionAutomationScope(input, accountIdentifier, ownerWalletAccountId, now) {
  const required = [
    "sourceWalletAccountId",
    "sourceAssetId",
    "destinationAssetId",
    "spenderAccountId",
    "recipientAccountId",
    "maxPerSwapBaseUnits",
    "dailyCapBaseUnits",
    "lifetimeCapBaseUnits",
    "maxSlippageBps",
    "maxTradesPerDay",
    "expiresAt",
    "reviewAt",
    "operatorType",
    "operatorId",
  ];
  const isAgent = input?.operatorType === "agent";
  const optional = isAgent ? ["operatorWalletAccountId"] : [];
  if (!exactKeys(input, required, optional)) {
    throw fail(400, "The swap-permission scope is incomplete or contains unsupported fields. Only the explicitly listed scope fields are accepted.");
  }

  const sourceWallet = normalizeEvmAccountId(input.sourceWalletAccountId, "Source wallet");
  const spender = normalizeEvmAccountId(input.spenderAccountId, "Approved spender");
  const recipient = normalizeEvmAccountId(input.recipientAccountId, "Recipient wallet");
  const sourceAsset = normalizeErc20AssetId(input.sourceAssetId, "Source asset");
  const destinationAsset = normalizeErc20AssetId(input.destinationAssetId, "Destination asset");

  if (
    sourceWallet.chainReference !== sourceAsset.chainReference ||
    sourceWallet.chainReference !== destinationAsset.chainReference ||
    sourceWallet.chainReference !== spender.chainReference ||
    sourceWallet.chainReference !== recipient.chainReference
  ) {
    throw fail(400, "Automated swaps must stay on one explicitly identified EVM chain. Cross-chain swaps and bridges require a separate permission.");
  }
  if (sourceAsset.value === destinationAsset.value) {
    throw fail(400, "The source and destination assets must be different canonical token contracts.");
  }

  const maxPerSwap = positiveUint256(input.maxPerSwapBaseUnits, "Maximum per swap");
  const dailyCap = positiveUint256(input.dailyCapBaseUnits, "Rolling 24-hour cap");
  const lifetimeCap = positiveUint256(input.lifetimeCapBaseUnits, "Lifetime cap");
  if (BigInt(maxPerSwap) > BigInt(dailyCap) || BigInt(dailyCap) > BigInt(lifetimeCap)) {
    throw fail(400, "The limits must satisfy maximum per swap ≤ rolling 24-hour cap ≤ lifetime cap.");
  }

  const maxSlippageBps = integerRange(input.maxSlippageBps, "Maximum slippage", 0, MAX_SLIPPAGE_BPS);
  const maxTradesPerDay = integerRange(input.maxTradesPerDay, "Maximum trades per rolling 24 hours", 1, MAX_TRADES_PER_DAY);
  const expiresAt = epochSeconds(input.expiresAt, "Expiry");
  const reviewAt = epochSeconds(input.reviewAt, "Review date");
  if (expiresAt < now + MIN_GRANT_SECONDS || expiresAt > now + MAX_GRANT_SECONDS) {
    throw fail(400, "A grant must expire within 1 hour to 30 days. Indefinite grants are not supported.");
  }
  if (reviewAt <= now || reviewAt >= expiresAt || reviewAt > now + MAX_REVIEW_HORIZON_SECONDS) {
    throw fail(400, "The review date must be in the future, before expiry and no more than 7 days away.");
  }

  let operatorId;
  let operatorWalletAccountId;
  let operatorIdentityHash;
  if (input.operatorType === "account-owner") {
    if (input.operatorId !== accountIdentifier) {
      throw fail(400, "Owner-controlled automation must identify the current AstroCrown account as its operator.");
    }
    operatorId = accountIdentifier;
    operatorWalletAccountId = ownerWalletAccountId;
    operatorIdentityHash = await sha256Hex(ownerWalletAccountId);
  } else if (input.operatorType === "agent") {
    if (typeof input.operatorId !== "string" ||
        !/^[A-Za-z0-9][A-Za-z0-9._:@/-]{2,127}$/.test(input.operatorId)) {
      throw fail(400, "The delegated agent must have a stable, non-secret identifier.");
    }
    const operatorWallet = normalizeEvmAccountId(input.operatorWalletAccountId, "Agent identity wallet");
    if (operatorWallet.chainReference !== sourceWallet.chainReference) {
      throw fail(400, "The agent identity wallet must be on the same EVM chain as this first-stage permission.");
    }
    const ownerWallet = normalizeEvmAccountId(ownerWalletAccountId, "Owner wallet");
    if (
      operatorWallet.address.toLowerCase() === sourceWallet.address.toLowerCase() ||
      operatorWallet.address.toLowerCase() === ownerWallet.address.toLowerCase()
    ) {
      throw fail(400, "The delegated agent must have a distinct identity wallet.");
    }
    operatorId = input.operatorId;
    operatorWalletAccountId = operatorWallet.value;
    operatorIdentityHash = await sha256Hex(operatorWallet.value);
  } else {
    throw fail(400, "Operator type must be account-owner or agent.");
  }

  return {
    version: 1,
    action: "swap",
    sourceWalletAccountId: sourceWallet.value,
    sourceAssetId: sourceAsset.value,
    destinationAssetId: destinationAsset.value,
    spenderAccountId: spender.value,
    recipientAccountId: recipient.value,
    maxPerSwapBaseUnits: maxPerSwap,
    dailyCapBaseUnits: dailyCap,
    lifetimeCapBaseUnits: lifetimeCap,
    maxSlippageBps,
    maxTradesPerDay,
    expiresAt,
    reviewAt,
    operatorType: input.operatorType,
    operatorId,
    operatorWalletAccountId,
    operatorIdentityHash,
    onwardDelegationAllowed: false,
  };
}

function buildProposalMessage({ origin, account, grantId, ownerWalletAccountId, scope, nonce, issuedAt, challengeExpiresAt, action }) {
  if (action === "revoke") {
    return [
      "ASTROCROWN TRANSACTION AUTOMATION REVOCATION v1",
      "Purpose: Request revocation of this exact AstroCrown swap-automation grant.",
      "Authority boundary: THIS MESSAGE IS AN OFF-CHAIN RECORD ONLY. It blocks AstroCrown execution after verification, but it does not revoke an on-chain allowance or smart-account permission.",
      "Origin: " + origin,
      "AstroCrown account: " + account.account_identifier,
      "Grant ID: " + grantId,
      "Account owner wallet: " + ownerWalletAccountId,
      "Source wallet: " + scope.sourceWalletAccountId,
      "Approved spender/router: " + scope.spenderAccountId,
      "Scope fingerprint (SHA-256): " + (scope.scope_hash || "recorded grant scope"),
      "Challenge nonce: " + nonce,
      "Issued at: " + issuedAt,
      "Challenge expires at: " + challengeExpiresAt,
    ].join("\n");
  }
  return [
    "ASTROCROWN TRANSACTION AUTOMATION PERMISSION PROPOSAL v1",
    "Purpose: Record approval of an exact proposed swap-automation scope.",
    "Authority boundary: THIS MESSAGE IS AN OFF-CHAIN RECORD ONLY. It does not create an on-chain allowance, session key, smart-account permission, token approval, transaction, transfer, payment or spending authority.",
    "Origin: " + origin,
    "AstroCrown account: " + account.account_identifier,
    "Grant ID: " + grantId,
    "Account owner wallet: " + ownerWalletAccountId,
    "Source wallet: " + scope.sourceWalletAccountId,
    "Action allowed: " + scope.action,
    "Source asset (CAIP-19): " + scope.sourceAssetId,
    "Destination asset (CAIP-19): " + scope.destinationAssetId,
    "Approved spender/router: " + scope.spenderAccountId,
    "Recipient: " + scope.recipientAccountId,
    "Maximum per swap (raw base units): " + scope.maxPerSwapBaseUnits,
    "Rolling 24-hour cap (raw base units): " + scope.dailyCapBaseUnits,
    "Lifetime cap (raw base units): " + scope.lifetimeCapBaseUnits,
    "Maximum slippage (basis points): " + scope.maxSlippageBps,
    "Maximum swaps per rolling 24 hours: " + scope.maxTradesPerDay,
    "Operator type: " + scope.operatorType,
    "Operator ID: " + scope.operatorId,
    "Operator identity: " + scope.operatorWalletAccountId,
    "Operator identity fingerprint (SHA-256): " + scope.operatorIdentityHash,
    "Onward delegation: not permitted",
    "Grant expiry: " + new Date(scope.expiresAt * 1000).toISOString(),
    "Mandatory review by: " + new Date(scope.reviewAt * 1000).toISOString(),
    "Challenge nonce: " + nonce,
    "Issued at: " + issuedAt,
    "Challenge expires at: " + challengeExpiresAt,
  ].join("\n");
}

async function primaryOwner(db, account) {
  const row = await db.prepare(
    "SELECT chain_namespace,chain_reference,address,address_format,wallet_family,proof_method " +
    "FROM auth_wallet_identity_registry WHERE account_id = ? AND wallet_role = 'primary' AND active = 1 LIMIT 1"
  ).bind(account.account_id).first();
  if (!row || row.chain_namespace !== "eip155" || row.wallet_family !== "evm-eoa") {
    throw fail(403, "Transaction-automation permission setup is not enabled for this primary-wallet family yet. No spending permission has been created.");
  }
  const chainReference = evmChainReference(String(row.chain_reference), "Primary wallet chain ID");
  const address = evmAddress(row.address, "Primary owner wallet");
  return {
    address,
    accountId: "eip155:" + chainReference + ":" + address,
  };
}

async function recoverExpectedAddress(message, signature, expectedAddress, label) {
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(signature)) {
    throw fail(401, label + " must provide a fresh 65-byte EIP-191 signature.");
  }
  let recovered;
  try {
    recovered = await recoverMessageAddress({ message, signature });
  } catch {
    throw fail(401, label + " signature could not be verified.");
  }
  if (recovered.toLowerCase() !== expectedAddress.toLowerCase()) {
    throw fail(401, label + " signature does not match the exact wallet named in the challenge.");
  }
}

function challengeId(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{32}$/.test(value)) {
    throw fail(400, "The transaction-automation challenge identifier is invalid.");
  }
  return value;
}

function scopeFromGrant(grant) {
  try {
    const scope = JSON.parse(grant.scope_json);
    if (!scope || scope.action !== "swap" || scope.version !== 1) throw new Error("invalid");
    return scope;
  } catch {
    throw fail(500, "The saved transaction-automation scope could not be read safely.");
  }
}

function eventInsert(db, accountId, grantId, eventType, actorWalletAccountId, metadata, now) {
  return db.prepare(
    "INSERT INTO auth_transaction_automation_events(event_id,account_id,grant_id,event_type,actor_wallet_account_id,metadata_json,created_at) VALUES(?,?,?,?,?,?,?)"
  ).bind(randomHex(), accountId, grantId, eventType, actorWalletAccountId, JSON.stringify(metadata), now);
}

export async function issueTransactionAutomationChallenge({
  db, account, tokenHash, payload, origin, rateLimit, now = Math.floor(Date.now() / 1000),
}) {
  if (payload?.action === "create") {
    if (!exactKeys(payload, ["action", "scope"])) {
      throw fail(400, "Provide only action=create and the exact swap-permission scope.");
    }
    const owner = await primaryOwner(db, account);
    const scope = await normalizeTransactionAutomationScope(payload.scope, account.account_identifier, owner.accountId, now);
    const scopeJson = JSON.stringify(scope);
    const scopeHash = await sha256Hex(scopeJson);
    const grantId = randomHex();
    const id = randomHex();
    const nonce = randomHex(24);
    const issuedAt = new Date(now * 1000).toISOString();
    const challengeExpires = now + 300;
    const challengeExpiresAt = new Date(challengeExpires * 1000).toISOString();
    const message = buildProposalMessage({
      origin, account, grantId, ownerWalletAccountId: owner.accountId, scope,
      nonce, issuedAt, challengeExpiresAt, action: "create",
    });
    await rateLimit("transaction-automation-options", account.account_id, 8, 300);
    await db.prepare(
      "DELETE FROM auth_transaction_automation_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
    ).bind(now, now - DAY_SECONDS).run();
    await db.prepare(
      "INSERT INTO auth_transaction_automation_challenges(challenge_id,account_id,session_token_hash,action,grant_id,owner_wallet_account_id,source_wallet_account_id,scope_json,scope_hash,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      id, account.account_id, tokenHash, "create", grantId, owner.accountId,
      scope.sourceWalletAccountId, scopeJson, scopeHash, message, now, challengeExpires,
    ).run();
    return {
      challengeId: id,
      grantId,
      action: "create",
      message,
      expiresAt: challengeExpiresAt,
      ownerSignatureRequired: true,
      sourceSignatureRequired: requiresAdditionalSourceWalletProof(scope.sourceWalletAccountId, owner.accountId),
      agentSignatureRequired: scope.operatorType === "agent",
      statusAfterApproval: "awaiting_chain_authorization",
      spendingAuthorized: false,
      executionAvailable: false,
    };
  }

  if (payload?.action === "revoke") {
    if (!exactKeys(payload, ["action", "grantId"]) || typeof payload.grantId !== "string" || !/^[a-f0-9]{32}$/.test(payload.grantId)) {
      throw fail(400, "Provide only action=revoke and a valid grant ID.");
    }
    const owner = await primaryOwner(db, account);
    const grant = await db.prepare(
      "SELECT * FROM auth_transaction_automation_grants WHERE grant_id = ? AND account_id = ? LIMIT 1"
    ).bind(payload.grantId, account.account_id).first();
    if (!grant) throw fail(404, "The transaction-automation grant was not found for this account.");
    if (!["awaiting_chain_authorization", "active", "revocation_pending"].includes(grant.status)) {
      throw fail(409, "This transaction-automation grant is already terminal and cannot be changed.");
    }
    if (String(grant.owner_wallet_account_id).toLowerCase() !== owner.accountId.toLowerCase()) {
      throw fail(409, "The current immutable owner wallet does not match the wallet that created this grant.");
    }
    const scope = scopeFromGrant(grant);
    scope.scope_hash = grant.scope_hash;
    const id = randomHex();
    const nonce = randomHex(24);
    const issuedAt = new Date(now * 1000).toISOString();
    const challengeExpires = now + 300;
    const challengeExpiresAt = new Date(challengeExpires * 1000).toISOString();
    const message = buildProposalMessage({
      origin, account, grantId: grant.grant_id, ownerWalletAccountId: owner.accountId,
      scope, nonce, issuedAt, challengeExpiresAt, action: "revoke",
    });
    await rateLimit("transaction-automation-revoke-options", account.account_id, 8, 300);
    await db.prepare(
      "DELETE FROM auth_transaction_automation_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
    ).bind(now, now - DAY_SECONDS).run();
    await db.prepare(
      "INSERT INTO auth_transaction_automation_challenges(challenge_id,account_id,session_token_hash,action,grant_id,owner_wallet_account_id,source_wallet_account_id,scope_json,scope_hash,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      id, account.account_id, tokenHash, "revoke", grant.grant_id, owner.accountId,
      scope.sourceWalletAccountId, grant.scope_json, grant.scope_hash, message, now, challengeExpires,
    ).run();
    return {
      challengeId: id,
      grantId: grant.grant_id,
      action: "revoke",
      message,
      expiresAt: challengeExpiresAt,
      ownerSignatureRequired: true,
      sourceSignatureRequired: false,
      agentSignatureRequired: false,
      executionBlockedImmediatelyAfterConfirmation: true,
    };
  }

  throw fail(400, "The transaction-automation action must be create or revoke.");
}

export async function verifyTransactionAutomationChallenge({
  db, account, tokenHash, payload, rateLimit, now = Math.floor(Date.now() / 1000),
}) {
  const id = challengeId(payload?.challengeId);
  await rateLimit("transaction-automation-verification", account.account_id, 12, 300);
  if (typeof payload.message !== "string" || typeof payload.ownerSignature !== "string") {
    throw fail(400, "The owner-wallet authorization response is incomplete.");
  }
  const challenge = await db.prepare(
    "SELECT * FROM auth_transaction_automation_challenges WHERE challenge_id = ? AND account_id = ? " +
    "AND session_token_hash = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(id, account.account_id, tokenHash, now).first();
  if (!challenge || payload.message !== challenge.message) {
    throw fail(401, "The transaction-automation challenge is missing, expired, already used or does not match the issued message.");
  }

  const owner = await primaryOwner(db, account);
  if (owner.accountId.toLowerCase() !== String(challenge.owner_wallet_account_id).toLowerCase()) {
    throw fail(409, "The immutable primary owner wallet changed or no longer matches this authorization challenge.");
  }

  const scope = scopeFromGrant({ scope_json: challenge.scope_json });
  const sourceNeedsSignature = challenge.action === "create" &&
    scope.sourceWalletAccountId.toLowerCase() !== owner.accountId.toLowerCase();
  const agentNeedsSignature = challenge.action === "create" && scope.operatorType === "agent";
  const required = ["challengeId", "message", "ownerSignature"];
  if (sourceNeedsSignature) required.push("sourceSignature");
  if (agentNeedsSignature) required.push("agentSignature");
  if (!exactKeys(payload, required)) {
    throw fail(400, "The authorization response contains missing or unsupported signature fields.");
  }

  const marker = randomHex(18);
  const consumed = await db.prepare(
    "UPDATE auth_transaction_automation_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND account_id = ? AND session_token_hash = ? AND action = ? " +
    "AND used_at IS NULL AND expires_at > ? AND message = ? " +
    "AND EXISTS(SELECT 1 FROM auth_sessions s WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ?) " +
    "AND EXISTS(SELECT 1 FROM auth_wallet_identity_registry w WHERE w.account_id = ? AND w.wallet_role = 'primary' " +
    "AND w.active = 1 AND w.chain_namespace = 'eip155' AND w.wallet_family = 'evm-eoa' AND lower(w.address) = lower(?))"
  ).bind(
    marker, id, account.account_id, tokenHash, challenge.action, now, payload.message,
    tokenHash, account.account_id, now, account.account_id, owner.address,
  ).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "The account session or owner-wallet authorization changed. Start a fresh permission action.");
  }

  await recoverExpectedAddress(payload.message, payload.ownerSignature, owner.address, "The AstroCrown account owner");
  if (sourceNeedsSignature) {
    const source = normalizeEvmAccountId(scope.sourceWalletAccountId, "Source wallet");
    await recoverExpectedAddress(payload.message, payload.sourceSignature, source.address, "The source wallet");
  }
  if (agentNeedsSignature) {
    const agent = normalizeEvmAccountId(scope.operatorWalletAccountId, "Agent identity wallet");
    await recoverExpectedAddress(payload.message, payload.agentSignature, agent.address, "The delegated agent");
  }

  if (challenge.action === "create") {
    const timestamp = new Date(now * 1000).toISOString();
    const statements = [
      db.prepare(
        "INSERT INTO auth_transaction_automation_grants(" +
        "grant_id,account_id,owner_wallet_account_id,source_wallet_account_id,source_asset_id,destination_asset_id," +
        "spender_account_id,recipient_account_id,max_per_swap_base_units,daily_cap_base_units,lifetime_cap_base_units," +
        "max_slippage_bps,max_trades_per_day,operator_type,operator_id,operator_wallet_account_id,operator_identity_hash," +
        "scope_json,scope_hash,status,version,usage_version,created_at,updated_at,expires_at,review_at" +
        ") VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,0,?,?,?,?)"
      ).bind(
        challenge.grant_id, account.account_id, challenge.owner_wallet_account_id,
        scope.sourceWalletAccountId, scope.sourceAssetId, scope.destinationAssetId,
        scope.spenderAccountId, scope.recipientAccountId, scope.maxPerSwapBaseUnits,
        scope.dailyCapBaseUnits, scope.lifetimeCapBaseUnits, scope.maxSlippageBps,
        scope.maxTradesPerDay, scope.operatorType, scope.operatorId,
        scope.operatorWalletAccountId, scope.operatorIdentityHash,
        challenge.scope_json, challenge.scope_hash, "awaiting_chain_authorization",
        now, now, scope.expiresAt, scope.reviewAt,
      ),
      eventInsert(db, account.account_id, challenge.grant_id, "grant_created_pending_chain", owner.accountId, {
        scopeHash: challenge.scope_hash,
        messageHash: await sha256Hex(payload.message),
        spendingAuthorized: false,
        chainAuthorizationVerified: false,
      }, now),
    ];
    await db.batch(statements);
    return {
      grantId: challenge.grant_id,
      status: "awaiting_chain_authorization",
      spendingAuthorized: false,
      executionAvailable: false,
      chainAuthorizationRequired: true,
      message: "The signed proposal is recorded. No token allowance, smart-account permission or spending authority has been granted.",
      grantVersion: 1,
      createdAt: timestamp,
      expiresAt: new Date(scope.expiresAt * 1000).toISOString(),
      reviewAt: new Date(scope.reviewAt * 1000).toISOString(),
    };
  }

  if (challenge.action === "revoke") {
    const grant = await db.prepare(
      "SELECT * FROM auth_transaction_automation_grants WHERE grant_id = ? AND account_id = ? LIMIT 1"
    ).bind(challenge.grant_id, account.account_id).first();
    if (!grant || grant.scope_hash !== challenge.scope_hash) {
      throw fail(409, "The grant changed after the revocation challenge was issued.");
    }
    const authorization = await db.prepare(
      "SELECT authorization_id,expires_at FROM auth_transaction_automation_authorizations " +
      "WHERE grant_id = ? AND account_id = ? AND status = 'active' AND expires_at > ? LIMIT 1"
    ).bind(grant.grant_id, account.account_id, now).first();
    const nextStatus = authorization ? "revocation_pending" : "revoked";
    const results = await db.batch([
      db.prepare(
        "UPDATE auth_transaction_automation_grants SET status = ?,updated_at = ?,revoked_at = ? " +
        "WHERE grant_id = ? AND account_id = ? AND scope_hash = ? AND status IN ('awaiting_chain_authorization','active','revocation_pending')"
      ).bind(
        nextStatus, now, authorization ? null : now,
        grant.grant_id, account.account_id, challenge.scope_hash,
      ),
      db.prepare(
        "INSERT INTO auth_transaction_automation_events(event_id,account_id,grant_id,event_type,actor_wallet_account_id,metadata_json,created_at) " +
        "SELECT ?,?,?,?,?,?,? WHERE EXISTS(" +
        "SELECT 1 FROM auth_transaction_automation_grants WHERE grant_id = ? AND account_id = ? " +
        "AND scope_hash = ? AND status = ? AND updated_at = ?)"
      ).bind(
        randomHex(), account.account_id, grant.grant_id,
        authorization ? "grant_revocation_requested_chain_pending" : "grant_revoked_no_chain_authority",
        owner.accountId,
        JSON.stringify({
          executionBlocked: true,
          onChainRevocationRequired: Boolean(authorization),
          authorizationId: authorization?.authorization_id || null,
        }),
        now, grant.grant_id, account.account_id, challenge.scope_hash, nextStatus, now,
      ),
    ]);
    if (
      Number(results?.[0]?.meta?.changes || 0) !== 1 ||
      Number(results?.[1]?.meta?.changes || 0) !== 1
    ) {
      throw fail(409, "The transaction-automation grant changed during revocation. Refresh and try again.");
    }
    return {
      grantId: grant.grant_id,
      status: nextStatus,
      executionBlocked: true,
      onChainRevocationRequired: Boolean(authorization),
      message: authorization
        ? "AstroCrown has blocked further automated execution. The wallet's separate on-chain permission still exists until it is revoked or expires."
        : "The proposal is revoked. No on-chain spending permission had been issued.",
    };
  }

  throw fail(400, "The stored transaction-automation challenge action is invalid.");
}

export async function listTransactionAutomationGrants(db, account, now = Math.floor(Date.now() / 1000)) {
  const rows = await db.prepare(
    "SELECT g.grant_id,g.owner_wallet_account_id,g.source_wallet_account_id,g.scope_json,g.scope_hash,g.status,g.version," +
    "g.created_at,g.updated_at,g.expires_at,g.review_at,g.revoked_at,g.usage_version," +
    "a.authorization_id AS chain_authorization_id,a.adapter_id AS chain_adapter_id," +
    "a.authorization_kind AS chain_authorization_kind,a.source_asset_id AS chain_source_asset_id," +
    "a.spender_account_id AS chain_spender_account_id,a.allowance_base_units AS chain_allowance_base_units," +
    "a.expires_at AS chain_expires_at,a.status AS chain_status,a.verified_at AS chain_verified_at," +
    "a.revoked_at AS chain_revoked_at,a.evidence_reference AS chain_evidence_reference " +
    "FROM auth_transaction_automation_grants g " +
    "LEFT JOIN auth_transaction_automation_authorizations a ON a.authorization_id = (" +
    "SELECT a2.authorization_id FROM auth_transaction_automation_authorizations a2 " +
    "WHERE a2.grant_id = g.grant_id AND a2.account_id = g.account_id " +
    "ORDER BY a2.created_at DESC,a2.authorization_id DESC LIMIT 1) " +
    "WHERE g.account_id = ? ORDER BY g.created_at DESC,g.grant_id DESC LIMIT 100"
  ).bind(account.account_id).all();
  const grants = [];
  for (const row of rows.results || []) {
    const authorization = row.chain_authorization_id ? {
      authorization_id: row.chain_authorization_id,
      adapter_id: row.chain_adapter_id,
      authorization_kind: row.chain_authorization_kind,
      source_asset_id: row.chain_source_asset_id,
      spender_account_id: row.chain_spender_account_id,
      allowance_base_units: row.chain_allowance_base_units,
      expires_at: row.chain_expires_at,
      status: row.chain_status,
      verified_at: row.chain_verified_at,
      revoked_at: row.chain_revoked_at,
      evidence_reference: row.chain_evidence_reference,
    } : null;
    const scope = scopeFromGrant(row);
    let effectiveStatus = row.status;
    if (row.status !== "revoked" && Number(row.expires_at) <= now) {
      effectiveStatus = "expired";
    } else if (
      row.status !== "revoked" &&
      authorization?.status === "active" &&
      Number(authorization.expires_at) <= now
    ) {
      effectiveStatus = "chain_authorization_expired";
    } else if (row.status === "active" && Number(row.review_at) <= now) {
      effectiveStatus = "review_due";
    }
    grants.push({
      grantId: row.grant_id,
      status: row.status,
      effectiveStatus,
      scope,
      scopeHash: row.scope_hash,
      grantVersion: Number(row.version),
      createdAt: new Date(Number(row.created_at) * 1000).toISOString(),
      updatedAt: new Date(Number(row.updated_at) * 1000).toISOString(),
      expiresAt: new Date(Number(row.expires_at) * 1000).toISOString(),
      reviewAt: new Date(Number(row.review_at) * 1000).toISOString(),
      revokedAt: row.revoked_at ? new Date(Number(row.revoked_at) * 1000).toISOString() : null,
      usageVersion: Number(row.usage_version || 0),
      chainAuthorization: authorization ? {
        authorizationId: authorization.authorization_id,
        adapterId: authorization.adapter_id,
        kind: authorization.authorization_kind,
        sourceAssetId: authorization.source_asset_id,
        spenderAccountId: authorization.spender_account_id,
        allowanceBaseUnits: authorization.allowance_base_units,
        expiresAt: new Date(Number(authorization.expires_at) * 1000).toISOString(),
        status: authorization.status,
        verifiedAt: authorization.verified_at ? new Date(Number(authorization.verified_at) * 1000).toISOString() : null,
        revokedAt: authorization.revoked_at ? new Date(Number(authorization.revoked_at) * 1000).toISOString() : null,
        evidenceReference: authorization.evidence_reference,
      } : null,
      spendingAuthorized: Boolean(
        authorization &&
        authorization.status === "active" &&
        Number(authorization.expires_at) > now &&
        row.status === "active" &&
        Number(row.expires_at) > now &&
        Number(row.review_at) > now
      ),
      executionAvailable: false,
    });
  }
  return {
    grants,
    executionAvailable: false,
    qualifiedAdapters: ACTIVE_TRANSACTION_AUTOMATION_ADAPTERS,
  };
}

function asBigInt(value, field) {
  try {
    if (typeof value !== "string" || !/^(0|[1-9][0-9]{0,77})$/.test(value)) throw new Error("bad");
    const amount = BigInt(value);
    if (amount > UINT256_MAX) throw new Error("large");
    return amount;
  } catch {
    throw fail(400, field + " is not a valid raw base-unit amount.");
  }
}

export function evaluateSwapAutomationExecution({ grant, authorization, request, usage, adapter, now = Math.floor(Date.now() / 1000) }) {
  if (!grant || grant.status !== "active") return { allowed: false, reason: "grant_not_active" };
  if (!authorization || authorization.status !== "active" || !authorization.verified_at) {
    return { allowed: false, reason: "verified_chain_authorization_missing" };
  }
  if (grant.scope_hash !== authorization.scope_hash) return { allowed: false, reason: "authorization_scope_mismatch" };
  let scope;
  try { scope = scopeFromGrant(grant); } catch { return { allowed: false, reason: "invalid_saved_scope" }; }
  if (Number(grant.expires_at) <= now || Number(scope.expiresAt) <= now) return { allowed: false, reason: "grant_expired" };
  if (Number(grant.review_at) <= now || Number(scope.reviewAt) <= now) return { allowed: false, reason: "mandatory_review_due" };
  if (Number(authorization.expires_at) <= now) return { allowed: false, reason: "chain_authorization_expired" };
  let authorizedAllowance;
  try {
    authorizedAllowance = asBigInt(String(authorization.allowance_base_units || ""), "Verified chain allowance");
  } catch {
    return { allowed: false, reason: "invalid_verified_chain_allowance" };
  }
  if (
    authorization.source_asset_id !== scope.sourceAssetId ||
    authorization.spender_account_id !== scope.spenderAccountId ||
    authorization.source_wallet_account_id !== scope.sourceWalletAccountId ||
    authorization.account_id !== grant.account_id ||
    authorizedAllowance > BigInt(scope.lifetimeCapBaseUnits) ||
    Number(authorization.expires_at) > Number(scope.expiresAt)
  ) return { allowed: false, reason: "chain_authorization_does_not_match_scope" };

  if (!request || request.action !== "swap" ||
      request.sourceWalletAccountId !== scope.sourceWalletAccountId ||
      request.sourceAssetId !== scope.sourceAssetId ||
      request.destinationAssetId !== scope.destinationAssetId ||
      request.spenderAccountId !== scope.spenderAccountId ||
      request.recipientAccountId !== scope.recipientAccountId ||
      typeof request.routeDigest !== "string" ||
      !/^[a-f0-9]{64}$/.test(request.routeDigest) ||
      !adapter ||
      adapter.chainReference !== normalizeEvmAccountId(scope.sourceWalletAccountId, "Source wallet").chainReference ||
      adapter.decodedAction !== "swap" ||
      adapter.decodedSourceWalletAccountId !== scope.sourceWalletAccountId ||
      adapter.decodedSourceAssetId !== scope.sourceAssetId ||
      adapter.decodedDestinationAssetId !== scope.destinationAssetId ||
      adapter.decodedAmountBaseUnits !== request.amountBaseUnits ||
      adapter.decodedRouteDigest !== request.routeDigest ||
      adapter.decodedSpenderAccountId !== scope.spenderAccountId ||
      adapter.decodedRecipientAccountId !== scope.recipientAccountId ||
      !Number.isSafeInteger(adapter.decodedSlippageBps) ||
      adapter.decodedSlippageBps !== request.slippageBps ||
      adapter.decodedSlippageBps < 0) {
    return { allowed: false, reason: "requested_swap_exceeds_or_changes_scope" };
  }

  let amount;
  let dailyUsed;
  let lifetimeUsed;
  try {
    amount = asBigInt(request.amountBaseUnits, "Swap amount");
    dailyUsed = asBigInt(String(usage?.dailyUsedBaseUnits ?? "0"), "Daily usage");
    lifetimeUsed = asBigInt(String(usage?.lifetimeUsedBaseUnits ?? "0"), "Lifetime usage");
  } catch {
    return { allowed: false, reason: "invalid_amount_or_usage" };
  }
  const maxPerSwap = BigInt(scope.maxPerSwapBaseUnits);
  const dailyCap = BigInt(scope.dailyCapBaseUnits);
  const lifetimeCap = BigInt(scope.lifetimeCapBaseUnits);
  if (amount === 0n || amount > maxPerSwap) return { allowed: false, reason: "per_swap_limit_exceeded" };
  if (amount > authorizedAllowance) return { allowed: false, reason: "verified_chain_allowance_insufficient" };
  let currentChainAllowance;
  try {
    if (adapter.chainAllowanceReadbackVerified !== true) throw new Error("unverified");
    currentChainAllowance = asBigInt(String(adapter.chainAllowanceRemainingBaseUnits || ""), "Current chain allowance");
  } catch {
    return { allowed: false, reason: "verified_chain_allowance_readback_missing" };
  }
  if (currentChainAllowance < amount || currentChainAllowance > authorizedAllowance) {
    return { allowed: false, reason: "current_chain_allowance_out_of_bounds" };
  }
  if (dailyUsed + amount > dailyCap) return { allowed: false, reason: "rolling_24_hour_cap_exceeded" };
  if (lifetimeUsed + amount > lifetimeCap) return { allowed: false, reason: "lifetime_cap_exceeded" };
  const trades = Number(usage?.tradesLast24Hours || 0);
  if (!Number.isSafeInteger(trades) || trades < 0 || trades >= scope.maxTradesPerDay) {
    return { allowed: false, reason: "trade_frequency_limit_exceeded" };
  }
  if (!Number.isSafeInteger(request.slippageBps) || request.slippageBps < 0 || request.slippageBps > scope.maxSlippageBps) {
    return { allowed: false, reason: "slippage_limit_exceeded" };
  }

  if (
    adapter.enabled !== true ||
    adapter.qualified !== true ||
    adapter.transactionDecoderVerified !== true ||
    !ACTIVE_TRANSACTION_AUTOMATION_ADAPTERS.includes(adapter.id) ||
    adapter.id !== authorization.adapter_id
  ) return { allowed: false, reason: "no_qualified_execution_adapter" };

  return { allowed: true, reason: "scope_and_limits_verified", amountBaseUnits: amount.toString() };
}

export async function reserveSwapAutomationExecution({
  db, grantId, accountId, request, adapter, now = Math.floor(Date.now() / 1000),
}) {
  const requestKeys = [
    "action", "sourceWalletAccountId", "sourceAssetId", "destinationAssetId",
    "spenderAccountId", "recipientAccountId", "amountBaseUnits",
    "slippageBps", "routeDigest", "idempotencyKey",
  ];
  if (!exactKeys(request, requestKeys)) {
    throw fail(400, "The automated swap request contains missing or unsupported fields.");
  }
  if (typeof request?.idempotencyKey !== "string" ||
      !/^[A-Za-z0-9_-]{16,96}$/.test(request.idempotencyKey) ||
      typeof request.routeDigest !== "string" ||
      !/^[a-f0-9]{64}$/.test(request.routeDigest)) {
    throw fail(400, "A stable, unique execution idempotency key is required.");
  }
  const grant = await db.prepare(
    "SELECT * FROM auth_transaction_automation_grants WHERE grant_id = ? AND account_id = ? LIMIT 1"
  ).bind(grantId, accountId).first();
  if (!grant) throw fail(404, "The automation grant does not exist.");
  const requestHash = await sha256Hex(JSON.stringify({
    action: request.action,
    sourceWalletAccountId: request.sourceWalletAccountId,
    sourceAssetId: request.sourceAssetId,
    destinationAssetId: request.destinationAssetId,
    spenderAccountId: request.spenderAccountId,
    recipientAccountId: request.recipientAccountId,
    amountBaseUnits: request.amountBaseUnits,
    slippageBps: request.slippageBps,
    routeDigest: request.routeDigest,
  }));
  const existing = await db.prepare(
    "SELECT reservation_id,grant_id,request_hash,status,created_at FROM auth_transaction_automation_reservations " +
    "WHERE account_id = ? AND idempotency_key = ? LIMIT 1"
  ).bind(accountId, request.idempotencyKey).first();
  if (existing) {
    if (existing.grant_id !== grantId || existing.request_hash !== requestHash) {
      throw fail(409, "The idempotency key was already used for a different swap request.");
    }
    if (existing.status === "reserved") {
      if (grant.status !== "active" || Number(grant.expires_at) <= now || Number(grant.review_at) <= now) {
        throw fail(403, "The existing unsubmitted reservation cannot be resumed because its grant is inactive, expired or due for review.");
      }
      throw fail(409, "A matching unsubmitted reservation already exists. Reconcile that reservation before any broadcast; AstroCrown will not automatically resubmit it.");
    }
    return { reservationId: existing.reservation_id, status: existing.status, replayed: true };
  }
  const authorization = await db.prepare(
    "SELECT * FROM auth_transaction_automation_authorizations WHERE grant_id = ? AND account_id = ? AND status = 'active' LIMIT 1"
  ).bind(grantId, accountId).first();
  const rows = await db.prepare(
    "SELECT amount_base_units,created_at,status FROM auth_transaction_automation_reservations " +
    "WHERE grant_id = ? AND status IN ('reserved','submitted','settled')"
  ).bind(grantId).all();
  let dailyUsed = 0n;
  let lifetimeUsed = 0n;
  let tradesLast24Hours = 0;
  for (const row of rows.results || []) {
    const amount = asBigInt(row.amount_base_units, "Saved reservation amount");
    lifetimeUsed += amount;
    if (["reserved", "submitted"].includes(row.status) || Number(row.created_at) >= now - DAY_SECONDS) {
      // Pending reservations remain charged against rolling caps until independently reconciled.
      // A delayed mempool transaction must not escape the daily limit merely by aging.
      dailyUsed += amount;
      tradesLast24Hours += 1;
    }
  }
  const evaluation = evaluateSwapAutomationExecution({
    grant,
    authorization,
    request,
    usage: {
      dailyUsedBaseUnits: dailyUsed.toString(),
      lifetimeUsedBaseUnits: lifetimeUsed.toString(),
      tradesLast24Hours,
    },
    adapter,
    now,
  });
  if (!evaluation.allowed) throw fail(403, "Automated swap denied: " + evaluation.reason + ".");
  const expectedVersion = Number(grant.usage_version || 0);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw fail(409, "The automation usage lock is invalid. No swap was authorized.");
  }
  const reservationId = randomHex();
  const newVersion = expectedVersion + 1;
  const statements = [
    db.prepare(
      "UPDATE auth_transaction_automation_grants SET usage_version = usage_version + 1,updated_at = ? " +
      "WHERE grant_id = ? AND account_id = ? AND status = 'active' AND usage_version = ? AND scope_hash = ?"
    ).bind(now, grantId, accountId, expectedVersion, grant.scope_hash),
    db.prepare(
      "INSERT INTO auth_transaction_automation_reservations(" +
      "reservation_id,grant_id,account_id,idempotency_key,request_hash,scope_hash,amount_base_units,created_at,status,grant_usage_version" +
      ") SELECT ?,?,?,?,?,?,?,?,'reserved',? WHERE EXISTS(" +
      "SELECT 1 FROM auth_transaction_automation_grants WHERE grant_id = ? AND account_id = ? " +
      "AND status = 'active' AND usage_version = ? AND scope_hash = ?)"
    ).bind(
      reservationId, grantId, accountId, request.idempotencyKey, requestHash, grant.scope_hash,
      evaluation.amountBaseUnits, now, newVersion, grantId, accountId, newVersion, grant.scope_hash,
    ),
    db.prepare(
      "INSERT INTO auth_transaction_automation_events(event_id,account_id,grant_id,event_type,actor_wallet_account_id,metadata_json,created_at) " +
      "SELECT ?,?,?,?,NULL,?,? WHERE EXISTS(SELECT 1 FROM auth_transaction_automation_reservations WHERE reservation_id = ?)"
    ).bind(
      randomHex(), accountId, grantId, "execution_reserved",
      JSON.stringify({ reservationId, requestHash, amountBaseUnits: evaluation.amountBaseUnits }),
      now, reservationId,
    ),
  ];
  const results = await db.batch(statements);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1 ||
      Number(results?.[1]?.meta?.changes || 0) !== 1) {
    throw fail(409, "Another execution changed the grant or usage limit. Refresh the permission state before retrying.");
  }
  return { reservationId, status: "reserved", replayed: false, amountBaseUnits: evaluation.amountBaseUnits };
}
