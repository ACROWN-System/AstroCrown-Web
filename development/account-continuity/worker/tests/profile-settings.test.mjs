import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateProfileSettings } from "../src/index.js";

const validProfile = {
  publicHandle: "@Sylvain_2026",
  displayName: "  Sylvain Bradford  ",
  biography: "  Building useful things.\r\nInterested in technology.  ",
  profileRepresentation: "person",
};

test("private profile settings normalize a valid handle and display fields", () => {
  assert.deepEqual(validateProfileSettings(validProfile), {
    publicHandle: "sylvain_2026",
    displayName: "Sylvain Bradford",
    biography: "Building useful things.\nInterested in technology.",
    profileRepresentation: "person",
  });
});

test("public handle is optional and blank values are stored as null", () => {
  const result = validateProfileSettings({
    ...validProfile,
    publicHandle: "   ",
  });
  assert.equal(result.publicHandle, null);
});

test("handle validation rejects short, long, malformed and reserved handles", () => {
  for (const handle of ["ab", "a".repeat(25), "not a handle", "two.dots", "admin", "AstroCrown"]) {
    assert.throws(
      () => validateProfileSettings({ ...validProfile, publicHandle: handle }),
      error => error.status === 400,
      "expected invalid handle to be rejected: " + handle,
    );
  }
});

test("profile validation rejects unexpected fields and non-object payloads", () => {
  assert.throws(() => validateProfileSettings(null), error => error.status === 400);
  assert.throws(() => validateProfileSettings([]), error => error.status === 400);
  assert.throws(
    () => validateProfileSettings({ ...validProfile, publicProfilePublished: true }),
    error => error.status === 400,
  );
});

test("display name enforces length and rejects control characters", () => {
  assert.throws(
    () => validateProfileSettings({ ...validProfile, displayName: "x".repeat(51) }),
    error => error.status === 400,
  );
  assert.throws(
    () => validateProfileSettings({ ...validProfile, displayName: "Hello" + String.fromCharCode(1) }),
    error => error.status === 400,
  );
  assert.equal(
    validateProfileSettings({ ...validProfile, displayName: "  " }).displayName,
    "",
  );
});

test("biography permits line breaks but rejects overlong text and unsupported control characters", () => {
  assert.throws(
    () => validateProfileSettings({ ...validProfile, biography: "x".repeat(281) }),
    error => error.status === 400,
  );
  assert.throws(
    () => validateProfileSettings({ ...validProfile, biography: "Hello" + String.fromCharCode(2) }),
    error => error.status === 400,
  );
  assert.equal(
    validateProfileSettings({ ...validProfile, biography: "First\rSecond" }).biography,
    "First\nSecond",
  );
});

test("profile representation accepts only the supported self-description values", () => {
  for (const value of ["unspecified", "person", "organization", "bot", "ai_agent"]) {
    assert.equal(
      validateProfileSettings({ ...validProfile, profileRepresentation: value }).profileRepresentation,
      value,
    );
  }
  assert.throws(
    () => validateProfileSettings({ ...validProfile, profileRepresentation: "verified_human" }),
    error => error.status === 400,
  );
});

test("the migration stores profile presentation fields separately from account ownership", async () => {
  const migration = await readFile(
    new URL("../migrations/0013_private-profile-identity-settings.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /public_handle TEXT/);
  assert.match(migration, /display_name TEXT/);
  assert.match(migration, /biography TEXT/);
  assert.match(migration, /profile_representation TEXT/);
  assert.match(migration, /auth_accounts_public_handle_unique_idx/);
  assert.match(migration, /WHERE public_handle IS NOT NULL/);
  assert.doesNotMatch(migration, /primary_wallet|private_key|seed_phrase|session/i);
});

test("the authenticated Worker exposes profile settings only through the owner-account route", async () => {
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(worker, /url\.pathname === "\/api\/account\/profile-settings"/);
  assert.match(worker, /async function profileSettings\(db, request, payload\)/);
  assert.match(worker, /const hadSessionCookie = Boolean\(sessionCookieToken\(request\)\)/);
  assert.match(worker, /Your account session has expired or is no longer active/);
  assert.match(worker, /Your changes were not saved/);
  assert.match(worker, /UPDATE auth_accounts SET public_handle = \?, display_name = \?, biography = \?, profile_representation = \? WHERE account_id = \?/);
  assert.match(worker, /publicProfilePublished: false/);
});

test("Profile & identity is a private settings route and saving does not publish it", async () => {
  const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
  const homepage = await readFile(new URL("../../../index.html", import.meta.url), "utf8");
  assert.match(homepage, /id="account-settings-page"[^>]*hidden/);
  assert.match(homepage, /data-account-menu-action="settings">Personal Profile/);
  assert.match(homepage, /id="account-settings-title"[^>]*>Personal Profile/);
  assert.match(ui, /window\.location\.hash = "settings"/);
  assert.match(ui, /requestJson\("\/api\/account\/profile-settings", payload\)/);
  assert.match(ui, /Your account session has an absolute expiry at/);
  assert.match(ui, /Successful account requests refresh that inactivity window but never extend the absolute limit/);
  assert.match(ui, /sessionIdleTimeoutSeconds/);
  assert.match(ui, /sessionAbsoluteLifetimeSeconds/);
  assert.match(ui, /captureProfileSettingsDraft/);
  assert.match(ui, /accountProfileSettingsDraft = null/);
  assert.match(ui, /Saving these details does not publish a public profile/);
  assert.match(ui, /Saved\. Your profile has not been published\./);
  assert.doesNotMatch(homepage, /data-account-menu-action="publish"/);
});

test("unsaved profile drafts remain bound to their owner and clear after either sign-out path", async () => {
  const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");

  const captureStart = ui.indexOf("function captureProfileSettingsDraft()");
  const captureEnd = ui.indexOf("\\n  async function showAccountSettingsPage()", captureStart);
  assert.ok(captureStart >= 0 && captureEnd > captureStart);
  const capture = ui.slice(captureStart, captureEnd);
  assert.match(capture, /accountIdentifier: accountState && accountState\.accountIdentifier/);

  const renderStart = ui.indexOf("function renderAccountSettings()");
  const renderEnd = ui.indexOf("\\n  function stopProfileSessionCountdown()", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart);
  const render = ui.slice(renderStart, renderEnd);
  assert.match(render, /accountProfileSettingsDraft\.accountIdentifier !== accountState\.accountIdentifier/);

  const signOutStart = ui.indexOf("async function signOutAccount()");
  const signOutEnd = ui.indexOf("\\n  function closeDialog()", signOutStart);
  assert.ok(signOutStart >= 0 && signOutEnd > signOutStart);
  assert.match(ui.slice(signOutStart, signOutEnd), /await requestJson\("\/api\/account\/logout", \{\}\);\\s*accountProfileSettingsDraft = null;/);

  const dashboardSignOutStart = ui.indexOf('if (button.id !== "account-signout") return;');
  const dashboardSignOutEnd = ui.indexOf("\\n    } finally {", dashboardSignOutStart);
  assert.ok(dashboardSignOutStart >= 0 && dashboardSignOutEnd > dashboardSignOutStart);
  const dashboardSignOut = ui.slice(dashboardSignOutStart, dashboardSignOutEnd);
  assert.match(dashboardSignOut, /await requestJson\("\/api\/account\/logout", \{\}\);\\s*accountProfileSettingsDraft = null;/);

  const authStart = ui.indexOf("async function finishPrimaryWalletAuthentication(result, created)");
  const authEnd = ui.indexOf("\\n  function renderDevelopmentNotice()", authStart);
  assert.ok(authStart >= 0 && authEnd > authStart);
  assert.match(ui.slice(authStart, authEnd), /accountProfileSettingsDraft\.accountIdentifier !== result\.accountIdentifier/);
});
