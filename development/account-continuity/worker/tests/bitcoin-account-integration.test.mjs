import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const verifier = await readFile(new URL("../src/bitcoin-auth.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const genesis = await readFile(new URL("../src/genesis.js", import.meta.url), "utf8");
const supporters = await readFile(new URL("../src/supporters.js", import.meta.url), "utf8");
const genesisPage = await readFile(new URL("../../../../preview/supporters/supporters.js", import.meta.url), "utf8");
const readiness = await readFile(new URL("../../WALLET-INTEGRATION-READINESS.md", import.meta.url), "utf8");

test("Bitcoin BIP-322 mainnet endpoints route through the shared primary-wallet account service", () => {
  assert.match(worker, /\/api\/account\/primary-wallet\/bitcoin\/options/);
  assert.match(worker, /issueBitcoinPrimaryWalletAuthenticationChallenge\(db, env, request, payload, config\)/);
  assert.match(worker, /\/api\/account\/primary-wallet\/bitcoin\/verify/);
  assert.match(worker, /verifyBitcoinPrimaryWalletAuthentication\(db, env, request, payload, config\)/);
  assert.match(worker, /"bip122:bitcoin-bip322-simple": "bitcoin-browser-wallet"/);
  assert.match(worker, /completePrimaryWalletAuthentication/);
  assert.match(worker, /auth_wallet_identity_challenges/);
  assert.match(worker, /walletLossAcknowledged !== true/);
  assert.match(worker, /accountTermsAccepted !== true/);
  assert.match(worker, /validateAccountAgreement\(payload\)/);
});

test("Bitcoin challenges are bound to mainnet BIP-322 Simple and the exact supported script type", () => {
  const start = worker.indexOf("async function issueBitcoinPrimaryWalletAuthenticationChallenge");
  const end = worker.indexOf("\nasync function verifyBitcoinPrimaryWalletAuthentication", start);
  assert.ok(start >= 0 && end > start);
  const implementation = worker.slice(start, end);
  for (const expected of [
    "BITCOIN_MAINNET_CHAIN_NAMESPACE",
    "BITCOIN_MAINNET_CHAIN_REFERENCE",
    "BITCOIN_BIP322_PROOF_METHOD",
    "normalizeBitcoinMainnetAddress(payload.address)",
    "const proofMethod = BITCOIN_BIP322_PROOF_METHOD",
    "CHALLENGE_SECONDS",
    "auth_wallet_identity_challenges",
    "signatureOnly: true",
    "transactionAuthorized: false",
  ]) assert.ok(implementation.includes(expected), expected + " Bitcoin challenge invariant is missing");
});

test("Bitcoin proof verification consumes the exact one-use challenge before completing the shared account session", () => {
  const start = worker.indexOf("async function verifyBitcoinPrimaryWalletAuthentication");
  const end = worker.indexOf("\nasync function browserRecognitionStatus", start);
  assert.ok(start >= 0 && end > start);
  const implementation = worker.slice(start, end);
  assert.ok(implementation.indexOf("UPDATE auth_wallet_identity_challenges SET used_at") <
    implementation.indexOf("verifyBitcoinBip322SimpleSignature"));
  assert.match(implementation, /challenge\.chain_namespace !== BITCOIN_MAINNET_CHAIN_NAMESPACE/);
  assert.match(implementation, /challenge\.chain_reference !== BITCOIN_MAINNET_CHAIN_REFERENCE/);
  assert.match(implementation, /challenge\.address_key !== normalized\.addressKey/);
  assert.match(implementation, /challenge\.address_format !== normalized\.addressFormat/);
  assert.match(implementation, /challenge\.proof_method !== BITCOIN_BIP322_PROOF_METHOD/);
  assert.match(implementation, /completePrimaryWalletAuthentication/);
  assert.match(worker, /transactionAuthorized: false/);
  assert.match(worker, /transaction_authorized=false/);
});

test("Bitcoin owner identities use the CAIP-2 mainnet reference and remain immutable in the shared account registry", () => {
  assert.match(verifier, /BITCOIN_MAINNET_CHAIN_NAMESPACE = "bip122"/);
  assert.match(verifier, /BITCOIN_MAINNET_CHAIN_REFERENCE = "000000000019d6689c085ae165831e93"/);
  assert.match(worker, /const network = primaryWallet\?\.chain_namespace === "eip155"\s*\? "ethereum"\s*:\s*primaryWallet\?\.chain_namespace \|\| null/);
  assert.match(worker, /chainNamespace: BITCOIN_MAINNET_CHAIN_NAMESPACE/);
  assert.match(worker, /chainReference: BITCOIN_MAINNET_CHAIN_REFERENCE/);
  assert.match(worker, /wallet_role = 'primary'/);
  assert.match(readiness, /Bitcoin mainnet/);
});

test("Bitcoin owners remain authenticated in Genesis status without acquiring an unsupported Genesis profile", () => {
  assert.match(worker, /const network = primaryWallet\?\.chain_namespace === "eip155"\s*\? "ethereum"\s*:\s*primaryWallet\?\.chain_namespace \|\| null/);
  assert.match(worker, /account && primaryWallet && network \?/);
  assert.match(genesis, /if \(!NETWORKS\.has\(primaryNetwork\)\)/);
  assert.match(genesis, /status: "PRIMARY_NETWORK_UNSUPPORTED"/);
  assert.match(genesis, /enrolmentAvailable: false/);
  assert.match(genesis, /const identity = await currentIdentity\(db, accountIdentity\)/);
  assert.match(genesisPage, /data\.status === "PRIMARY_NETWORK_UNSUPPORTED"/);
  assert.match(genesisPage, /!genesisEnrolmentAvailable/);
});


test("Bitcoin provider adapters use documented direct wallet APIs and fail closed on unknown address metadata", () => {
  const start = ui.indexOf("function canonicalBitcoinAccount");
  const end = ui.indexOf("\n  async function connectBitcoinWallet", start);
  assert.ok(start >= 0 && end > start);
  const normalize = ui.slice(start, end);
  assert.match(normalize, /if \(typeof declaredType !== "string"\) return null/);
  assert.match(normalize, /if \(type !== "p2wpkh" && type !== "p2tr"\) return null/);
  assert.match(ui, /provider\.signMessage\(message, "bip322-simple"\)/);
  assert.match(ui, /provider\.request\("wallet_connect"/);
  assert.match(ui, /protocol: "BIP322"/);
  assert.match(ui, /provider\.request\("getAddresses"/);
  assert.match(ui, /type: "bip322"/);
  assert.match(ui, /paymentType: account\.addressFormat === "bitcoin-p2tr-single-key" \? "p2tr" : "p2wpkh"/);
  assert.match(ui, /if \(forceRefresh !== true && entry\.bitcoinNetwork === "mainnet" &&\s*Array\.isArray\(entry\.bitcoinAccounts\)\) return entry\.bitcoinAccounts/);
  assert.match(ui, /typeof item\.derivationPath !== "string"/);
});

test("public wallet diagnostics identify EVM, Solana and Bitcoin sign-in proof families without implying transaction permission", () => {
  assert.match(worker, /walletAuthFamilies: \["evm-eoa", "solana-wallet-standard", "bitcoin-browser-wallet", "tronlink-browser-wallet", "sui-wallet-standard", "aptos-wallet-standard"\]/);
  assert.match(worker, /BIP-322 Simple \(Bitcoin mainnet P2WPKH\/P2TR\)/);
  assert.match(worker, /signInAuthorizesTransaction: false/);
  assert.match(worker, /paymentAcceptanceEnabled: false/);
});

test("Bitcoin browser wallet providers require direct message-signing interfaces and exact mainnet address selection", () => {
  for (const expected of [
    "function discoverNamedBitcoinProviders",
    "window.unisat",
    "window.XverseProviders.BitcoinProvider",
    "window.LeatherProvider",
    "getChain()",
    'chain.enum !== "BITCOIN_MAINNET"',
    "active.length !== 1",
    "active[0] !== account.address",
    'provider.signMessage(message, "bip322-simple")',
    'provider.request("wallet_connect"',
    'protocol: "BIP322"',
    'type: "bip322"',
    'network: "mainnet"',
    "entry.bitcoinAccounts",
    "authenticateWithBitcoinWallet",
    "bitcoinAddressFormat",
    "Your previously selected Bitcoin address is no longer available",
    "/api/account/primary-wallet/bitcoin/options",
    "/api/account/primary-wallet/bitcoin/verify",
  ]) assert.ok(ui.includes(expected), expected + " Bitcoin provider invariant is missing");
  assert.match(ui, /primaryEntry\.family === "bitcoin"/);
  assert.match(ui, /selectedPrimaryWalletEntryFromForm/);
  assert.match(ui, /primaryWallet\.chainNamespace === "bip122" \? "Bitcoin mainnet"/);
  assert.doesNotMatch(ui, /window\.bitcoinCore|bitcoin-core-rpc|bitcoin-cli|rpcpassword|rpcuser/i);
  assert.doesNotMatch(ui, /WalletConnect QR|WalletConnectProvider|walletconnect:\/\/|WalletConnectModal|@walletconnect\//i);
});

test("Bitcoin hardware, air-gapped and desktop-node catalogue entries are not enabled by the browser BIP-322 adapter", () => {
  assert.match(ui, /wallets: \[[\s\S]*?id: "bitcoin-core", name: "Bitcoin Core", family: "bitcoin-desktop"/);
  assert.match(ui, /id: "electrum", name: "Electrum", family: "bitcoin-desktop"/);
  assert.match(ui, /id: "sparrow", name: "Sparrow Wallet", family: "bitcoin-desktop"/);
  assert.match(ui, /id: "ledger", name: "Ledger", family: "hardware"/);
  assert.match(ui, /id: "seedsigner", name: "SeedSigner", family: "airgapped"/);
  assert.match(readiness, /Bitcoin Core must never expose unrestricted local RPC credentials/);
});
