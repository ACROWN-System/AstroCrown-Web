import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const { APTOS_SIWA_SIGNATURE_SCHEMES } = await import("../src/aptos-auth.js");
const auth = await readFile(new URL("../src/aptos-auth.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const adapters = worker.slice(worker.indexOf("const PRIMARY_WALLET_AUTH_ADAPTERS"), worker.indexOf("function primaryWalletAuthAdapter"));
const diagnostics = worker.slice(worker.indexOf("async function diagnostics()"), worker.indexOf("async function recordWalletOnlyAgreement"));
const walletDiscovery = ui.slice(ui.indexOf("function walletHasAptosStandardFeatures"), ui.indexOf("function registerSolanaWalletStandardWallets"));
const aptosFlowStart = ui.indexOf("async function authenticateWithAptosWallet");
const aptosFlowEnd = ui.indexOf("function bitcoinAddressFormat", aptosFlowStart);
const aptosFlow = ui.slice(aptosFlowStart, aptosFlowEnd);
const aptosHelperStart = ui.indexOf("async function readAptosWalletSnapshot");
const aptosHelpers = ui.slice(aptosHelperStart, aptosFlowStart);

test("Aptos account authentication is a separate, explicit mainnet SIWA proof adapter", () => {
  assert.match(adapters, /"aptos:aptos-siwa-v3": "aptos-wallet-standard"/);
  assert.match(adapters, /"aptos:aptos-sign-message-v1": "aptos-wallet-standard"/);
  assert.ok(worker.includes("/api/account/primary-wallet/aptos/sign-message/options"));
  assert.ok(worker.includes("/api/account/primary-wallet/aptos/sign-message/verify"));
  assert.match(auth, /APTOS_SIGN_MESSAGE_PROOF_METHOD = "aptos-sign-message-v1"/);
  assert.match(worker, /primary-wallet\/aptos\/options/);
  assert.match(worker, /primary-wallet\/aptos\/verify/);
  assert.match(auth, /APTOS_MAINNET_CHAIN_REFERENCE = "1"/);
  assert.match(auth, /APTOS_WALLET_STANDARD_CHAIN = "aptos:mainnet"/);
  assert.match(auth, /APTOS_SIWA_PROOF_METHOD = "aptos-siwa-v3"/);
  assert.match(auth, /normalizeAptosAuthenticationKey/);
  assert.deepEqual(APTOS_SIWA_SIGNATURE_SCHEMES, ["ed25519", "multi_ed25519", "single_key", "multi_key"]);
  assert.match(diagnostics, /aptos-wallet-standard/);
  assert.match(worker, /primaryWallet\.chain_namespace === "aptos" \? "aptos"/);
  assert.match(worker, /walletAuthFamilies: \["evm-eoa", "solana-wallet-standard", "bitcoin-browser-wallet", "tronlink-browser-wallet", "sui-wallet-standard", "aptos-wallet-standard"\]/);
});

test("Aptos server verification uses official SIWA parsing, BCS deserialization, signature and on-chain authentication-key checks", () => {
  assert.match(auth, /deserializeSignInOutput/);
  assert.match(auth, /verifySignInSignature/);
  assert.match(auth, /verifySignInMessage/);
  assert.match(auth, /verifyAptosWalletStandardSignMessage/);
  assert.match(auth, /parseAptosWalletStandardSignedMessage/);
  assert.ok(auth.includes("publicKey.verifySignatureAsync"));
  assert.match(auth, /getLedgerInfo/);
  assert.match(auth, /chain_id/);
  assert.match(worker, /verifyAptosMainnetChain/);
  assert.match(worker, /verifyAptosPrimaryWalletSignIn/);
  assert.match(worker, /payload\.output\.version !== "3"/);
  assert.match(worker, /"ed25519", "multi_ed25519", "single_key", "multi_key"/);
});

test("Aptos authentication reads the trusted fixed fullnode endpoint, not a wallet-supplied RPC URL", () => {
  assert.match(auth, /https:\/\/fullnode\.mainnet\.aptoslabs\.com\/v1/);
  assert.match(worker, /createAptosMainnetVerificationClient\(\)/);
  assert.doesNotMatch(worker.slice(worker.indexOf("async function verifyAptosPrimaryWalletAuthentication"), worker.indexOf("async function issueBitcoinPrimaryWalletAuthenticationChallenge")), /payload\.output\.input\.url|walletNetwork\.url/);
});

test("Aptos wallet-only connections validate the exact current account and mainnet chain without using SIWA or creating an account", () => {
  const start = worker.indexOf("async function recordWalletOnlyAgreement");
  const end = worker.indexOf("\nasync function status", start);
  assert.ok(start >= 0 && end > start);
  const handler = worker.slice(start, end);
  assert.match(handler, /payload\.chainNamespace === APTOS_MAINNET_CHAIN_NAMESPACE/);
  assert.match(handler, /payload\.chainReference !== APTOS_MAINNET_CHAIN_REFERENCE/);
  assert.match(handler, /accountCreated: false/);
  assert.match(handler, /transactionAuthorized: false/);
  const walletOnlyStart = aptosFlow.indexOf("if (connectOnly === true)");
  const walletOnlyEnd = aptosFlow.indexOf("var signInFeature", walletOnlyStart);
  assert.ok(walletOnlyStart >= 0 && walletOnlyEnd > walletOnlyStart);
  assert.doesNotMatch(aptosFlow.slice(walletOnlyStart, walletOnlyEnd), /signInFeature|aptos:signIn/);
});

test("Aptos discovery requires the official AIP-62 Wallet Standard methods and does not trust wallet globals", () => {
  assert.match(walletDiscovery, /aptos:connect/);
  assert.match(walletDiscovery, /aptos:account/);
  assert.match(walletDiscovery, /aptos:network/);
  assert.match(walletDiscovery, /aptos:onAccountChange/);
  assert.match(walletDiscovery, /aptos:onNetworkChange/);
  assert.match(walletDiscovery, /aptos:signMessage/);
  assert.match(walletDiscovery, /aptos:signTransaction/);
  assert.match(ui, /walletHasAptosSignIn/);
  assert.doesNotMatch(walletDiscovery, /window\.aptos|window\.petra/);
});

test("Aptos account login reuses authorized account reads, prefers SIWA and uses the strict signMessage fallback", () => {
  assert.match(aptosHelpers, /accountFeature\.account\(\)/);
  assert.match(aptosHelpers, /networkFeature\.network\(\)/);
  assert.match(aptosHelpers, /if \(!snapshot \|\| !snapshot\.mainnet\)/);
  assert.match(aptosHelpers, /connectFeature\.connect\(false, \{/);
  assert.match(aptosFlow, /signInFeature\.signIn\(challenge\.input\)/);
  assert.match(aptosFlow, /authenticateWithAptosMessageFallback/);
  assert.match(aptosFlow, /if \(!signInFeature \|\| typeof signInFeature\.signIn !== "function"\)/);
  assert.match(aptosFlow, /aptos:signMessage/);
  const fallbackStart = ui.indexOf("async function authenticateWithAptosMessageFallback");
  const fallbackEnd = ui.indexOf("function bitcoinAddressFormat", fallbackStart);
  assert.ok(fallbackStart >= 0 && fallbackEnd > fallbackStart);
  const fallbackFlow = ui.slice(fallbackStart, fallbackEnd);
  assert.match(fallbackFlow, /signMessageFeature\.signMessage/);
  assert.match(fallbackFlow, /address: true/);
  assert.match(fallbackFlow, /application: true/);
  assert.match(fallbackFlow, /chainId: true/);
  assert.match(fallbackFlow, /signedOutput\.address === undefined/);
  assert.match(fallbackFlow, /signedOutput\.application !== undefined/);
  assert.match(fallbackFlow, /signedOutput\.chainId !== undefined/);
  assert.match(fallbackFlow, /aptos\/sign-message\/options/);
  assert.match(fallbackFlow, /aptos\/sign-message\/verify/);
  assert.doesNotMatch(fallbackFlow, /signAndSubmitTransaction|signTransaction\(/);
  assert.match(aptosFlow, /signedOutput\.signature\.bcsToHex\(\)/);
  assert.match(aptosFlow, /signedOutput\.account\.publicKey\.bcsToHex\(\)/);
  assert.match(aptosFlow, /activeSignInContext\.changed/);
  assert.match(aptosFlow, /\/api\/account\/primary-wallet\/aptos\/options/);
  assert.match(aptosFlow, /\/api\/account\/primary-wallet\/aptos\/verify/);
  assert.doesNotMatch(aptosFlow, /signAndSubmitTransaction|signTransaction\(/);
});

test("Aptos signMessage fallback validates the exact origin, address, nonce, chain and message before accepting signatures", () => {
  assert.match(auth, /const fullMessage = \[/);
  assert.ok(auth.includes('parts[0] !== "Aptos"'));
  assert.ok(auth.includes("parts[4] !== String(APTOS_MAINNET_CHAIN_ID)"));
  assert.ok(auth.includes("output.fullMessage !== expectedFullMessage"));
  assert.ok(auth.includes("output.application !== configuredOrigin"));
  assert.match(auth, /AIP-62 declares address\/application\/chainId as optional response metadata/);
  assert.match(worker, /payload\.output\.application !== undefined/);
  assert.match(worker, /payload\.output\.chainId !== undefined/);
  assert.ok(auth.includes("verifiedSchemes.length !== 1"));
  assert.match(auth, /APTOS_SIWA_SIGNATURE_SCHEMES/);
  assert.ok(worker.includes("challenge.message !== payload.output.fullMessage"));
  assert.ok(worker.includes("challenge.proof_method !== APTOS_SIGN_MESSAGE_PROOF_METHOD"));
  assert.ok(worker.includes("expectedOrigin: config.origin"));
  assert.ok(ui.includes("address: true"));
  assert.ok(ui.includes("application: true"));
  assert.ok(ui.includes("chainId: true"));
  assert.ok(ui.includes("signedOutput.fullMessage !== challenge.fullMessage"));
  assert.ok(ui.includes("signedOutput.nonce !== challenge.nonce"));
  assert.ok(ui.includes("signedOutput.chainId !== 1"));
});

test("Aptos provider/network metadata is stored with CAIP-2 aptos:1 while the SIWA message uses aptos:mainnet", () => {
  assert.match(ui, /chainNamespace: "aptos", chainReference: "1"/);
  assert.match(auth, /chainId: APTOS_WALLET_STANDARD_CHAIN/);
  assert.match(ui, /chainNamespace === "aptos" \? "Aptos mainnet"/);
});
