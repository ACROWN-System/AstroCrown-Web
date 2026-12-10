import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const css = await readFile(new URL("../../prototype/account-prototype.css", import.meta.url), "utf8");

test("wallet-only connection confirmation appears only after the provider and consent path succeeds", () => {
  const start = ui.indexOf("async function connectWalletOnlyFromCurrentSelection()");
  const end = ui.indexOf("\n  async function selectWalletOnlyConnection(", start);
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
