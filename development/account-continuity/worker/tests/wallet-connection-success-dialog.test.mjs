import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const css = await readFile(new URL("../../prototype/account-prototype.css", import.meta.url), "utf8");

test("wallet-only connection confirmation appears only after the provider and consent path succeeds", () => {
  const start = ui.indexOf("async function connectWalletOnlyFromCurrentSelection()");
  const end = ui.indexOf("\n  function walletSessionCountLabel()", start);
  assert.ok(start >= 0 && end > start, "wallet-only connect handler must exist");
  const connect = ui.slice(start, end);

  assert.match(connect, /authenticateWithPrimaryWallet\(false, \"\", null, true\)/);
  assert.match(connect, /connected\.connected !== true/);
  assert.match(connect, /await walletNetworkForEntry\(entry\)/);
  assert.match(connect, /await recordWalletOnlyAgreement\(wallet\)/);
  assert.ok(
    connect.indexOf("await recordWalletOnlyAgreement(wallet)") <
      connect.indexOf("dispatchWalletSessionSelection(wallet)"),
    "consent must be confirmed before the session connection is selected",
  );
  assert.ok(
    connect.indexOf("dispatchWalletSessionSelection(wallet)") <
      connect.indexOf("showWalletConnectionSuccessDialog(wallet)"),
    "the confirmation must follow the successful session update",
  );
  assert.match(connect, /showWalletConnectionSuccessDialog\(wallet\)/);
});

test("wallet connection result dialog clearly states wallet-only limits and celebrates success", () => {
  assert.match(ui, /function showWalletConnectionSuccessDialog\(wallet\)/);
  assert.match(ui, /showAccountResultDialog\(\"wallet-success\", \"Wallet connected successfully\"/);
  assert.match(ui, /no AstroCrown account was created or linked, and no transaction or spending permission was authorized/i);
  assert.match(ui, /account-result-confetti-piece/);
  assert.match(ui, /accountResultDialog\.dataset\.kind !== \"error\"/);
});

test("wallet connection success animation uses green confirmation and respects reduced-motion preferences", () => {
  assert.match(css, /account-result-dialog\[data-kind=\"wallet-success\"\]/);
  assert.match(css, /#9cf0bd/i);
  assert.match(css, /@keyframes astro-wallet-confetti-burst/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /animation:none!important/);
});

test("selecting a multi-address Wallet-only address does not bypass the explicit Connect action", () => {
  const start = ui.indexOf('content.addEventListener("change", function (event)');
  const end = ui.indexOf('content.addEventListener("click", async function (event)', start);
  assert.ok(start >= 0 && end > start);
  const handler = ui.slice(start, end);
  const walletBranch = handler.slice(handler.indexOf('mode === "wallet" && selectedWalletAddress'));
  assert.match(walletBranch, /refreshWalletOnlyConnectAction\(\)/);
  assert.match(walletBranch, /Address selected\. Choose Connect to continue/);
  assert.doesNotMatch(walletBranch, /connectWalletOnlyFromCurrentSelection/);
});

test("wallet connection failures show a plain-language explanation and expandable original diagnostics", () => {
  assert.match(ui, /function walletConnectionFailurePresentation\(error\)/);
  assert.match(ui, /function showWalletConnectionFailureDialog\(error\)/);
  assert.match(ui, /showWalletConnectionFailureDialog\(error\)/);
  assert.match(ui, /The connection request was cancelled or declined in your wallet/);
  assert.match(ui, /Your wallet already has a request waiting for a response/);
  assert.match(ui, /Your wallet did not give AstroCrown access to the public wallet address/);
  assert.match(ui, /AstroCrown could not reach its account service/);
  assert.match(ui, /Your wallet returned its public address, but AstroCrown could not confirm the required wallet-only agreement record/);
  assert.match(ui, /Technical details/);
  assert.match(ui, /technicalCopy\.textContent = typeof technicalDetails === "string" \? technicalDetails : ""/);
  assert.match(ui, /technicalPanel\.hidden = !\(typeof technicalDetails === "string" && technicalDetails\.trim\(\)\)/);
  assert.match(ui, /serviceError\.httpStatus = response\.status/);
  assert.match(ui, /Provider\/server code: /);
  assert.doesNotMatch(ui, /technicalCopy\.innerHTML/);
});

test("an incomplete multi-address selection is not misreported as a failed connection", () => {
  const start = ui.indexOf("async function connectWalletOnlyFromCurrentSelection()");
  const end = ui.indexOf("\n  function walletSessionCountLabel()", start);
  assert.ok(start >= 0 && end > start);
  const connect = ui.slice(start, end);
  assert.match(connect, /if \(!connected \|\| connected\.connected !== true\) return;/);
  const beforeCatch = connect.slice(0, connect.indexOf("} catch (error)"));
  assert.doesNotMatch(beforeCatch, /showWalletConnectionFailureDialog/);
});

test("Connected wallets contains only positively reverified runtime connections", () => {
  const itemStart = ui.indexOf("function walletSessionItemMarkup(wallet)");
  const itemEnd = ui.indexOf("\n  function walletSessionListMarkup()", itemStart);
  assert.ok(itemStart >= 0 && itemEnd > itemStart);
  const itemMarkup = ui.slice(itemStart, itemEnd);
  assert.match(itemMarkup, /<div class="wallet-session-item/);
  assert.doesNotMatch(itemMarkup, /<button|data-wallet-session-id/);
  assert.match(ui, /function passiveWalletSessionConnectionStatus\(wallet\)/);
  assert.match(ui, /walletOnlyConnections = snapshots\.filter/);
  assert.match(ui, /No wallets currently connected/);
  assert.match(ui, /Checking current wallet connections/);
  assert.doesNotMatch(ui, /hydrateWalletSessionConnections|persistWalletSessionConnections|readCurrentWalletConnections/);
  assert.doesNotMatch(ui, /sessionStorage\.setItem\(["']astrocrown\.wallet-session\./);
  assert.match(ui, /sessionStorage\.getItem\(["']astrocrown\.wallet-session\.v2["']\)/);
  assert.match(ui, /localStorage\.getItem\(walletSessionRecordStorageKey\)/);
  assert.match(ui, /localStorage\.setItem\(walletSessionRecordStorageKey/);
  assert.doesNotMatch(ui, /connectionStatus|currentStatusVerified/);
  assert.doesNotMatch(ui, /Previously connected|selectWalletOnlyConnection|data-wallet-session-id/);
});

test("recording a connection merges the latest browser-persistent records from other tabs", () => {
  const start = ui.indexOf("function rememberWalletSessionConnection(wallet)");
  const end = ui.indexOf("  walletSessionRecords = loadWalletSessionRecords();", start);
  assert.ok(start >= 0 && end > start);
  const remember = ui.slice(start, end);
  assert.ok(remember.includes("var latestRecords = loadWalletSessionRecords();"));
  assert.ok(remember.includes("var mergedRecords = latestRecords.slice();"));
  assert.ok(remember.includes("var alreadyPresent = mergedRecords.some(function (candidate)"));
  assert.ok(remember.includes("candidate.family === existing.family && candidate.providerKey === existing.providerKey"));
  assert.ok(remember.includes("walletSessionRecords = mergedRecords.filter"));
  assert.ok(
    remember.indexOf("loadWalletSessionRecords()") < remember.indexOf("persistWalletSessionRecords()"),
    "the latest records must be read and merged before writing",
  );
});

test("successful Wallet connection constructs only a temporary provider-address-network record", () => {
  assert.match(ui, /function createWalletSessionConnection\(entry, address, chainNamespace, chainReference\)/);
  assert.match(ui, /createWalletSessionConnection\(\s*entry, connected\.address, network\.chainNamespace, network\.chainReference\s*\)/);
  const start = ui.indexOf("function createWalletSessionConnection(entry, address, chainNamespace, chainReference)");
  const end = ui.indexOf("\n  function loadWalletSessionRecords()", start);
  assert.ok(start >= 0 && end > start);
  const factory = ui.slice(start, end);
  assert.match(factory, /providerId: entry\.id/);
  assert.match(factory, /providerKey: providerKey/);
  assert.match(factory, /address: address/);
  assert.match(factory, /chainNamespace: chainNamespace/);
  assert.match(factory, /chainReference: chainReference/);
  assert.doesNotMatch(factory, /connectedAt|sessionStorage|localStorage/);
});

test("Wallet button rechecks the exact provider, address and network after consent before adding runtime state", () => {
  const providerLookupStart = ui.indexOf("function walletProviderForSessionWallet(wallet)");
  const providerLookupEnd = ui.indexOf("\n  async function passiveWalletSessionConnectionStatus(wallet)", providerLookupStart);
  assert.ok(providerLookupStart >= 0 && providerLookupEnd > providerLookupStart);
  const lookup = ui.slice(providerLookupStart, providerLookupEnd);
  assert.match(lookup, /entry\.id === wallet\.providerId/);
  const connectStart = ui.indexOf("async function connectWalletOnlyFromCurrentSelection()");
  const connectEnd = ui.indexOf("\n  function walletSessionCountLabel()", connectStart);
  assert.ok(connectStart >= 0 && connectEnd > connectStart);
  const connect = ui.slice(connectStart, connectEnd);
  const consentIndex = connect.indexOf("await recordWalletOnlyAgreement(wallet)");
  const verifyIndex = connect.indexOf("var postConsentStatus =");
  const addIndex = connect.indexOf("walletOnlyConnections.unshift(wallet)");
  assert.ok(consentIndex >= 0 && verifyIndex > consentIndex && addIndex > verifyIndex);
  assert.match(connect, /await passiveWalletSessionConnectionStatus\(wallet\)/);
  assert.match(connect, /entry\.kind === "leather"/);
  assert.match(connect, /entry\.bitcoinNetwork === "mainnet"/);
  assert.match(connect, /entry\.bitcoinAccounts\.some\(function \(account\) \{ return account\.address === wallet\.address; \}\)/);
  assert.match(connect, /wallet\.chainNamespace === "bip122"/);
  assert.match(connect, /WALLET_CONNECTION_CHANGED/);
});

test("wallet connection refresh restores browser-persistent connections with passive provider reads", () => {
  const start = ui.indexOf("async function refreshWalletSessionConnectionStatuses()");
  const end = ui.indexOf("\n  function detectedWalletCardMarkup(entry)", start);
  assert.ok(start >= 0 && end > start);
  const refresh = ui.slice(start, end);
  assert.match(refresh, /var snapshots = walletSessionRecords\.slice\(\)/);
  assert.match(refresh, /passiveWalletSessionConnectionStatus\(wallet\)/);
  assert.match(refresh, /walletOnlyConnections = snapshots\.filter/);
  assert.match(refresh, /Keep the browser-persistent identity record/);
  assert.doesNotMatch(refresh, /eth_requestAccounts|requestAccounts|wallet_connect|personal_sign|signMessage/);
  assert.match(ui, /walletSessionRecordStorageKey = "astrocrown\.wallet-session\.v3"/);
  assert.match(ui, /function loadWalletSessionRecords\(\)/);
  assert.match(ui, /function persistWalletSessionRecords\(\)/);
  assert.match(ui, /function rememberWalletSessionConnection\(wallet\)/);
  assert.match(ui, /rememberWalletSessionConnection\(wallet\)/);
  const passiveStart = ui.indexOf("async function passiveWalletSessionConnectionStatus(wallet)");
  const passiveEnd = ui.indexOf("\n  function refreshWalletSessionStatusFromProviderEvent()", passiveStart);
  assert.ok(passiveStart >= 0 && passiveEnd > passiveStart);
  const passive = ui.slice(passiveStart, passiveEnd);
  assert.match(passive, /method: "eth_accounts"/);
  assert.match(passive, /method: "eth_chainId"/);
  assert.match(passive, /getAccounts\(\)/);
  assert.match(passive, /getChain\(\)/);
  assert.doesNotMatch(passive, /eth_requestAccounts|requestAccounts|wallet_connect|personal_sign|signMessage/);
});

test("the Wallet popup rechecks browser-persistent connections and hides rows while checking", () => {
  const renderStart = ui.indexOf("function renderWalletOnly()");
  const renderEnd = ui.indexOf("\n  async function refreshBrowserRecognition()", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart);
  const render = ui.slice(renderStart, renderEnd);
  assert.match(render, /walletSessionStatusChecking = true/);
  assert.doesNotMatch(render, /walletOnlyConnections = \[\]/);
  assert.match(render, /refreshWalletProviderChoices\(\)/);
  assert.match(ui, /wallet-session-live-indicator/);
  assert.match(ui, /Connected · Active/);
});

test("provider disconnection clears the runtime selection and notifies wallet consumers", () => {
  const start = ui.indexOf("function dispatchWalletSessionSelection(wallet)");
  const end = ui.indexOf("\n  function refreshWalletDuplicateChoiceStates()", start);
  assert.ok(start >= 0 && end > start);
  const dispatch = ui.slice(start, end);
  assert.match(dispatch, /wallet: wallet \?/);
  assert.match(dispatch, /: null/);
  assert.match(dispatch, /activeWalletOnlyConnectionId = wallet \?/);
  assert.match(dispatch, /selectedWalletAddress = ""/);
  assert.match(dispatch, /selectedWalletProviderId = ""/);
  assert.match(dispatch, /accountSelect\.innerHTML = .*Connect your wallet first/);
  assert.match(dispatch, /accountLabel\.hidden = true/);
  assert.match(dispatch, /astrocrown:wallet-browser-connection-changed/);
  assert.match(dispatch, /connectionScope: "browser-session"/);
  assert.match(dispatch, /durableAuthorizationsChanged: false/);
});

test("Add wallet disables only provider-family choices already connected in this browser session", () => {
  assert.match(ui, /function walletProviderAlreadyConnected\(entry\)/);
  assert.match(ui, /var selected = selectedWalletProviderId === entry\.id/);
  assert.match(ui, /var selected = selectedWalletProviderId === adapter\.id/);
  assert.match(ui, /aria-pressed="' \+ \(selected \? "true" : "false"\)/);
  assert.match(ui, /function refreshWalletDuplicateChoiceStates\(\)/);
  assert.match(ui, /refreshWalletDuplicateChoiceStates\(\)/);
  assert.match(ui, /element\.dataset\.walletAlreadyConnected === "true"/);
  assert.match(ui, /account-wallet-adapter-status">Already connected/);
  assert.match(ui, /if \(mode !== "wallet" \|\| !entry\) return false/);
  assert.match(ui, /wallet\.family !== entry\.family/);
  assert.match(ui, /wallet\.providerKey === candidateIdentity/);
  assert.match(ui, /data-wallet-already-connected="true" disabled aria-disabled="true"/);
  assert.match(ui, /alreadyConnectedCount === entries\.length/);
  assert.match(ui, /This wallet provider already has an active connection in this browser session/);
  assert.match(ui, /button\.disabled \|\| button\.dataset\.walletAlreadyConnected === "true"/);
  assert.match(css, /account-wallet-adapter-button\.is-already-connected/);
  assert.match(css, /account-wallet-adapter-status/);
  assert.match(css, /account-wallet-detected-card\.is-already-connected/);
  assert.match(css, /stroke='%23d32f3f'/);
  assert.match(css, /cursor:not-allowed/);
});
