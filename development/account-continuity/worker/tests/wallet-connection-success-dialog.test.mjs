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

test("Connected wallets keeps only current runtime connections and stores no wallet history", () => {
  const itemStart = ui.indexOf("function walletSessionItemMarkup(wallet)");
  const itemEnd = ui.indexOf("\n  function walletSessionListMarkup()", itemStart);
  assert.ok(itemStart >= 0 && itemEnd > itemStart);
  const itemMarkup = ui.slice(itemStart, itemEnd);
  assert.match(itemMarkup, /<div class="wallet-session-item/);
  assert.doesNotMatch(itemMarkup, /<button|data-wallet-session-id/);
  assert.match(ui, /async function readCurrentWalletConnections\(entry\)/);
  assert.match(ui, /walletOnlyConnections = currentConnections/);
  assert.match(ui, /No wallets currently connected/);
  assert.doesNotMatch(ui, /hydrateWalletSessionConnections|persistWalletSessionConnections/);
  assert.doesNotMatch(ui, /sessionStorage\.(?:getItem|setItem)\(["']astrocrown\.wallet-session\./);
  assert.doesNotMatch(ui, /connectionStatus|currentStatusVerified/);
  assert.doesNotMatch(ui, /Previously connected|selectWalletOnlyConnection|data-wallet-session-id/);
});

test("Connected wallet state is rebuilt from passive provider reads only", () => {
  const passiveStart = ui.indexOf("async function readCurrentWalletConnections(entry)");
  const passiveEnd = ui.indexOf("\n  function refreshWalletSessionStatusFromProviderEvent()", passiveStart);
  assert.ok(passiveStart >= 0 && passiveEnd > passiveStart);
  const passiveCheck = ui.slice(passiveStart, passiveEnd);
  assert.match(passiveCheck, /method: "eth_accounts"/);
  assert.match(passiveCheck, /method: "eth_chainId"/);
  assert.match(passiveCheck, /getAccounts\(\)/);
  assert.match(passiveCheck, /getChain\(\)/);
  assert.doesNotMatch(passiveCheck, /eth_requestAccounts|requestAccounts|wallet_connect|personal_sign|signMessage/);
  assert.match(ui, /walletSessionStatusListenerSources/);
  assert.match(ui, /refreshCurrentWalletConnections\(\)/);
  assert.match(css, /wallet-session-item \{/);
  assert.match(css, /cursor:default/);
});

test("the Wallet popup starts empty and repopulates only after a fresh provider scan", () => {
  const renderStart = ui.indexOf("function renderWalletOnly()");
  const renderEnd = ui.indexOf("\n  async function refreshBrowserRecognition()", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart);
  const render = ui.slice(renderStart, renderEnd);
  assert.match(render, /walletOnlyConnections = \[\]/);
  assert.match(render, /walletSessionStatusRefreshId \+= 1/);
  assert.match(render, /refreshWalletProviderChoices\(\)/);
  assert.match(ui, /Connected · Active/);
  assert.match(ui, /id="wallet-session-count" aria-live="polite"/);
});

test("provider disconnection clears the runtime selection and notifies wallet consumers", () => {
  const start = ui.indexOf("function dispatchWalletSessionSelection(wallet)");
  const end = ui.indexOf("\n  function refreshWalletDuplicateChoiceStates()", start);
  assert.ok(start >= 0 && end > start);
  const dispatch = ui.slice(start, end);
  assert.match(dispatch, /wallet: wallet \?/);
  assert.match(dispatch, /: null/);
  assert.match(dispatch, /activeWalletOnlyConnectionId = wallet \?/);
  assert.match(dispatch, /astrocrown:wallet-session-changed/);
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
