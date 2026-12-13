import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createPrimaryWalletSignInMessage,
  normalizeEvmAddress,
  validateEvmChainId,
  verifyEvmPersonalSignature,
  primaryWalletAuthAdapter,
} from "../src/index.js";
import { privateKeyToAccount } from "viem/accounts";

const origin = "https://astrocrown-account-staging-staging.workers.dev";

test("primary-wallet challenge binds the exact origin, address, chain, nonce and expiry", () => {
  const wallet = privateKeyToAccount("0x" + "66".repeat(32));
  const message = createPrimaryWalletSignInMessage(
    { origin },
    wallet.address,
    11155111,
    "challenge-id-12345678901234567890",
    "a1b2c3d4e5f60718293a4b5c6d7e8f90",
    "2026-11-28T00:00:00.000Z",
    "2026-11-28T00:05:00.000Z",
  );

  assert.ok(message.startsWith(origin + " wants you to sign in with your Ethereum account:"));
  assert.ok(message.includes(wallet.address));
  assert.ok(message.includes("URI: " + origin));
  assert.ok(message.includes("Chain ID: 11155111"));
  assert.ok(message.includes("Nonce: a1b2c3d4e5f60718293a4b5c6d7e8f90"));
  assert.ok(message.includes("Expiration Time: 2026-11-28T00:05:00.000Z"));
  assert.ok(message.includes("Request ID: challenge-id-12345678901234567890"));
  assert.match(message, /off-chain signature authenticates your account only/i);
  assert.match(message, /does not authorize a blockchain transaction, token approval, asset transfer or spending/i);
  assert.doesNotMatch(message, /administrator|admin role|transfer funds/i);
});

test("primary-wallet EIP-191 proof accepts only the expected externally owned account", async () => {
  const wallet = privateKeyToAccount("0x" + "77".repeat(32));
  const otherWallet = privateKeyToAccount("0x" + "88".repeat(32));
  const message = createPrimaryWalletSignInMessage(
    { origin },
    wallet.address,
    1,
    "challenge-id-abcdefghijklmnopqrst",
    "00112233445566778899aabbccddeeff",
    "2026-11-28T00:00:00.000Z",
    "2026-11-28T00:05:00.000Z",
  );
  const signature = await wallet.signMessage({ message });

  assert.equal(
    await verifyEvmPersonalSignature(message, signature, wallet.address),
    wallet.address,
  );
  await assert.rejects(
    verifyEvmPersonalSignature(message, signature, otherWallet.address),
    error => error.status === 401,
  );
  await assert.rejects(
    verifyEvmPersonalSignature(message, "0x1234", wallet.address),
    error => error.status === 401,
  );
});

test("only a fully qualified namespace/proof-method pair may authenticate a primary account", () => {
  assert.equal(primaryWalletAuthAdapter("eip155", "eip191-personal-sign"), "evm-eoa");
  assert.equal(primaryWalletAuthAdapter("solana", "solana-ed25519-message"), "solana-wallet-standard");
  assert.equal(primaryWalletAuthAdapter("solana", "solana-offchain-message-v1"), "solana-wallet-standard");
  assert.equal(primaryWalletAuthAdapter("bip122", "bitcoin-bip322-simple"), "bitcoin-browser-wallet");
  assert.equal(primaryWalletAuthAdapter("tron", "tip191-message"), "tronlink-browser-wallet");
  for (const [namespace, proof] of [
    ["tron", "tip191-transaction"],
    ["tron", "unsupported-proof"],
    ["bip122", "bitcoin-message-signature"],
    ["bip122", "bitcoin-bip137"],
    ["solana", "unsupported-proof"],
    ["eip155", "unsupported-proof"],
  ]) {
    assert.throws(
      () => primaryWalletAuthAdapter(namespace, proof),
      error => error.status === 400,
    );
  }
});

test("the namespace-aware challenge schema carries public proof metadata only", async () => {
  const migration = await readFile(
    new URL("../migrations/0011_namespace-aware-wallet-auth-challenges.sql", import.meta.url),
    "utf8",
  );
  for (const field of [
    "chain_namespace", "chain_reference", "address_key", "address_format",
    "wallet_family", "proof_method", "message", "expires_at", "used_at",
  ]) assert.ok(migration.includes(field), field + " challenge field is missing");
  assert.match(migration, /auth_wallet_identity_challenges_expiry_idx/);
  assert.match(migration, /auth_wallet_identity_challenges_identity_idx/);
  assert.doesNotMatch(migration, /signature TEXT|private_key|seed_phrase|mnemonic|secret_words/i);
});


test("Solana primary-wallet challenge and verification use the same one-use owner-account lifecycle", async () => {
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(worker, /\/api\/account\/primary-wallet\/solana\/options/);
  assert.match(worker, /\/api\/account\/primary-wallet\/solana\/verify/);
  assert.match(worker, /issueSolanaPrimaryWalletAuthenticationChallenge/);
  assert.match(worker, /verifySolanaPrimaryWalletAuthentication/);
  assert.match(worker, /auth_wallet_identity_challenges WHERE challenge_id = \? AND used_at IS NULL AND expires_at > \?/);
  assert.match(worker, /UPDATE auth_wallet_identity_challenges SET used_at = \?/);
  assert.match(worker, /verifySolanaPrimaryWalletSignature/);
  assert.match(worker, /completePrimaryWalletAuthentication/);
  assert.match(worker, /walletLossAcknowledged !== true/);
  assert.match(worker, /validateAccountAgreement\(payload\)/);
  assert.match(worker, /transaction_authorized=false/);
  assert.match(worker, /spendingAuthorized: false/);
});

test("primary-wallet input validation rejects malformed addresses and chain IDs", () => {
  const wallet = privateKeyToAccount("0x" + "99".repeat(32));
  assert.equal(normalizeEvmAddress(wallet.address.toLowerCase()), wallet.address);
  assert.equal(validateEvmChainId(1), 1);
  for (const address of ["", "0x1234", "not-a-wallet"]) {
    assert.throws(() => normalizeEvmAddress(address), error => error.status === 400);
  }
  for (const chainId of [0, -1, 1.5, "1", true, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validateEvmChainId(chainId), error => error.status === 400);
  }
});

test("primary-wallet account identity schema stores public identity metadata only", async () => {
  const migration = await readFile(
    new URL("../migrations/0006_primary-wallet-account-authentication.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /account_id TEXT NOT NULL UNIQUE REFERENCES auth_accounts/);
  assert.match(migration, /address TEXT NOT NULL COLLATE NOCASE UNIQUE/);
  assert.match(migration, /chain_id INTEGER NOT NULL CHECK \(chain_id > 0\)/);
  assert.match(migration, /auth_primary_wallet_challenges/);
  assert.match(migration, /expires_at INTEGER NOT NULL/);
  assert.match(migration, /used_at TEXT/);
  assert.doesNotMatch(migration, /private_key|seed_phrase|mnemonic|secret_words/i);
});

test("primary-wallet API verifies one-use challenges and never treats a wallet connection as proof", async () => {
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(worker, /\/api\/account\/primary-wallet\/options/);
  assert.match(worker, /\/api\/account\/primary-wallet\/verify/);
  assert.match(worker, /async function issuePrimaryWalletAuthenticationChallenge\(db, env, request, payload, config\)[\s\S]*?validateAccountAgreement\(payload\)/);
  assert.match(worker, /async function issueSolanaPrimaryWalletAuthenticationChallenge\(db, env, request, payload, config\)[\s\S]*?validateAccountAgreement\(payload\)/);
  assert.match(worker, /async function issueBitcoinPrimaryWalletAuthenticationChallenge\(db, env, request, payload, config\)[\s\S]*?validateAccountAgreement\(payload\)/);
  assert.match(worker, /async function issueTronPrimaryWalletAuthenticationChallenge\(db, env, request, payload, config\)[\s\S]*?validateAccountAgreement\(payload\)/);
  assert.match(worker, /auth_wallet_identity_challenges WHERE challenge_id = \? AND used_at IS NULL AND expires_at > \?/);
  assert.match(worker, /UPDATE auth_wallet_identity_challenges SET used_at = \?/);
  assert.match(worker, /primaryWalletAuthAdapter\(challenge\.chain_namespace, challenge\.proof_method\)/);
  assert.match(worker, /await verifyEvmPersonalSignature\(payload\.message, payload\.signature, address\)/);
  assert.match(worker, /FROM auth_wallet_identity_registry/);
  assert.match(worker, /chain_namespace = \? AND address_key = \?/);
  assert.match(worker, /transactionAuthorized: false/);
  assert.match(worker, /walletAccountCreated/);
});

test("the single Wallet account dialog separates returning authentication from gated new-account creation", async () => {
  const ui = await readFile(
    new URL("../../prototype/account-ui.js", import.meta.url),
    "utf8",
  );
  assert.match(ui, /function renderSignIn\(\)/);
  assert.match(ui, /Wallet account/);
  assert.match(ui, /var termsHref = walletOnly\s*\?\s*"\/account-continuity\/prototype\/wallet-connection-terms\.html"\s*:\s*"\/account-continuity\/prototype\/terms-of-use\.html"/s);
  assert.ok(ui.includes("'<span>I agree to the <a href=\"' + termsHref + '\" target=\"_blank\""));
  assert.match(ui, /Terms &amp; Conditions · Last updated: /);
  assert.match(ui, /Privacy Policy · Last updated: /);
  assert.match(ui, /var checkboxId = walletOnly \? "wallet-connection-agreement-accepted" : "account-agreement-accepted";/);
  assert.match(ui, /Please agree to the Terms &amp; Conditions before connecting your wallet/);
  assert.match(ui, /function showAgreementGate\(context\)/);
  assert.match(ui, /if \(!showAgreementGate\("account"\)\)/);
  assert.match(ui, /function beginPrimaryWalletSignIn\(\)/);
  assert.match(ui, /ACCOUNT_CREATION_REQUIRES_OWNER_ACKNOWLEDGEMENT/);
  assert.match(ui, /id="account-new-owner-panel" hidden/);
  assert.match(ui, /id="account-wallet-loss-accepted"/);
  assert.match(ui, /id="account-create-confirmed"/);
  assert.match(ui, /function createAccountAfterOwnerAcknowledgement\(\)/);
  assert.match(ui, /Account created successfully/);
  assert.match(ui, /Welcome back!/);
  assert.match(ui, /"OK"/);
  assert.match(ui, /function finishPrimaryWalletAuthentication\(result, created\)/);
  assert.match(ui, /function walletSecurityNoticeMarkup\(context\)/);
  assert.match(ui, /off-chain message signature to prove control of the permanent owner wallet/);
  assert.doesNotMatch(ui, /renderTabs|renderCreate|renderSuccess|data-account-mode|Sign Up|Already have an account\?/);
  assert.doesNotMatch(ui, /account-wallet-create-form|account-wallet-terms-accepted/);
  assert.match(ui, /AstroCrown provides no account recovery, owner-wallet replacement or ownership transfer/i);
  assert.match(ui, /Never enter or send your seed phrase or private key/i);
  const dialogStart = ui.indexOf("function renderSignIn()");
  const dialogEnd = ui.indexOf("function walletFamilyLabel(family)", dialogStart);
  assert.ok(dialogStart >= 0 && dialogEnd > dialogStart);
  assert.doesNotMatch(ui.slice(dialogStart, dialogEnd), /Genesis|qualifying USDT|multiplier|purchase allowance/i);
});

test("wallet-only connection has its own context-specific Terms link and never creates or links an account", async () => {
  const ui = await readFile(
    new URL("../../prototype/account-ui.js", import.meta.url),
    "utf8",
  );
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(ui, /function renderWalletOnly\(\)/);
  assert.match(ui, /Connect your wallet/);
  assert.match(ui, /Connected wallets/);
  assert.match(ui, /<details class="wallet-add-section">/);
  assert.match(ui, /<summary><span>Add wallet<\/span><\/summary>/);
  assert.match(ui, /wallet-connection-terms\.html/);
  assert.match(ui, /walletOnly \? "wallet-connection-agreement-accepted" : "account-agreement-accepted"/);
  assert.match(ui, /function connectWalletOnlyFromCurrentSelection\(\)/);
  assert.match(ui, /function walletSessionItemMarkup\(wallet\)/);
  assert.match(ui, /function passiveWalletSessionConnectionStatus\(wallet\)/);
  assert.match(ui, /walletOnlyConnections = snapshots\.filter/);
  assert.match(ui, /walletSessionStatusRefreshId \+= 1/);
  assert.doesNotMatch(ui, /connectionStatus|currentStatusVerified/);
  assert.doesNotMatch(ui, /selectWalletOnlyConnection|data-wallet-session-id/);
  assert.doesNotMatch(ui, /hydrateWalletSessionConnections|persistWalletSessionConnections|sessionStorage\.setItem\(["']astrocrown\.wallet-session\./);
  assert.match(ui, /sessionStorage\.getItem\(["']astrocrown\.wallet-session\.v2["']\)/);
  assert.match(ui, /localStorage\.getItem\(walletSessionRecordStorageKey\)/);
  assert.match(ui, /localStorage\.setItem\(walletSessionRecordStorageKey/);
  assert.match(ui, /astrocrown:wallet-browser-connection-changed/);
  assert.match(ui, /connectionScope: "browser-session"/);
  assert.match(ui, /durableAuthorizationsChanged: false/);
  assert.match(ui, /accountCreated: false/);
  assert.match(ui, /accountLinked: false/);
  assert.match(ui, /transactionAuthorized: false/);
  assert.match(worker, /\/api\/wallet\/connection\/consent/);
  assert.match(worker, /recordWalletOnlyAgreement\(db, env, request, payload\)/);
  assert.match(worker, /VALUES\(\?,NULL,'wallet',/);
  assert.match(worker, /consentScope: "wallet"/);
  assert.doesNotMatch(ui, /sessionStorage\.setItem\([^\n]*(?:signature|private|secret|seed)/i);
  assert.doesNotMatch(worker, /walletPassword|seedPhrase|privateKey|mnemonic/);
});

test("server validates context-specific agreement versions and records every account connection", async () => {
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(worker, /const ACCOUNT_TERMS_VERSION =/);
  assert.match(worker, /const WALLET_TERMS_VERSION =/);
  assert.match(worker, /const PRIVACY_POLICY_VERSION =/);
  assert.match(worker, /accountTermsAccepted !== true/);
  assert.match(worker, /accountTermsVersion !== ACCOUNT_TERMS_VERSION/);
  assert.match(worker, /walletTermsVersion !== WALLET_TERMS_VERSION/);
  assert.match(worker, /privacyAcknowledged !== true/);
  assert.match(worker, /privacyPolicyVersion !== PRIVACY_POLICY_VERSION/);
  assert.match(worker, /walletIdentityAgreementDigest\(env, identityData\)/);
  assert.match(worker, /INSERT INTO auth_agreement_acceptances/);
  assert.match(worker, /consent_scope/);
  assert.match(worker, /UPDATE auth_accounts SET terms_version = \?, terms_accepted_at = \?/);
  assert.match(worker, /walletLossAcknowledged !== true/);
  assert.match(worker, /walletLossNoticeVersion !== WALLET_LOSS_NOTICE_VERSION/);
  assert.match(worker, /transactionAuthorized: false/);
  assert.doesNotMatch(worker, /auth_passkeys|auth_recovery_keys|authenticated_credential_id|generateRegistrationOptions|\/api\/passkeys\//);
  const migration = await readFile(
    new URL("../migrations/0007_wallet-only-account-and-consent.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /ALTER TABLE auth_accounts ADD COLUMN wallet_loss_notice_version/);
  assert.match(migration, /ALTER TABLE auth_accounts ADD COLUMN wallet_loss_accepted_at/);
  assert.match(migration, /DROP TABLE IF EXISTS auth_passkeys/);
  assert.match(migration, /DROP TABLE IF EXISTS auth_recovery_keys/);
  assert.match(migration, /auth_admin_governance_audit/);
});

test("agreement acceptance migration separates wallet-only and account scopes in SQLite", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const migration = await readFile(
    new URL("../migrations/0012_agreement-acceptance-records.sql", import.meta.url),
    "utf8",
  );
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(migration);
    const insert = db.prepare(
      "INSERT INTO auth_agreement_acceptances(acceptance_id,account_id,consent_scope,wallet_identity_hash,chain_namespace,chain_reference,provider_id,account_terms_version,wallet_terms_version,privacy_policy_version,accepted_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    );
    insert.run("wallet-1", null, "wallet", "a".repeat(64), "eip155", "1", "metamask", null,
      "wallet-terms-v1", "privacy-v1", "2026-12-02T00:00:00.000Z");
    insert.run("account-1", "account-123", "account", "b".repeat(64), "solana", "mainnet", "phantom",
      "account-terms-v1", "wallet-terms-v1", "privacy-v1", "2026-12-02T00:01:00.000Z");
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM auth_agreement_acceptances").get().count, 2);
    assert.throws(
      () => db.prepare("UPDATE auth_agreement_acceptances SET accepted_at = ? WHERE acceptance_id = ?").run("2026-12-03T00:00:00.000Z", "wallet-1"),
      /append-only/i,
    );
    assert.throws(
      () => db.prepare("DELETE FROM auth_agreement_acceptances WHERE acceptance_id = ?").run("wallet-1"),
      /append-only/i,
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM auth_agreement_acceptances").get().count, 2);
    assert.throws(() => insert.run("bad-scope", null, "account", "c".repeat(64), "eip155", "1", "metamask", null,
      "wallet-terms-v1", "privacy-v1", "2026-12-02T00:02:00.000Z"), /CHECK constraint failed/i);
    assert.throws(() => insert.run("bad-wallet", "account-123", "wallet", "d".repeat(64), "eip155", "1", "metamask", null,
      "wallet-terms-v1", "privacy-v1", "2026-12-02T00:03:00.000Z"), /CHECK constraint failed/i);
    assert.throws(() => insert.run("bad-account", null, "account", "e".repeat(64), "eip155", "1", "metamask",
      "account-terms-v1", "wallet-terms-v1", "privacy-v1", "2026-12-02T00:04:00.000Z"), /CHECK constraint failed/i);
  } finally {
    db.close();
  }
});

test("Genesis profile routes require the same authenticated AstroCrown primary-wallet account", async () => {
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  const genesis = await readFile(new URL("../src/genesis.js", import.meta.url), "utf8");
  assert.match(worker, /handleGenesisWalletApi\(request, env, config, account && primaryWallet && network \?/);
  assert.match(worker, /FROM auth_wallet_identity_registry/);
  assert.match(worker, /chain_namespace === "solana" \? "solana"/);
  assert.match(genesis, /handleGenesisWalletApi\(request, env, config, accountIdentity = null\)/);
  assert.match(genesis, /identityId = accountIdentity\.accountId/);
  assert.doesNotMatch(genesis, /genesis_wallet_sessions|requestCookie|\/api\/genesis\/identity\//);
});


test("Genesis programme profile is uniquely linked to the same AstroCrown account ID", async () => {
  const genesis = await readFile(new URL("../src/genesis.js", import.meta.url), "utf8");
  const migration = await readFile(
    new URL("../migrations/supporters/0007_genesis_astro_account_binding.sql", import.meta.url),
    "utf8",
  );
  assert.match(genesis, /identityId = accountIdentity\.accountId/);
  assert.match(genesis, /astro_account_id/);
  assert.match(genesis, /existing\.astro_account_id !== accountIdentity\.accountId/);
  assert.match(genesis, /identityId, accountIdentity\.accountId/);
  assert.match(genesis, /Genesis profile.*already bound to another AstroCrown account/);
  assert.match(migration, /ADD COLUMN astro_account_id TEXT/);
  assert.match(migration, /UNIQUE INDEX IF NOT EXISTS genesis_wallet_identities_astro_account_idx/);
  assert.doesNotMatch(genesis, /genesis_wallet_sessions|acrown_genesis_wallet|\/api\/genesis\/identity\//);
});

test("wallet-only account cleanup preserves immutable governance and administrator wallet evidence", async () => {
  const migration = await readFile(
    new URL("../migrations/0007_wallet-only-account-and-consent.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /auth_admin_governance_audit/);
  assert.match(migration, /auth_admin_wallet_audit/);
  assert.match(migration, /granted_by_account_id=auth_accounts\.account_id/);
  assert.match(migration, /p\.granted_by_account_id=auth_accounts\.account_id/);
  assert.match(migration, /DROP TABLE IF EXISTS auth_passkeys/);
  assert.match(migration, /DROP TABLE IF EXISTS auth_recovery_keys/);
  assert.match(migration, /DROP COLUMN authenticated_credential_id/);
});


test("the namespace-aware challenge migration enforces chain and canonical-address constraints in SQLite", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const migration = await readFile(
    new URL("../migrations/0011_namespace-aware-wallet-auth-challenges.sql", import.meta.url),
    "utf8",
  );
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(migration);
    const insert = db.prepare(
      "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    );
    insert.run(
      "valid-evm", "eip155", "1", "0x1111111111111111111111111111111111111111",
      "0x1111111111111111111111111111111111111111", "evm-checksummed-hex", "evm-eoa",
      "eip191-personal-sign", "domain-bound one-time proof", 100, 400,
    );
    insert.run(
      "future-solana", "solana", "mainnet", "11111111111111111111111111111111",
      "11111111111111111111111111111111", "solana-base58-32", "solana-standard",
      "solana-ed25519-message", "domain-bound one-time proof", 100, 400,
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM auth_wallet_identity_challenges").get().count, 2);
    assert.throws(() => insert.run(
      "bad-eip155", "eip155", "not-a-chain", "0x2222222222222222222222222222222222222222",
      "0x2222222222222222222222222222222222222222", "evm-checksummed-hex", "evm-eoa",
      "eip191-personal-sign", "bad chain reference", 100, 400,
    ), /CHECK constraint failed/i);
    assert.throws(() => insert.run(
      "bad-address-key", "eip155", "1", "0x3333333333333333333333333333333333333333",
      "0x3333333333333333333333333333333333333334", "evm-checksummed-hex", "evm-eoa",
      "eip191-personal-sign", "bad canonical address", 100, 400,
    ), /CHECK constraint failed/i);
    assert.throws(() => insert.run(
      "bad-expiry", "eip155", "1", "0x4444444444444444444444444444444444444444",
      "0x4444444444444444444444444444444444444444", "evm-checksummed-hex", "evm-eoa",
      "eip191-personal-sign", "bad expiry", 400, 100,
    ), /CHECK constraint failed/i);
  } finally {
    db.close();
  }
});
