import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../site-header.mjs", import.meta.url), "utf8");
const tokenPage = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("Token Studio reuses the shared Account runtime and canonical header controls", () => {
  for (const id of [
    "header-mode",
    "open-account-dialog",
    "account-menu",
    "wallet-connect-trigger",
    "wallet-menu",
    "account-session-warning",
    "account-session-countdown",
    "account-dialog",
    "account-dashboard-content",
    "account-settings-content",
  ]) assert.match(tokenPage, new RegExp('id="' + id + '"'));
  assert.match(tokenPage, /class="site-header"/);
  assert.match(tokenPage, /account-continuity\/prototype\/account-ui\.js/);
  assert.match(tokenPage, /account-continuity\/prototype\/admin-wallet-ui\.js/);
  assert.match(tokenPage, /page-status-notice\.js/);
  assert.match(tokenPage, /id="main-content"/);
});

test("navigation dropdowns and Wallet button use the existing Account event contract", () => {
  assert.match(source, /data-menu/);
  assert.match(source, /astrocrown:open-wallet-dialog/);
  assert.match(source, /astrocrown:header-wallet-connect/);
  assert.match(source, /Escape/);
  assert.match(source, /aria-expanded/);
  assert.doesNotMatch(source, /standard:connect|standard:disconnect|signTransaction|eth_requestAccounts/);
});
