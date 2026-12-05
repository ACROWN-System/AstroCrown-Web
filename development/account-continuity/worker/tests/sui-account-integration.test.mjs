import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../src/sui-auth.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const diagnostics = worker.slice(worker.indexOf("async function diagnostics()"), worker.indexOf("async function recordWalletOnlyAgreement"));

test("Sui is an explicit qualified mainnet personal-message adapter, not a generic namespace login", () => {
  assert.match(worker, /"sui:sui-personal-message": "sui-wallet-standard"/);
  assert.match(worker, /SUI_MAINNET_CHAIN_REFERENCE/);
  assert.match(worker, /SUI_MAINNET_CHAIN_IDENTIFIER/);
  assert.match(worker, /verifySuiPrimaryWalletSignature/);
  assert.match(worker, /primary-wallet\/sui\/options/);
  assert.match(worker, /primary-wallet\/sui\/verify/);
  assert.match(diagnostics, /sui-wallet-standard/);
  assert.match(auth, /SUI_PERSONAL_MESSAGE_PROOF_METHOD = "sui-personal-message"/);
  assert.match(auth, /SUI_MAINNET_CHAIN_IDENTIFIER = "4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S"/);
});

test("Sui verification requires the official mainnet chain identifier and server-side account authorization check", () => {
  assert.match(worker, /client\.getChainIdentifier\(\)/);
  assert.match(worker, /chain\.chainIdentifier !== SUI_MAINNET_CHAIN_IDENTIFIER/);
  assert.match(auth, /client\.verifySignature/);
  assert.match(worker, /fullnode\.mainnet\.sui\.io/);
  assert.match(worker, /parsed\.hostname\.toLowerCase\(\) !== "fullnode\.mainnet\.sui\.io"/);
  assert.match(auth, /personalMessage: suppliedBytes/);
  assert.match(worker, /signedMessageBytes/);
  assert.match(worker, /wallet identity does not have a qualified mainnet personal-message proof adapter/i);
  assert.match(worker, /signature is invalid or is not authorized for the exact selected Sui account/i);
});

test("Sui wallet-only connection validates mainnet address metadata without creating an account or authorizing spending", () => {
  const start = worker.indexOf("async function recordWalletOnlyAgreement");
  const end = worker.indexOf("\nasync function status", start);
  assert.ok(start >= 0 && end > start);
  const consent = worker.slice(start, end);
  assert.match(consent, /payload\.chainNamespace === SUI_MAINNET_CHAIN_NAMESPACE/);
  assert.match(consent, /payload\.chainReference !== SUI_MAINNET_CHAIN_REFERENCE/);
  assert.match(consent, /accountCreated: false/);
  assert.match(consent, /transactionAuthorized: false/);
});

test("Sui Wallet Standard discovery checks the exact personal-message feature and reuses existing authorized accounts", () => {
  assert.match(ui, /wallet\.features\["sui:signPersonalMessage"\]/);
  assert.match(ui, /account\.features\.indexOf\("sui:signPersonalMessage"\)/);
  assert.match(ui, /var accounts = Array\.isArray\(wallet\.accounts\) \? wallet\.accounts\.slice\(\) : \[\]/);
  assert.match(ui, /if \(!accounts\.length\) \{[\s\S]*?connectFeature\.connect\(\)/);
  assert.match(ui, /var accountsAfterSign = Array\.isArray\(wallet\.accounts\) \? wallet\.accounts\.slice\(\) : \[\]/);
  assert.match(ui, /walletEvents\.on\("change"/);
  assert.match(ui, /walletChangedWhileSigning/);
  assert.match(ui, /chain: "sui:mainnet"/);
  assert.match(ui, /WALLET_AUTH_ADAPTERS_READY = Object\.freeze\(\{[\s\S]*?sui: true/);
  assert.match(ui, /primaryWallet\.chainNamespace === "sui" \? "Sui mainnet"/);
  assert.doesNotMatch(ui, /signAndExecuteTransaction|signTransaction\(/);
});

test("Sui account sign-in never treats a connection as authentication or transaction authorization", () => {
  const start = ui.indexOf("async function authenticateWithSuiWallet");
  const end = ui.indexOf("function bitcoinAddressFormat", start);
  assert.ok(start >= 0 && end > start);
  const flow = ui.slice(start, end);
  assert.match(flow, /\/api\/account\/primary-wallet\/sui\/options/);
  assert.match(flow, /\/api\/account\/primary-wallet\/sui\/verify/);
  assert.match(flow, /transactionAuthorized/);
  assert.match(flow, /This is an off-chain signature only/);
  assert.match(flow, /signedMessageBytes: signed\.bytes/);
});
