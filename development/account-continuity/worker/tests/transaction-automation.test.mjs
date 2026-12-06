import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  normalizeTransactionAutomationScope,
  requiresAdditionalSourceWalletProof,
  listTransactionAutomationGrants,
  evaluateSwapAutomationExecution,
} from "../src/transaction-automation.js";

const NOW = 1_800_000_000;
const ACCOUNT = "AC-1234567890";
const OWNER = "eip155:1:0x1111111111111111111111111111111111111111";
const SOURCE = "eip155:1:0x2222222222222222222222222222222222222222";
const SPENDER = "eip155:1:0x3333333333333333333333333333333333333333";
const RECIPIENT = "eip155:1:0x6666666666666666666666666666666666666666";
const SOURCE_ASSET = "eip155:1/erc20:0x4444444444444444444444444444444444444444";
const DESTINATION_ASSET = "eip155:1/erc20:0x5555555555555555555555555555555555555555";

function validScope(overrides = {}) {
  return {
    sourceWalletAccountId: SOURCE,
    sourceAssetId: SOURCE_ASSET,
    destinationAssetId: DESTINATION_ASSET,
    spenderAccountId: SPENDER,
    recipientAccountId: RECIPIENT,
    maxPerSwapBaseUnits: "1000000",
    dailyCapBaseUnits: "5000000",
    lifetimeCapBaseUnits: "10000000",
    maxSlippageBps: 100,
    maxTradesPerDay: 10,
    expiresAt: NOW + 86400,
    reviewAt: NOW + 3600,
    operatorType: "account-owner",
    operatorId: ACCOUNT,
    ...overrides,
  };
}

async function normalized(overrides = {}) {
  return normalizeTransactionAutomationScope(validScope(overrides), ACCOUNT, OWNER, NOW);
}

async function expectBadScope(overrides) {
  await assert.rejects(
    normalized(overrides),
    (error) => error && error.status === 400,
  );
}

async function executionFixture(scopeOverrides = {}) {
  const scope = await normalized(scopeOverrides);
  const scopeHash = "a".repeat(64);
  const grant = {
    grant_id: "b".repeat(32),
    account_id: "account-db-id",
    status: "active",
    scope_json: JSON.stringify(scope),
    scope_hash: scopeHash,
    expires_at: scope.expiresAt,
    review_at: scope.reviewAt,
  };
  const authorization = {
    authorization_id: "c".repeat(32),
    account_id: grant.account_id,
    status: "active",
    verified_at: NOW - 1,
    expires_at: scope.expiresAt - 1,
    scope_hash: scopeHash,
    source_wallet_account_id: scope.sourceWalletAccountId,
    source_asset_id: scope.sourceAssetId,
    spender_account_id: scope.spenderAccountId,
    allowance_base_units: scope.lifetimeCapBaseUnits,
    adapter_id: "eip155-test-adapter",
  };
  const request = {
    action: "swap",
    sourceWalletAccountId: scope.sourceWalletAccountId,
    sourceAssetId: scope.sourceAssetId,
    destinationAssetId: scope.destinationAssetId,
    spenderAccountId: scope.spenderAccountId,
    recipientAccountId: scope.recipientAccountId,
    amountBaseUnits: "100000",
    slippageBps: 50,
    routeDigest: "e".repeat(64),
  };
  const adapter = {
    id: "eip155-test-adapter",
    enabled: true,
    qualified: true,
    transactionDecoderVerified: true,
    chainReference: "1",
    decodedAction: "swap",
    decodedSourceWalletAccountId: scope.sourceWalletAccountId,
    decodedSourceAssetId: scope.sourceAssetId,
    decodedDestinationAssetId: scope.destinationAssetId,
    decodedAmountBaseUnits: request.amountBaseUnits,
    decodedRouteDigest: request.routeDigest,
    decodedSpenderAccountId: scope.spenderAccountId,
    decodedRecipientAccountId: scope.recipientAccountId,
    decodedSlippageBps: request.slippageBps,
    chainAllowanceReadbackVerified: true,
    chainAllowanceRemainingBaseUnits: scope.lifetimeCapBaseUnits,
  };
  const usage = {
    dailyUsedBaseUnits: "0",
    lifetimeUsedBaseUnits: "0",
    tradesLast24Hours: 0,
  };
  return { scope, grant, authorization, request, adapter, usage };
}

test("owner-controlled permission scope is strict, canonical and explicitly bounded", async () => {
  const scope = await normalized();
  assert.equal(scope.action, "swap");
  assert.equal(scope.version, 1);
  assert.equal(scope.sourceAssetId, SOURCE_ASSET);
  assert.equal(scope.destinationAssetId, DESTINATION_ASSET);
  assert.equal(scope.operatorType, "account-owner");
  assert.equal(scope.operatorId, ACCOUNT);
  assert.equal(scope.operatorWalletAccountId, OWNER);
  assert.equal(scope.onwardDelegationAllowed, false);
  assert.match(scope.operatorIdentityHash, /^[a-f0-9]{64}$/);
});

test("source-wallet proof distinguishes CAIP chain identities even when EVM addresses match", () => {
  assert.equal(requiresAdditionalSourceWalletProof(OWNER, OWNER), false);
  assert.equal(
    requiresAdditionalSourceWalletProof(
      "eip155:8453:0x1111111111111111111111111111111111111111",
      OWNER,
    ),
    true,
  );
  assert.equal(
    requiresAdditionalSourceWalletProof(
      "eip155:1:0x1111111111111111111111111111111111111111",
      OWNER,
    ),
    false,
  );
});

test("agent-controlled permission requires a distinct, stable, chain-bound agent identity", async () => {
  const scope = await normalized({
    operatorType: "agent",
    operatorId: "nova-agent:strategy-01",
    operatorWalletAccountId: "eip155:1:0x7777777777777777777777777777777777777777",
  });
  assert.equal(scope.operatorType, "agent");
  assert.equal(scope.operatorId, "nova-agent:strategy-01");
  assert.notEqual(scope.operatorWalletAccountId, scope.sourceWalletAccountId);
  assert.notEqual(scope.operatorWalletAccountId, OWNER);
  assert.equal(scope.onwardDelegationAllowed, false);
});

test("asset identity requires exact CAIP-19 ERC-20 contract IDs, never tickers or symbols", async () => {
  await expectBadScope({ sourceAssetId: "USDC" });
  await expectBadScope({ sourceAssetId: "eip155:1/erc721:0x4444444444444444444444444444444444444444" });
  await expectBadScope({ sourceAssetId: "eip155:1/erc20:0x444444444444444444444444444444444444444" });
});

test("cross-chain swaps, bridges and mixed-chain spenders or recipients are rejected", async () => {
  await expectBadScope({
    destinationAssetId: "eip155:8453/erc20:0x5555555555555555555555555555555555555555",
  });
  await expectBadScope({
    spenderAccountId: "eip155:8453:0x3333333333333333333333333333333333333333",
  });
  await expectBadScope({
    recipientAccountId: "eip155:8453:0x6666666666666666666666666666666666666666",
  });
});

test("scope rejects broad, zero, fractional, malformed or inconsistent spending caps", async () => {
  await expectBadScope({ maxPerSwapBaseUnits: "0" });
  await expectBadScope({ maxPerSwapBaseUnits: "1.5" });
  await expectBadScope({ maxPerSwapBaseUnits: "unlimited" });
  await expectBadScope({ maxPerSwapBaseUnits: "6000000" });
  await expectBadScope({ dailyCapBaseUnits: "9000000", lifetimeCapBaseUnits: "8000000" });
  await expectBadScope({ lifetimeCapBaseUnits: "1" });
  await expectBadScope({ lifetimeCapBaseUnits: "115792089237316195423570985008687907853269984665640564039457584007913129639936" });
});

test("scope rejects excessive slippage, trade frequency and grant duration", async () => {
  await expectBadScope({ maxSlippageBps: 301 });
  await expectBadScope({ maxTradesPerDay: 0 });
  await expectBadScope({ maxTradesPerDay: 101 });
  await expectBadScope({ expiresAt: NOW + 31 * 86400 });
  await expectBadScope({ expiresAt: NOW + 120 });
  await expectBadScope({ reviewAt: NOW + 8 * 86400 });
  await expectBadScope({ reviewAt: NOW + 86400 });
  await expectBadScope({ reviewAt: NOW - 1 });
});

test("scope rejects unbound owner, invalid operator and unknown permission fields", async () => {
  await expectBadScope({ operatorId: "different-account" });
  await expectBadScope({ operatorType: "unknown" });
  await expectBadScope({ unapprovedTransfer: true });
});

test("agent identity is mandatory, unique from owner/source and same-chain", async () => {
  await expectBadScope({ operatorType: "agent", operatorId: "agent-1" });
  await expectBadScope({
    operatorType: "agent",
    operatorId: "agent-1",
    operatorWalletAccountId: SOURCE,
  });
  await expectBadScope({
    operatorType: "agent",
    operatorId: "agent-1",
    operatorWalletAccountId: OWNER,
  });
  await expectBadScope({
    operatorType: "agent",
    operatorId: "agent-1",
    operatorWalletAccountId: "eip155:8453:0x7777777777777777777777777777777777777777",
  });
});

test("execution is denied until the grant and a separately verified chain authorization are active", async () => {
  const fixture = await executionFixture();
  assert.deepEqual(
    evaluateSwapAutomationExecution({
      ...fixture,
      grant: { ...fixture.grant, status: "awaiting_chain_authorization" },
      now: NOW,
    }),
    { allowed: false, reason: "grant_not_active" },
  );
  assert.deepEqual(
    evaluateSwapAutomationExecution({
      ...fixture,
      authorization: null,
      now: NOW,
    }),
    { allowed: false, reason: "verified_chain_authorization_missing" },
  );
});

test("execution fails closed on expiry, review deadline, revoked authority and altered scope", async () => {
  const fixture = await executionFixture();
  assert.equal(evaluateSwapAutomationExecution({
    ...fixture,
    grant: { ...fixture.grant, expires_at: NOW },
    now: NOW,
  }).reason, "grant_expired");
  assert.equal(evaluateSwapAutomationExecution({
    ...fixture,
    grant: { ...fixture.grant, review_at: NOW },
    now: NOW,
  }).reason, "mandatory_review_due");
  assert.equal(evaluateSwapAutomationExecution({
    ...fixture,
    authorization: { ...fixture.authorization, status: "revoked" },
    now: NOW,
  }).reason, "verified_chain_authorization_missing");
  assert.equal(evaluateSwapAutomationExecution({
    ...fixture,
    authorization: { ...fixture.authorization, scope_hash: "d".repeat(64) },
    now: NOW,
  }).reason, "authorization_scope_mismatch");
  assert.equal(evaluateSwapAutomationExecution({
    ...fixture,
    authorization: { ...fixture.authorization, expires_at: NOW },
    now: NOW,
  }).reason, "chain_authorization_expired");
});

test("execution rejects any scope mutation in the decoded swap request", async () => {
  const fixture = await executionFixture();
  fixture.request.recipientAccountId = "eip155:1:0x8888888888888888888888888888888888888888";
  assert.equal(evaluateSwapAutomationExecution({ ...fixture, now: NOW }).reason, "requested_swap_exceeds_or_changes_scope");
  const second = await executionFixture();
  second.adapter.decodedSpenderAccountId = "eip155:1:0x9999999999999999999999999999999999999999";
  assert.equal(evaluateSwapAutomationExecution({ ...second, now: NOW }).reason, "requested_swap_exceeds_or_changes_scope");

  const route = await executionFixture();
  route.adapter.decodedRouteDigest = "f".repeat(64);
  assert.equal(evaluateSwapAutomationExecution({ ...route, now: NOW }).reason, "requested_swap_exceeds_or_changes_scope");

  const slippage = await executionFixture();
  slippage.request.slippageBps = 40;
  assert.equal(evaluateSwapAutomationExecution({ ...slippage, now: NOW }).reason, "requested_swap_exceeds_or_changes_scope");
});

test("execution enforces per-swap, rolling daily, lifetime, trade-count and slippage caps before adapter activation", async () => {
  const perSwap = await executionFixture();
  perSwap.request.amountBaseUnits = "1000001";
  perSwap.adapter.decodedAmountBaseUnits = perSwap.request.amountBaseUnits;
  assert.equal(evaluateSwapAutomationExecution({ ...perSwap, now: NOW }).reason, "per_swap_limit_exceeded");

  const dailyAtLimit = await executionFixture();
  dailyAtLimit.usage.dailyUsedBaseUnits = "4900000";
  assert.equal(
    evaluateSwapAutomationExecution({ ...dailyAtLimit, now: NOW }).reason,
    "no_qualified_execution_adapter",
    "a swap that reaches exactly the daily cap should pass the cap check and remain blocked only by the disabled adapter",
  );

  const daily = await executionFixture();
  daily.usage.dailyUsedBaseUnits = "4900001";
  assert.equal(evaluateSwapAutomationExecution({ ...daily, now: NOW }).reason, "rolling_24_hour_cap_exceeded");

  const lifetime = await executionFixture();
  lifetime.usage.lifetimeUsedBaseUnits = "9950000";
  assert.equal(evaluateSwapAutomationExecution({ ...lifetime, now: NOW }).reason, "lifetime_cap_exceeded");

  const frequency = await executionFixture();
  frequency.usage.tradesLast24Hours = frequency.scope.maxTradesPerDay;
  assert.equal(evaluateSwapAutomationExecution({ ...frequency, now: NOW }).reason, "trade_frequency_limit_exceeded");

  const slippage = await executionFixture();
  slippage.request.slippageBps = 101;
  slippage.adapter.decodedSlippageBps = 101;
  assert.equal(evaluateSwapAutomationExecution({ ...slippage, now: NOW }).reason, "slippage_limit_exceeded");
});

test("execution requires a fresh verified remaining-allowance readback", async () => {
  const missing = await executionFixture();
  missing.adapter.chainAllowanceReadbackVerified = false;
  assert.equal(evaluateSwapAutomationExecution({ ...missing, now: NOW }).reason, "verified_chain_allowance_readback_missing");

  const insufficient = await executionFixture();
  insufficient.adapter.chainAllowanceRemainingBaseUnits = "50000";
  assert.equal(evaluateSwapAutomationExecution({ ...insufficient, now: NOW }).reason, "current_chain_allowance_out_of_bounds");
});

test("no fabricated or unqualified adapter can activate automated execution", async () => {
  const fixture = await executionFixture();
  const result = evaluateSwapAutomationExecution({ ...fixture, now: NOW });
  assert.deepEqual(result, { allowed: false, reason: "no_qualified_execution_adapter" });
  fixture.adapter.qualified = false;
  assert.deepEqual(
    evaluateSwapAutomationExecution({ ...fixture, now: NOW }),
    { allowed: false, reason: "no_qualified_execution_adapter" },
  );
});

test("the worker keeps automation permissions separate from login and linked-wallet permissions", async () => {
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  const module = await readFile(new URL("../src/transaction-automation.js", import.meta.url), "utf8");
  assert.match(worker, /\/api\/account\/transaction-automation\/options/);
  assert.match(worker, /\/api\/account\/transaction-automation\/verify/);
  assert.match(worker, /transaction-automation\/options" && request\.method === "POST"\)\s*\{\s*const payload = await bodyJson\(request\)/);
  assert.match(worker, /transaction-automation\/verify" && request\.method === "POST"\)\s*\{\s*const payload = await bodyJson\(request\)/);
  assert.match(worker, /\/api\/account\/transaction-automation\/grants/);
  assert.match(worker, /transaction-automation-list/);
  assert.match(module, /THIS MESSAGE IS AN OFF-CHAIN RECORD ONLY/);
  assert.match(module, /transaction-automation-verification/);
  const revokeBlock = module.slice(module.indexOf('if (challenge.action === "revoke") {', module.indexOf("export async function verifyTransactionAutomationChallenge")));
  assert.match(revokeBlock, /await db\.batch\(\[/);
  assert.match(revokeBlock, /INSERT INTO auth_transaction_automation_events[\s\S]*?WHERE EXISTS\(/);
  assert.match(module, /spendingAuthorized: false/);
  assert.match(module, /executionAvailable: false/);
  assert.match(module, /const ACTIVE_TRANSACTION_AUTOMATION_ADAPTERS = Object\.freeze\(\[\]\)/);
  assert.match(module, /A matching unsubmitted reservation already exists/);
  assert.match(module, /Pending reservations remain charged against rolling caps/);
  assert.doesNotMatch(module, /privateKey|private_key|seedPhrase|mnemonic|wallet_sendCalls/);
});

test("migration stores append-only scoped grants, authorization evidence, audit events and race-safe reservations", async () => {
  const migration = await readFile(
    new URL("../migrations/0014_transaction-automation-authority.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE auth_transaction_automation_grants/);
  assert.match(migration, /CREATE TABLE auth_transaction_automation_challenges/);
  assert.match(migration, /CREATE TABLE auth_transaction_automation_authorizations/);
  assert.match(migration, /CREATE TABLE auth_transaction_automation_events/);
  assert.match(migration, /CREATE TABLE auth_transaction_automation_reservations/);
  assert.match(migration, /auth_transaction_automation_grant_scope_immutable/);
  assert.match(migration, /auth_transaction_automation_grant_activation_guard/);
  assert.match(migration, /auth_transaction_automation_grant_revocation_guard/);
  assert.match(migration, /auth_transaction_automation_events_no_update/);
  assert.match(migration, /auth_transaction_automation_events_no_delete/);
  assert.match(migration, /auth_transaction_automation_grants_no_delete/);
  assert.match(migration, /auth_transaction_automation_authorizations_grant_history_idx/);
  assert.match(migration, /auth_transaction_automation_authorizations_no_delete/);
  assert.match(migration, /auth_transaction_automation_reservation_terminal_immutable/);
  assert.match(migration, /auth_transaction_automation_event_account_guard/);
  assert.match(migration, /UNIQUE \(account_id, idempotency_key\)/);
  assert.match(migration, /UNIQUE \(grant_id, grant_usage_version\)/);
  assert.match(migration, /auth_transaction_automation_reservation_insert_guard/);
  assert.match(migration, /auth_transaction_automation_reservation_hash_once/);
  assert.doesNotMatch(migration, /private_key|seed_phrase|mnemonic|raw_signature|session_token TEXT\b/i);
});

test("grant listing uses one bounded authorization join and never claims execution is available", async () => {
  const scope = await normalized();
  let prepareCalls = 0;
  const db = {
    prepare(sql) {
      prepareCalls += 1;
      assert.match(sql, /LEFT JOIN auth_transaction_automation_authorizations/);
      assert.match(sql, /LIMIT 100/);
      return {
        bind(accountId) {
          assert.equal(accountId, "account-db-id");
          return {
            async all() {
              return {
                results: [{
                  grant_id: "b".repeat(32),
                  owner_wallet_account_id: OWNER,
                  source_wallet_account_id: SOURCE,
                  scope_json: JSON.stringify(scope),
                  scope_hash: "a".repeat(64),
                  status: "awaiting_chain_authorization",
                  version: 1,
                  created_at: NOW - 10,
                  updated_at: NOW - 10,
                  expires_at: scope.expiresAt,
                  review_at: scope.reviewAt,
                  revoked_at: null,
                  usage_version: 0,
                  chain_authorization_id: null,
                }],
              };
            },
          };
        },
      };
    },
  };
  const result = await listTransactionAutomationGrants(db, { account_id: "account-db-id" }, NOW);
  assert.equal(prepareCalls, 1);
  assert.equal(result.grants.length, 1);
  assert.equal(result.grants[0].effectiveStatus, "awaiting_chain_authorization");
  assert.equal(result.grants[0].spendingAuthorized, false);
  assert.equal(result.grants[0].executionAvailable, false);
  assert.equal(result.executionAvailable, false);
});

test("the permission module leaves all chain execution adapters disabled", async () => {
  const module = await readFile(new URL("../src/transaction-automation.js", import.meta.url), "utf8");
  assert.match(module, /const ACTIVE_TRANSACTION_AUTOMATION_ADAPTERS = Object\.freeze\(\[\]\)/);
  assert.match(module, /executionAvailable: false/);
  assert.match(module, /No token allowance, smart-account permission or spending authority has been granted/);
});
