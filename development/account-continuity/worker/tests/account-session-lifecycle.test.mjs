import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workerUrl = new URL("../src/index.js", import.meta.url);
const migrationUrl = new URL("../migrations/0014_account-session-lifecycle.sql", import.meta.url);
const uiUrl = new URL("../../prototype/account-ui.js", import.meta.url);
const homepageUrl = new URL("../../../index.html", import.meta.url);
const cssUrl = new URL("../../prototype/account-prototype.css", import.meta.url);

test("session lifecycle migration backfills server-observed activity without extending existing sessions", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /ALTER TABLE auth_sessions[\s\S]*ADD COLUMN last_activity_at INTEGER NOT NULL DEFAULT 0/);
  assert.match(migration, /SET last_activity_at = created_at[\s\S]*WHERE last_activity_at = 0/);
  assert.match(migration, /CREATE INDEX IF NOT EXISTS auth_sessions_activity_expiry_idx/);
  assert.doesNotMatch(migration, /UPDATE auth_sessions[\s\S]*SET expires_at/i);
});

test("account sessions enforce a 60-minute idle limit and 4h30 absolute ceiling", async () => {
  const worker = await readFile(workerUrl, "utf8");
  assert.match(worker, /const SESSION_SECONDS = 4 \* 60 \* 60 \+ 30 \* 60/);
  assert.match(worker, /const SESSION_IDLE_SECONDS = 60 \* 60/);
  assert.match(worker, /const SESSION_ACTIVITY_WRITE_INTERVAL_SECONDS = 5 \* 60/);
  assert.match(worker, /Max-Age=\" \+ SESSION_SECONDS/);

  const activeStart = worker.indexOf("async function activeAccount(db, request)");
  const activeEnd = worker.indexOf("\nasync function summary", activeStart);
  assert.ok(activeStart >= 0 && activeEnd > activeStart, "activeAccount function must exist");
  const active = worker.slice(activeStart, activeEnd);
  assert.match(active, /s\.expires_at > \? AND COALESCE\(NULLIF\(s\.last_activity_at, 0\), s\.created_at\) > \?/);
  assert.match(active, /UPDATE auth_sessions SET last_activity_at = created_at/);
  assert.match(active, /WHERE token_hash = \? AND last_activity_at = 0 AND expires_at > \? AND created_at > \?/);
  assert.match(active, /COALESCE\(NULLIF\(s\.last_activity_at, 0\), s\.created_at\)/);
  assert.match(active, /UPDATE auth_sessions SET last_activity_at = \?/);
  assert.match(active, /last_activity_at <= \?/);
  assert.doesNotMatch(active, /UPDATE auth_sessions SET expires_at/);
  assert.match(active, /DELETE FROM auth_sessions WHERE token_hash = \? AND \(expires_at <= \? OR COALESCE\(NULLIF\(last_activity_at, 0\), created_at\) <= \?\)/);

  const inserts = worker.match(/INSERT INTO auth_sessions\(token_hash,account_id,session_ref,created_at,expires_at,last_activity_at\) VALUES\(\?,\?,\?,\?,\?,\?\)/g) || [];
  assert.equal(inserts.length, 2, "new account creation and sign-in must initialize activity time");

  const summaryStart = worker.indexOf("async function summary(db, account)");
  const summaryEnd = worker.indexOf("\nfunction validateAdminReason", summaryStart);
  const summary = worker.slice(summaryStart, summaryEnd);
  assert.match(summary, /sessionIdleExpiresAt: new Date\(\(Number\(account\.last_activity_at \|\| account\.created_at \|\| now\) \+ SESSION_IDLE_SECONDS\)/);
  assert.match(summary, /sessionIdleTimeoutSeconds: SESSION_IDLE_SECONDS/);
  assert.match(summary, /sessionAbsoluteLifetimeSeconds: SESSION_SECONDS/);
  assert.match(summary, /COALESCE\(NULLIF\(last_activity_at, 0\), created_at\) > \?/);
});

test("Personal Profile explains the absolute session ceiling and earlier inactivity expiry", async () => {
  const ui = await readFile(uiUrl, "utf8");
  assert.match(ui, /Your account session has an absolute expiry/);
  assert.match(ui, /absoluteHours = Math.floor\(absoluteLifetimeSeconds \/ 3600\)/);
  assert.match(ui, /absoluteMinutes = Math.round\(\(absoluteLifetimeSeconds % 3600\) \/ 60\)/);
  assert.match(ui, /idleTimeoutMinutes/);
  assert.match(ui, /minutes without an authenticated account request/);
  assert.match(ui, /Successful account requests refresh that inactivity window but never extend the absolute limit/);
  assert.match(ui, /sign in again/);
  assert.doesNotMatch(ui, /displayed 30-minute sign-in window/);
});


test("global session warning uses server deadlines and the approved low-opacity visual treatment", async () => {
  const [ui, homepage, css] = await Promise.all([
    readFile(uiUrl, "utf8"),
    readFile(homepageUrl, "utf8"),
    readFile(cssUrl, "utf8"),
  ]);

  assert.match(homepage, /id="account-session-indicator"/);
  assert.match(homepage, /id="account-session-countdown"/);
  assert.match(homepage, /id="account-session-continue"/);
  assert.match(homepage, /id="account-session-overlay"/);
  assert.match(homepage, /id="account-session-border"/);

  assert.match(ui, /Date\.parse\(accountState\.sessionIdleExpiresAt/);
  assert.match(ui, /Math\.min\(idleExpiry, absoluteExpiry\)/);
  assert.match(ui, /remaining <= 900/);
  assert.match(ui, /remaining <= 300/);
  assert.match(ui, /0\.018/);
  assert.match(ui, /GET \/status records authenticated activity/);
  assert.match(ui, /TODO\(protected-operation-continuity\)/);

  assert.match(css, /pointer-events:none/);
  assert.match(css, /account-session-border-pulse/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
