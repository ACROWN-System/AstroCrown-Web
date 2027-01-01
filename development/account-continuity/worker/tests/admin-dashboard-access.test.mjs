import assert from "node:assert/strict";
import test from "node:test";
import {
  ADMIN_DASHBOARD_ENTRY_PERMISSION,
  hasAdminDashboardEntryPermission
} from "../src/admin-dashboard-access.js";

const role = { account_id: "server-owned-account" };
const accessPermission = { permission: ADMIN_DASHBOARD_ENTRY_PERMISSION };

test("ordinary account never receives Admin dashboard entry", () => {
  assert.equal(hasAdminDashboardEntryPermission(null, [accessPermission]), false);
  assert.equal(hasAdminDashboardEntryPermission(undefined, [accessPermission]), false);
  assert.equal(hasAdminDashboardEntryPermission(role, []), false);
  assert.equal(hasAdminDashboardEntryPermission(role, null), false);
});

test("administrator role alone does not reveal the Admin button", () => {
  assert.equal(hasAdminDashboardEntryPermission(role, [
    { permission: "admin.roles.grant" },
    { permission: "admin.roles.revoke" }
  ]), false);
});

test("the exact server-assigned dashboard permission plus administrator role permits the entry", () => {
  assert.equal(hasAdminDashboardEntryPermission(role, [accessPermission]), true);
});

test("unrecognized, malformed, client-like and case-mismatched values do not grant entry", () => {
  for (const permissions of [
    [{ permission: "ADMIN.DASHBOARD.ACCESS" }],
    [{ permission: "admin.dashboard.access " }],
    [{ permission: "admin.dashboard" }],
    ["admin.dashboard.access"],
    [{ role: "admin", adminDashboardEntryAllowed: true }],
    [null],
    [{}]
  ]) {
    assert.equal(hasAdminDashboardEntryPermission(role, permissions), false);
  }
});
