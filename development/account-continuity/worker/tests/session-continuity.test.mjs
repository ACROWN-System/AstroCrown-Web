import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const css = await readFile(new URL("../../prototype/account-prototype.css", import.meta.url), "utf8");
const html = await readFile(new URL("../../../index.html", import.meta.url), "utf8");
const browserQualification = await readFile(new URL("../scripts/test-account-browser-qualification.py", import.meta.url), "utf8");


test("private Profile & identity settings omit the Return to Dashboard control", () => {
  assert.match(html, /id="account-settings-title"/);
  assert.doesNotMatch(html, /id="account-settings-return-dashboard"/);
});

test("browser qualification returns from private settings through the account menu", () => {
  assert.doesNotMatch(browserQualification, /account-settings-return-dashboard/);
  assert.match(browserQualification, /data-account-menu-action="profile"/);
});

test("ordinary account-session continuation extends only a live server session", () => {
  assert.match(worker, /const SESSION_SECONDS = 1800/);
  assert.match(worker, /const SESSION_WARNING_SECONDS = 15 \* 60/);
  assert.match(worker, /remainingSeconds > SESSION_WARNING_SECONDS \+ 5/);
  assert.match(worker, /await db\.batch\(\[/);
  assert.match(worker, /async function continueAccountSession\(db, env, request, payload, config\)/);
  assert.match(worker, /if \(!account\) throw fail\(401, "Your account session has ended/);
  assert.match(worker, /rateLimit\(db, env, request, "account-session-continue", account\.account_id, 4, 300\)/);
  assert.match(worker, /UPDATE auth_sessions SET expires_at = \? WHERE token_hash = \? AND account_id = \? AND expires_at > \?/);
  assert.match(worker, /account_session_continued/);
  assert.match(worker, /INSERT INTO auth_security_audit[\s\S]*?WHERE EXISTS/);
  assert.match(worker, /"Set-Cookie": sessionCookie\(token, new URL\(config\.origin\), workspaceIdForRequest\(request\)\)/);
  assert.match(worker, /url\.pathname === "\/api\/account\/session\/continue"/);
  assert.match(worker, /sessionExpiresAt: new Date\(Number\(account\.expires_at\) \* 1000\)\.toISOString\(\)/);
  assert.match(worker, /serverTime: new Date\(now \* 1000\)\.toISOString\(\)/);
});

test("the visible session warning is driven by server expiry, not the administrator step-up expiry", () => {
  assert.match(ui, /requestJson\("\/api\/account\/session\/continue", \{\}\)/);
  assert.match(ui, /accountState\.sessionExpiresAt/);
  assert.match(ui, /accountState\.serverTime/);
  assert.match(ui, /15 \* 60 \* 1000/);
  assert.match(ui, /sessionWarningRenewing/);
  assert.match(ui, /sessionWarningExpired/);
  assert.match(ui, /Sign in again/);
  const warningStart = ui.indexOf("function syncSessionWarning()");
  const warningEnd = ui.indexOf("\n  function ", warningStart + 1);
  const warningFunction = ui.slice(warningStart, warningEnd);
  assert.ok(warningStart >= 0 && warningEnd > warningStart);
  assert.match(warningFunction, /accountState\.sessionExpiresAt/);
  assert.doesNotMatch(warningFunction, /adminSessionExpiresAt/);
  assert.match(warningFunction, /continueButton\.textContent = "Sign in again"/);
  assert.match(warningFunction, /sessionWarningExpired = false/);
  assert.match(warningFunction, /feedback\.textContent === "Sign in to restore your account session\."/);
  assert.match(warningFunction, /feedback\.textContent = ""/);
});

test("session warning uses the site palette and escalates green, yellow, then red", () => {
  const warningStart = ui.indexOf("function syncSessionWarning()");
  const warningEnd = ui.indexOf("\n  function ", warningStart + 1);
  const warningFunction = ui.slice(warningStart, warningEnd);
  assert.match(warningFunction, /countdown\.dataset\.state = warning\.dataset\.state/);
  assert.match(warningFunction, /continueButton\.dataset\.state = isCritical \? "critical" : "warning"/);
  assert.match(warningFunction, /var criticalWindowMs = 5 \* 60 \* 1000/);
  assert.match(warningFunction, /var borderAlpha = isCritical/);
  assert.match(warningFunction, /var panelAlpha = isCritical/);
  assert.match(warningFunction, /var overlayAlpha = isCritical/);
  assert.match(css, /\.account-session-warning-label \{[\s\S]*?color:var\(--ink,#f2f5fb\)/);
  assert.match(css, /\.account-session-countdown \{[\s\S]*?color:var\(--green,#20c878\)/);
  assert.match(css, /\.account-session-countdown\[data-state="warning"\][\s\S]*?color:var\(--warning,#ffd24a\)/);
  assert.match(css, /\.account-session-countdown\[data-state="critical"\][\s\S]*?color:var\(--red,#e5484d\)/);
  assert.match(css, /\.account-session-continue\[data-state="critical"\][\s\S]*?color:var\(--red,#e5484d\)/);
  assert.doesNotMatch(css, /--session-warning-border-alpha/);
  assert.match(css, /\.site-header \.account-session-warning[\s\S]*?border:1px solid transparent/);
  assert.match(css, /html::after[\s\S]*?border:2px solid transparent[\s\S]*?outline:3px solid rgba\(229,72,77,var\(--session-warning-viewport-border-alpha,0\)\)[\s\S]*?outline-offset:-2px/);
  assert.match(css, /transition:outline-color \.45s ease/);
  assert.match(css, /\.site-header \.account-session-warning[\s\S]*?right:clamp\(14px,1\.5vw,23px\)[\s\S]*?width:max-content[\s\S]*?max-width:min\(320px,calc\(100vw - 28px\)\)/);
  assert.match(css, /body:has\(\.site-header \.account-session-continue:not\(\[hidden\]\)\) \.info-bar-wrap[\s\S]*?margin-top:50px/);
  assert.match(css, /body:has\(\.site-header \.account-session-warning-feedback:not\(:empty\)\) \.info-bar-wrap[\s\S]*?margin-top:64px/);
  assert.match(css, /animation:astro-session-viewport-breathe 6s ease-in-out infinite/);
  assert.match(css, /@keyframes astro-session-viewport-breathe[\s\S]*?opacity: \.78[\s\S]*?opacity: 1/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?html::after \{ animation: none; \}/);
  assert.doesNotMatch(ui, /session-warning-border-alpha/);
  assert.match(css, /background-color \.9s linear/);
});

test("session warning is an overlaying child of the one sticky header and remains non-blocking", () => {
  const headerStart = html.indexOf('<header class="site-header">');
  const headerEnd = html.indexOf("</header>", headerStart);
  assert.ok(headerStart >= 0 && headerEnd > headerStart, "sticky header markup exists");
  const headerMarkup = html.slice(headerStart, headerEnd);
  assert.match(headerMarkup, /<section id="account-session-warning"/);
  assert.match(headerMarkup, /id="account-session-continue"/);
  assert.match(html, /id="account-session-warning-overlay"/);
  assert.match(css, /\.account-session-warning-overlay[\s\S]*?position:fixed/);
  assert.match(css, /\.account-session-warning-overlay[\s\S]*?pointer-events:none/);
  assert.match(css, /html::after\s*\{[\s\S]*?position:fixed[\s\S]*?inset:0;[\s\S]*?border:2px solid transparent[\s\S]*?outline:3px solid rgba\(229,72,77,var\(--session-warning-viewport-border-alpha,0\)\)[\s\S]*?outline-offset:-2px[\s\S]*?pointer-events:none[\s\S]*?animation:astro-session-viewport-breathe 6s ease-in-out infinite/);
  const warningStart = ui.indexOf("function syncSessionWarning()");
  const warningEnd = ui.indexOf("\n  function ", warningStart + 1);
  const warningFunction = ui.slice(warningStart, warningEnd);
  assert.match(warningFunction, /document\.documentElement\.style\.setProperty\("--session-warning-viewport-border-alpha", borderAlpha\.toFixed\(3\)\)/);
  assert.match(warningFunction, /document\.documentElement\.style\.setProperty\("--session-warning-viewport-border-alpha", "0\.72"\)/);
  assert.match(warningFunction, /document\.documentElement\.style\.removeProperty\("--session-warning-viewport-border-alpha"\)/);
  assert.match(css, /transition:border-color \.45s ease/);
  assert.match(css, /\.site-header \.account-session-warning[\s\S]*?position:absolute/);
  assert.match(css, /top:calc\(100% \+ 4px\)/);
  assert.match(css, /\.account-session-warning\[hidden\][\s\S]*?display:none!important/);
  assert.match(css, /@media \(max-width:560px\)/);
  const homepageStyleStart = html.indexOf("<style>");
  const homepageStyleEnd = html.indexOf("</style>", homepageStyleStart);
  assert.ok(homepageStyleStart >= 0 && homepageStyleEnd > homepageStyleStart, "homepage inline stylesheet exists");
  const homepageCss = html.slice(homepageStyleStart, homepageStyleEnd);
  assert.match(homepageCss, /\.account-session-warning-overlay[\s\S]*?background:rgba\(118,18,28,var\(--session-warning-alpha,0\)\)/);
  assert.match(homepageCss, /html::after\s*\{[\s\S]*?position:fixed[\s\S]*?inset:0;[\s\S]*?border:2px solid transparent[\s\S]*?outline:3px solid rgba\(229,72,77,var\(--session-warning-viewport-border-alpha,0\)\)[\s\S]*?outline-offset:-2px[\s\S]*?pointer-events:none[\s\S]*?animation:astro-session-viewport-breathe 6s ease-in-out infinite/);
  assert.match(homepageCss, /\.site-header \.account-session-warning[\s\S]*?position:absolute[\s\S]*?right:clamp\(14px,1\.5vw,23px\)[\s\S]*?width:max-content/);
  assert.match(homepageCss, /body:has\(\.site-header \.account-session-continue:not\(\[hidden\]\)\) \.info-bar-wrap[\s\S]*?margin-top:50px/);
  assert.match(homepageCss, /\.account-session-warning\[hidden\][\s\S]*?display:none!important/);
  assert.match(homepageCss, /@media \(max-width:820px\)/);
  assert.match(homepageCss, /@media \(max-width:560px\)/);
});

test("authenticated users see a green countdown for the full session and warning controls only in the final 15 minutes", () => {
  const warningStart = ui.indexOf("function syncSessionWarning()");
  const warningEnd = ui.indexOf("\n  function ", warningStart + 1);
  const warningFunction = ui.slice(warningStart, warningEnd);
  assert.ok(warningStart >= 0 && warningEnd > warningStart);
  assert.match(warningFunction, /var warningWindowMs = 15 \* 60 \* 1000/);
  assert.match(warningFunction, /var isInWarningWindow = remainingMs <= warningWindowMs/);
  assert.match(warningFunction, /warning\.hidden = false/);
  assert.match(warningFunction, /continueButton\.hidden = !isInWarningWindow/);
  assert.match(warningFunction, /"Session expires in"/);
  assert.match(warningFunction, /if \(!isInWarningWindow\)[\s\S]*?overlay\.classList\.remove\("is-active"\)/);
  assert.match(css, /\.account-session-countdown \{[\s\S]*?color:var\(--green,#20c878\)/);
  assert.match(html, /id="account-session-warning-label" class="account-session-warning-label">Session expires in/);
});
