import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/0009_recognized-browser-devices.sql", import.meta.url), "utf8");
const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");

test("remembered-browser token is opt-in, opaque and stored only as a hash", () => {
  assert.ok(worker.includes('BROWSER_RECOGNITION_COOKIE = "acrown_browser_recognition"'));
  assert.ok(worker.includes("HttpOnly; SameSite=Strict"));
  assert.ok(worker.includes("const tokenHash = await hashText(token)"));
  assert.ok(migration.includes("token_hash TEXT NOT NULL"));
  assert.ok(migration.includes("UNIQUE (account_id, token_hash)"));
  assert.ok(migration.includes("wallet_provider_hint TEXT NOT NULL DEFAULT"));
  assert.ok(!["user_agent TEXT", "ip_address TEXT", "fingerprint TEXT", "private_key TEXT", "seed_phrase TEXT"].some((column) => migration.toLowerCase().includes(column)));
});

test("browser recognition is not consulted by the account-session authentication gate", () => {
  const start = worker.indexOf("async function activeAccount(db, request)");
  const end = worker.indexOf("\nasync function summary", start);
  const authGate = worker.slice(start, end);
  assert.ok(authGate.includes("Only a server session created"));
  assert.ok(authGate.includes("sessionCookieToken(request)"));
  assert.ok(authGate.includes("sessionTokenHash(request, token)"));
  assert.ok(!authGate.includes("BROWSER_RECOGNITION_COOKIE"));
  assert.ok(worker.includes("verifyEvmPersonalSignature(payload.message, payload.signature, address)"));
});

test("pre-login recognition reveals no account identifier and reports only a generic remembered-browser signal", () => {
  const start = worker.indexOf("async function browserRecognitionStatus");
  const end = worker.indexOf("\nasync function enableBrowserRecognition", start);
  const status = worker.slice(start, end);
  assert.ok(status.includes("recognized: Boolean(anyRecord)"));
  assert.ok(status.includes("recognizedForAccount: Boolean(accountRecord)"));
  assert.ok(status.includes("accountRows.results || []).length === 1"), "A preferred wallet is only disclosed as a hint when this browser maps to one account.");
  assert.ok(!status.includes("account_identifier"));
  assert.ok(!status.includes("address"));
  assert.ok(ui.includes("This browser has been used with AstroCrown before"));
  assert.ok(ui.includes("Connect your permanent owner wallet to continue"));
  assert.ok(ui.includes("Previously used on this browser"));
  assert.ok(ui.includes("sort(function (left, right)"));
  assert.ok(ui.includes("walletProviderHint:"));
});

test("remembering a browser requires an authenticated account and explicit opt-in; revocation is account-scoped", () => {
  const start = worker.indexOf("async function enableBrowserRecognition");
  const end = worker.indexOf("\nasync function diagnostics", start);
  const implementation = worker.slice(start, end);
  assert.ok(implementation.includes("payload.remember !== true"));
  assert.ok(implementation.includes("activeAccount(db, request)"));
  assert.ok(implementation.includes("browser-recognition-enable"));
  assert.ok(implementation.includes("browser-recognition-revoke"));
  assert.ok(implementation.includes("ON CONFLICT(account_id,token_hash)"));
  assert.ok(implementation.includes("WHERE account_id = ? AND token_hash = ? AND revoked_at IS NULL"));
  assert.ok(ui.includes("account-browser-recognition-enable"));
  assert.ok(ui.includes("account-browser-recognition-revoke"));
  assert.ok(ui.includes("fresh message with your permanent owner wallet every time you log in"));
});
