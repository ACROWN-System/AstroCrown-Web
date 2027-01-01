import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(
  new URL("../migrations/0009_hsian-staging-principal-bootstrap.sql", import.meta.url),
  "utf8"
);
const compact = migration.replace(/\s+/g, " ");

test("staging bootstrap targets only the confirmed HSIAN Account identifier", () => {
  assert.match(migration, /WHERE account_identifier = 'AC-7FAEA9C549'/);
  assert.doesNotMatch(migration, /INSERT INTO auth_accounts|UPDATE auth_accounts|DELETE FROM auth_accounts/i);
  assert.doesNotMatch(migration, /UPDATE auth_sessions|DELETE FROM auth_sessions|INSERT INTO auth_sessions/i);
  assert.doesNotMatch(migration, /auth_wallet_identity_registry|auth_primary_wallets|auth_linked_wallets/);
});

test("bootstrap grants the existing administrator menu and role-governance permissions", () => {
  for (const permission of [
    "admin.dashboard.access",
    "admin.roles.grant",
    "admin.roles.revoke"
  ]) {
    assert.ok(compact.includes("'" + permission + "', 1, NULL"),
      permission + " must be delegable only on the bootstrapped HSIAN principal");
  }
  assert.match(migration, /INSERT INTO auth_admin_roles/);
  assert.match(migration, /ON CONFLICT\(account_id\) DO NOTHING/);
  assert.match(migration, /ON CONFLICT\(account_id, permission\) DO NOTHING/);
});


test("bootstrap grants exactly the three current administrator permissions", () => {
  const assigned = [...migration.matchAll(
    /SELECT\\s+account_id,\\s*'(admin\\.[a-z.]+)',\\s*1,\\s*NULL/g
  )].map((match) => match[1]).sort();
  assert.deepEqual(assigned, [
    "admin.dashboard.access",
    "admin.roles.grant",
    "admin.roles.revoke"
  ].sort());
  assert.equal((migration.match(/INSERT INTO auth_admin_permissions/g) || []).length, 3);
});

test("bootstrap records a system-attributed governance audit event", () => {
  assert.match(migration, /INSERT INTO auth_admin_governance_audit/);
  assert.match(migration, /'admin_role_granted',\s*NULL,/);
  assert.match(migration, /"bootstrap":"human-imperial-hsian-principal"/);
  assert.match(migration, /permissionsAssigned/);
});

test("bootstrap does not grant future permissions or change schemas", () => {
  assert.doesNotMatch(migration, /CREATE TABLE|ALTER TABLE|DROP TABLE|CREATE INDEX/i);
  assert.doesNotMatch(migration, /admin\.secrets|admin\.production|wallet\.sign|transaction\.execute/);
});
