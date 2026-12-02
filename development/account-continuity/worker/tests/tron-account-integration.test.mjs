import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const genesis = await readFile(new URL("../src/genesis.js", import.meta.url), "utf8");
const readiness = await readFile(new URL("../../WALLET-INTEGRATION-READINESS.md", import.meta.url), "utf8");

test("TronLink TIP-191 endpoints use the shared namespace-aware primary-wallet account service", () => {
  assert.match(worker, /\/api\/account\/primary-wallet\/tron\/options/);
  assert.match(worker, /issueTronPrimaryWalletAuthenticationChallenge\(db, env, request, payload, config\)/);
  assert.match(worker, /\/api\/account\/primary-wallet\/tron\/verify/);
  assert.match(worker, /verifyTronPrimaryWalletAuthentication\(db, env, request, payload, config\)/);
  assert.match(worker, /"tron:tip191-message": "tronlink-browser-wallet"/);
  assert.match(worker, /auth_wallet_identity_challenges/);
  assert.match(worker, /completePrimaryWalletAuthentication/);
  assert.match(worker, /walletLossAcknowledged !== true/);
  assert.match(worker, /accountTermsAccepted !== true/);
  assert.match(worker, /validateAccountAgreement\(payload\)/);
});

test("TRON challenge is bound to the mainnet chain ID, canonical address and TIP-191 proof method", () => {
  const start = worker.indexOf("async function issueTronPrimaryWalletAuthenticationChallenge");
  const end = worker.indexOf("\nasync function verifyTronPrimaryWalletAuthentication", start);
  assert.ok(start >= 0 && end > start);
  const implementation = worker.slice(start, end);
  for (const expected of [
    "TRON_MAINNET_CHAIN_NAMESPACE",
    "TRON_MAINNET_CHAIN_REFERENCE",
    "TRON_TIP191_PROOF_METHOD",
    "TRON_WALLET_FAMILY",
    "normalizeTronPrimaryWalletAddress(payload.address)",
    "CHALLENGE_SECONDS",
    "auth_wallet_identity_challenges",
    "signatureOnly: true",
    "transactionAuthorized: false",
  ]) assert.ok(implementation.includes(expected), expected + " TRON challenge invariant is missing");
});

test("TRON verification consumes the single-use challenge before TIP-191 signature recovery", () => {
  const start = worker.indexOf("async function verifyTronPrimaryWalletAuthentication");
  const end = worker.indexOf("\nasync function browserRecognitionStatus", start);
  assert.ok(start >= 0 && end > start);
  const implementation = worker.slice(start, end);
  assert.ok(implementation.indexOf("UPDATE auth_wallet_identity_challenges SET used_at") <
    implementation.indexOf("verifyTronPrimaryWalletSignature"));
  assert.match(implementation, /challenge\.chain_namespace !== TRON_MAINNET_CHAIN_NAMESPACE/);
  assert.match(implementation, /challenge\.chain_reference !== TRON_MAINNET_CHAIN_REFERENCE/);
  assert.match(implementation, /challenge\.address_format !== TRON_ADDRESS_FORMAT/);
  assert.match(implementation, /challenge\.proof_method !== TRON_TIP191_PROOF_METHOD/);
  assert.match(implementation, /completePrimaryWalletAuthentication/);
});

test("TRON owner address is recorded in the permanent namespace-aware identity and Genesis account path", () => {
  assert.match(worker, /chainNamespace: TRON_MAINNET_CHAIN_NAMESPACE/);
  assert.match(worker, /chainReference: TRON_MAINNET_CHAIN_REFERENCE/);
  assert.match(worker, /primaryWallet\.chain_namespace === "tron" \? "tron"/);
  assert.match(genesis, /const NETWORKS = new Set\(\["ethereum", "tron", "solana"\]\)/);
  assert.match(genesis, /const proofMethod = network === "ethereum" \? "EIP-191"\s*: network === "tron" \? "TIP-191"/);
  assert.match(readiness, /TRON mainnet/);
});

test("the browser uses TronLink TIP-6963, explicit account permission and chain selection", () => {
  for (const expected of [
    "TIP6963:announceProvider",
    "TIP6963:requestProvider",
    'info.rdns !== "org.tronlink.www"',
    'window.tron',
    "eth_requestAccounts",
    "wallet_switchEthereumChain",
    "provider.request({ method: \"eth_chainId\" })",
    "provider.request({ method: \"eth_accounts\" })",
    "TRON_MAINNET_CHAIN_ID = \"0x2b6653dc\"",
    "trx.signMessageV2(challenge.message)",
    "onChainChanged",
    "onAccountsChanged",
    "removeListener(\"chainChanged\"",
    "removeListener(\"accountsChanged\"",
    "afterSigningTronWeb.defaultAddress.base58 !== address",
    "networkState.chainId !== null && !isTronMainnetChainId(networkState.chainId)",
    "activeAccountsAfterSigning.length !== 1",
    "chainListenerAttached",
    "accountsListenerAttached",
    "/api/account/primary-wallet/tron/options",
    "/api/account/primary-wallet/tron/verify",
  ]) assert.ok(ui.includes(expected), expected + " TronLink integration invariant is missing");
  assert.match(ui, /primaryEntry\.family === "tron"/);
  assert.match(ui, /announcedTronWalletProviders\.set\(info\.uuid/);
  assert.doesNotMatch(ui, /announcedTronWalletProviders\.clear\(\)/);
  assert.match(ui, /tron: true/);
  assert.doesNotMatch(ui, /tron_requestAccounts/);
  assert.doesNotMatch(ui, /trx\.sign\s*\(/);
  assert.doesNotMatch(ui, /transactionBuilder|sendRawTransaction/);
  assert.doesNotMatch(ui, /@walletconnect\\/|WalletConnectProvider|walletconnect:\\/\\/|WalletConnect QR|WalletConnectModal|window\\.WalletConnect/i);
});

test("a TronLink-owned account remains the sole immutable owner and additional-wallet tools stay gated", () => {
  assert.match(ui, /primaryWallet\.chainNamespace !== "eip155"/);
  assert.match(ui, /primaryWallet\.chainNamespace === "tron" \? "TRON mainnet"/);
  assert.match(ui, /Additional wallets cannot replace, recover or take over this account/);
  assert.match(worker, /Additional-wallet linking for this primary wallet family is not enabled yet/);
});
