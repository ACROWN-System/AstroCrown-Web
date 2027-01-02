import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
const adminWalletUi = await readFile(new URL("../../prototype/admin-wallet-ui.js", import.meta.url), "utf8");
const administrativeModel = await readFile(new URL("../../../ADMINISTRATIVE-AUTHORIZATION-MODEL.md", import.meta.url), "utf8");
const accountHtml = await readFile(new URL("../../../index.html", import.meta.url), "utf8");
const tokenStudioHtml = await readFile(new URL("../../../token-generator/index.html", import.meta.url), "utf8");

for (const [name, html] of [["Account", accountHtml], ["Token Studio", tokenStudioHtml]]) {
  test(name + " menu places Personal Profile first, preserves Dashboard, and keeps the environment boundary", () => {
    const personalProfile = html.indexOf('data-account-menu-action="personal-profile"');
    const environmentBoundary = html.indexOf('class="account-menu-environment-boundary"');
    const dashboard = html.indexOf('data-account-menu-action="profile"');
    assert.ok(personalProfile >= 0 && personalProfile < environmentBoundary);
    assert.ok(environmentBoundary < dashboard);
    assert.match(html, /data-account-menu-action="personal-profile">Personal Profile<\/button>/);
    assert.match(html, /data-account-menu-action="profile">Dashboard<\/button>/);
    assert.match(html, /data-account-menu-action="settings">Settings<\/button>/);
    assert.match(html, /id="account-menu-environment-options"[^>]*hidden/);
    const boundary = html.slice(environmentBoundary, dashboard);
    assert.equal((boundary.match(/class="account-menu-separator"/g) || []).length, 2);
    assert.match(boundary, /Environment/);
        assert.match(boundary, /<button[^>]*data-account-menu-action="environment-standard"[^>]*>Standard/);
        assert.match(boundary, /<button[^>]*data-account-menu-action="environment-administration"[^>]*>Administration/);
  });

  test(name + " includes an authenticated, private Personal Profile page", () => {
    assert.match(html, /id="account-personal-profile-page"[^>]*hidden/);
    assert.match(html, /id="account-personal-profile-content"/);
  });
}

test("only the designated staging HSIAN Account sees Environment choices; visibility grants no authority", () => {
  assert.match(ui, /var STAGING_ENVIRONMENT_MENU_ACCOUNT_IDENTIFIER = "AC-7FAEA9C549"/);
  assert.match(ui, /state\.authenticated === true/);
  assert.match(ui, /state\.scope === "staging-test-account-only"/);
  assert.match(ui, /state\.accountIdentifier === STAGING_ENVIRONMENT_MENU_ACCOUNT_IDENTIFIER/);
  assert.match(ui, /var allowed = isStagingEnvironmentMenuAccount\(accountState\)/);
  const menuVisibility = ui.match(/function syncAccountMenuEnvironment\(\) \{([\s\S]*?)\n  \}/);
  assert.ok(menuVisibility);
  assert.doesNotMatch(menuVisibility[1], /adminDashboardEntryAllowed|adminRoleAssigned/);
  assert.equal((ui.match(/if \(!isStagingEnvironmentMenuAccount\(accountState\)\) return;/g) || []).length, 2);
  assert.match(ui, /accountState\.adminRoleAssigned === true && accountState\.adminDashboardEntryAllowed === true/);
  assert.match(ui, /if \(!isStagingEnvironmentMenuAccount\(accountStatus\)\)/);
  assert.match(ui, /window\.location\.hash = "admin"/);
  assert.match(ui, /The Administration environment is not available to this Account/);
  assert.match(ui, /Environment menu visibility is navigation only/);
  assert.match(ui, /A fresh signature from an enrolled administrator wallet is also required/);
  assert.match(ui, /options\.hidden = !allowed/);
  assert.match(ui, /filter\(function \(item\) \{ return !item\.closest\("\[hidden\]"\); \}\)/);
  assert.match(ui, /astrocrown:request-admin-wallet-access/);
  assert.match(administrativeModel, /only the designated staging Account/i);
  assert.match(administrativeModel, /Environment → Administration/);
  assert.match(administrativeModel, /User dashboard no longer contains a separate Admin button\/card/);
});

test("choosing Administration still requires the existing server role, exact permission, and wallet step-up", () => {
  assert.match(adminWalletUi, /accountStatus\.adminRoleAssigned !== true/);
  assert.match(adminWalletUi, /accountStatus\.adminDashboardEntryAllowed !== true/);
  assert.match(adminWalletUi, /requestAdminWalletAccess/);
  assert.match(adminWalletUi, /window\.location\.hash = "admin"/);
  assert.match(ui, /requestJson\("\/api\/admin\/wallet-logout", \{\}\)/);
});

test("Personal Profile is a separate read-only overview and Settings remains editable", () => {
  assert.match(ui, /function renderPersonalProfile\(\)/);
  assert.match(ui, /function showPersonalProfilePage\(\)/);
  assert.match(ui, /window\.location\.hash === "#personal-profile"/);
  assert.match(ui, /Edit Profile &amp; identity/);
  assert.match(ui, /Private · Not published/);
  assert.match(ui, /function renderAccountSettings\(\)/);
  assert.match(ui, /window\.location\.hash = "settings"/);
  assert.doesNotMatch(ui, /id="account-admin-wallet-access"/);
  assert.doesNotMatch(ui, /var adminCard = ""/);
  assert.doesNotMatch(ui, /account-admin-access-feedback/);
  assert.match(ui, /The Administration environment is closed because this session has no active administrator-wallet verification/);
  assert.match(ui, /The Administration environment remains closed; your standard Account remains available/);
});

test("an ordinary menu retains its two environment separator lines without showing choices", () => {
  assert.match(accountHtml, /id="account-menu-environment-options"[^>]*hidden/);
  assert.match(ui, /if \(!allowed\) return/);
  assert.match(ui, /options\.hidden = !allowed/);
});
