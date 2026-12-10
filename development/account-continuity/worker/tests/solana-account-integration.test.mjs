import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const genesis = await readFile(new URL("../src/genesis.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const catalogueTest = await readFile(new URL("./wallet-catalog.test.mjs", import.meta.url), "utf8");

test("Solana account endpoints are routed to the same primary-wallet authentication service", () => {
  assert.match(worker, /\/api\/account\/primary-wallet\/solana\/options/);
  assert.match(worker, /issueSolanaPrimaryWalletAuthenticationChallenge\(db, env, request, payload, config\)/);
  assert.match(worker, /\/api\/account\/primary-wallet\/solana\/verify/);
  assert.match(worker, /verifySolanaPrimaryWalletAuthentication\(db, env, request, payload, config\)/);
  assert.match(worker, /auth_wallet_identity_challenges/);
  assert.match(worker, /completePrimaryWalletAuthentication/);
  assert.match(worker, /PRIMARY_WALLET_AUTH_ADAPTERS/);
});

test("Solana challenges bind canonical mainnet address, family, proof format, nonce and expiry", () => {
  const start = worker.indexOf("async function issueSolanaPrimaryWalletAuthenticationChallenge");
  const end = worker.indexOf("\nasync function verifySolanaPrimaryWalletAuthentication", start);
  assert.ok(start >= 0 && end > start);
  const implementation = worker.slice(start, end);
  for (const expected of [
    "payload.chainReference !== SOLANA_MAINNET_CHAIN_REFERENCE",
    '"solana-ed25519-message"',
    '"solana-offchain-message-v1"',
    "const chainNamespace = SOLANA_MAINNET_CHAIN_NAMESPACE",
    "const chainReference = SOLANA_MAINNET_CHAIN_REFERENCE",
    'const addressFormat = "solana-base58-32"',
    'primaryWalletAuthAdapter(chainNamespace, proofMethod)',
    "CHALLENGE_SECONDS",
    "auth_wallet_identity_challenges",
    "transactionAuthorized: false",
  ]) assert.ok(implementation.includes(expected), expected + " challenge invariant is missing");
});

test("Solana verification consumes the one-use challenge and verifies the exact selected address before account creation or login", () => {
  const start = worker.indexOf("async function verifySolanaPrimaryWalletAuthentication");
  const end = worker.indexOf("\nasync function browserRecognitionStatus", start);
  assert.ok(start >= 0 && end > start);
  const implementation = worker.slice(start, end);
  assert.ok(implementation.indexOf("UPDATE auth_wallet_identity_challenges SET used_at") <
    implementation.indexOf("verifySolanaPrimaryWalletSignature"));
  assert.match(implementation, /challenge\.chain_namespace !== SOLANA_MAINNET_CHAIN_NAMESPACE/);
  assert.match(implementation, /challenge\.chain_reference !== SOLANA_MAINNET_CHAIN_REFERENCE/);
  assert.match(implementation, /challenge\.address_key !== normalized\.addressKey/);
  assert.match(implementation, /completePrimaryWalletAuthentication/);
  assert.match(implementation, /wallet-loss|walletLossAcknowledged/i);
});

test("account status and Genesis profile use the one permanent namespace-aware owner identity", () => {
  assert.match(worker, /FROM auth_wallet_identity_registry WHERE account_id = \? AND wallet_role = 'primary' AND active = 1 LIMIT 1/);
  assert.match(worker, /primaryWallet\.chain_namespace === "solana" \? "solana"/);
  assert.match(worker, /primaryWallet: \{[\s\S]*?network,[\s\S]*?proofMethod:/);
  assert.match(genesis, /const network = String\(accountIdentity\.primaryWallet\.network \|\| ""\)/);
  assert.match(genesis, /normalizeWalletAddress\(network, accountIdentity\.primaryWallet\.address\)/);
  assert.match(genesis, /WHERE primary_network=\? AND primary_address_normalized=\?/);
  assert.match(genesis, /VALUES\(\?,\?,\s*\?,\?,\?,\?,\?,\?,\?,\?\)/);
  assert.match(genesis, /"SOLANA_SIGN_MESSAGE"/);
  assert.match(worker, /Additional-wallet linking for this primary wallet family is not enabled yet/);
});

test("the account chooser uses Wallet Standard, exact mainnet account selection and message signing only", () => {
  for (const expected of [
    'wallet-standard:register-wallet',
    'wallet-standard:app-ready',
    'standard:connect',
    'solana:signOffchainMessage',
    'solana:signMessage',
    'supportedMessageVersions.indexOf(1)',
    'var accounts = Array.isArray(wallet.accounts) ? wallet.accounts.slice() : []',
    'var connected = await connectFeature.connect()',
    'addressStillSelected',
    'var accountsAfterSign = Array.isArray(wallet.accounts) ? wallet.accounts.slice() : []',
    'requiredSigners: [account.publicKey]',
    "solana:mainnet",
    "SOLANA_MAINNET_CHAIN_REFERENCE",
    'No connection or signing request has been made',
  ]) assert.ok(ui.includes(expected), expected + " Solana Wallet Standard behaviour is missing");
  assert.match(ui, /data-wallet-provider-id=/);
  assert.match(ui, /selectedPrimaryWalletEntryFromForm/);
  assert.match(ui, /authenticateWithSolanaWallet/);
  assert.doesNotMatch(ui, /connectFeature\.connect\(\{\s*silent:/, "do not rely on deprecated silent-connect behavior");
  assert.match(ui, /if \(!accounts\.length\) \{[\s\S]*?connectFeature\.connect\(\)/, "prompt only when no previously authorized account is exposed");
  assert.match(ui, /WALLET_AUTH_ADAPTERS_READY = Object\.freeze\(\{[\s\S]*?solana: true/);
  assert.doesNotMatch(ui, /WalletConnect QR|WalletConnectProvider|walletconnect:\/\/|WalletConnectModal|@walletconnect\//i);
  assert.match(ui, /Solana Wallet Standard/);
});

test("Solana additional-wallet controls are not offered until owner proof support is qualified", () => {
  assert.match(ui, /function additionalWalletManagerMarkup\(linkedWallets, primaryWallet\)/);
  assert.match(ui, /primaryWallet\.chainNamespace !== "eip155"/);
  assert.match(ui, /Additional-wallet linking is currently qualified only for accounts whose permanent owner is an EVM wallet/);
});
