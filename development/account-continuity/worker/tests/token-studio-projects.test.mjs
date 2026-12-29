import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  validateTokenStudioProjectInput,
  listAccountTokenStudioProjects,
  getAccountTokenStudioProject,
  saveAccountTokenStudioProject,
  deleteAccountTokenStudioProject
} from "../src/token-studio-projects.js";

const NOW = "2026-12-29T03:00:00.000Z";
const ACCOUNT_A = "account-a";
const ACCOUNT_B = "account-b";
const PROJECT_ID = "project-identifier-0001";
const ADDRESS = "11111111111111111111111111111111";

function project(overrides = {}) {
  return {
    name: "Example project",
    createdAt: "2026-12-28T00:00:00.000Z",
    archivedAt: null,
    deployments: [],
    snapshot: {
      version: 5,
      savedAt: "2026-12-28T00:00:00.000Z",
      purpose: "community",
      mode: "devnet",
      chain: "solana",
      token: {
        name: "Example Token",
        symbol: "EXAMPLE",
        decimals: 6,
        initialSupply: "1000000",
        mintAuthorityPolicy: "retain",
        freezeAuthority: "none",
        metadataUri: "",
        network: "solana-devnet",
        initialRecipientAddress: ""
      },
      declaredPrice: null,
      optionalFeatures: { logo: false },
      preferredDomain: "",
      mediaSelections: { logoFormat: "", animationFormat: "" }
    },
    ...overrides
  };
}

class MemoryD1 {
  rows = new Map();

  key(accountId, projectId) {
    return accountId + ":" + projectId;
  }

  prepare(sql) {
    let parameters = [];
    const db = this;
    return {
      bind(...values) {
        parameters = values;
        return this;
      },
      async all() {
        if (sql.startsWith("SELECT project_id,project_name,revision")) {
          return {
            results: [...db.rows.values()]
              .filter(row => row.account_id === parameters[0])
              .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
              .map(row => ({
                project_id: row.project_id,
                project_name: row.project_name,
                revision: row.revision,
                updated_at: row.updated_at,
                archived_at: row.archived_at,
                deleted_at: row.deleted_at
              }))
          };
        }
        throw new Error("Unexpected all() query: " + sql);
      },
      async first() {
        if (sql.startsWith("SELECT project_json,revision,updated_at,deleted_at")) {
          const row = db.rows.get(db.key(parameters[0], parameters[1]));
          return row ? {
            project_json: row.project_json,
            revision: row.revision,
            updated_at: row.updated_at,
            deleted_at: row.deleted_at
          } : null;
        }
        if (sql.startsWith("SELECT revision,deleted_at")) {
          const row = db.rows.get(db.key(parameters[0], parameters[1]));
          return row ? { revision: row.revision, deleted_at: row.deleted_at } : null;
        }
        throw new Error("Unexpected first() query: " + sql);
      },
      async run() {
        if (sql.startsWith("INSERT INTO token_studio_projects")) {
          const [accountId, projectId, name, json, revision, createdAt, updatedAt, archivedAt,
            countAccount, maxProjects, sumAccount, sumJson, maxBytes] = parameters;
          const key = db.key(accountId, projectId);
          const active = [...db.rows.values()].filter(row => row.account_id === countAccount && !row.deleted_at);
          const usedBytes = active.reduce((total, row) => total + new TextEncoder().encode(row.project_json).length, 0);
          if (db.rows.has(key) || active.length >= maxProjects
            || usedBytes + new TextEncoder().encode(sumJson).length > maxBytes
            || active.some(row => row.project_name.toLowerCase() === name.toLowerCase())) {
            if (db.rows.has(key) || active.some(row => row.project_name.toLowerCase() === name.toLowerCase())) {
              throw new Error("UNIQUE constraint failed");
            }
            return { meta: { changes: 0 } };
          }
          db.rows.set(key, {
            account_id: accountId, project_id: projectId, project_name: name,
            project_json: json, revision, created_at: createdAt,
            updated_at: updatedAt, archived_at: archivedAt, deleted_at: null
          });
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE token_studio_projects SET project_name = ?,project_json = ?")) {
          const [name, json, updatedAt, archivedAt, accountId, projectId, revision,
            sumAccount, excludeProjectId, sumJson, maxBytes] = parameters;
          const key = db.key(accountId, projectId);
          const row = db.rows.get(key);
          if (!row || row.deleted_at || row.revision !== revision) return { meta: { changes: 0 } };
          const others = [...db.rows.values()].filter(item => item.account_id === sumAccount
            && !item.deleted_at && item.project_id !== excludeProjectId);
          const usedBytes = others.reduce((total, item) => total + new TextEncoder().encode(item.project_json).length, 0);
          if (usedBytes + new TextEncoder().encode(sumJson).length > maxBytes) return { meta: { changes: 0 } };
          if (others.some(item => item.project_name.toLowerCase() === name.toLowerCase())) throw new Error("UNIQUE constraint failed");
          row.project_name = name;
          row.project_json = json;
          row.revision += 1;
          row.updated_at = updatedAt;
          row.archived_at = archivedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE token_studio_projects SET project_name = 'Deleted project'")) {
          const [deletedAt, updatedAt, accountId, projectId, revision] = parameters;
          const row = db.rows.get(db.key(accountId, projectId));
          if (!row || row.deleted_at || row.revision !== revision) return { meta: { changes: 0 } };
          row.project_name = "Deleted project";
          row.project_json = "{}";
          row.deleted_at = deletedAt;
          row.updated_at = updatedAt;
          row.revision += 1;
          return { meta: { changes: 1 } };
        }
        throw new Error("Unexpected run() query: " + sql);
      }
    };
  }
}

test("validates and normalizes a Token Studio project without wallet or private credential fields", () => {
  const normalized = validateTokenStudioProjectInput(PROJECT_ID, project(), NOW);
  assert.equal(normalized.project.id, PROJECT_ID);
  assert.equal(normalized.project.updatedAt, NOW);
  assert.equal(normalized.project.snapshot.version, 5);
  assert.equal(normalized.project.deployments.length, 0);
  assert.equal("accountId" in normalized.project, false);
  assert.equal("privateKey" in normalized.project, false);
});

test("rejects account identifiers or unknown private fields in client project payloads", () => {
  assert.throws(
    () => validateTokenStudioProjectInput(PROJECT_ID, { ...project(), accountId: ACCOUNT_B }, NOW),
    error => error.status === 400
  );
  assert.throws(
    () => validateTokenStudioProjectInput(PROJECT_ID, { ...project(), walletSecret: "secret" }, NOW),
    error => error.status === 400
  );
});

test("rejects unsupported networks, malformed addresses, oversized snapshots and invalid project identifiers", () => {
  assert.throws(
    () => validateTokenStudioProjectInput(PROJECT_ID, project({
      snapshot: { ...project().snapshot, mode: "devnet", token: { ...project().snapshot.token, network: "solana-mainnet-beta" } }
    }), NOW),
    error => error.status === 400
  );
  assert.throws(
    () => validateTokenStudioProjectInput(PROJECT_ID, project({
      snapshot: { ...project().snapshot, token: { ...project().snapshot.token, initialRecipientAddress: "not-a-key" } }
    }), NOW),
    error => error.status === 400
  );
  assert.throws(
    () => validateTokenStudioProjectInput("../other-account", project(), NOW),
    error => error.status === 400
  );
  const oversizedFeatures = {};
  for (let index = 0; index < 500; index += 1) {
    oversizedFeatures["feature-" + String(index).padStart(3, "0") + "x".repeat(60)] = true;
  }
  assert.throws(
    () => validateTokenStudioProjectInput(PROJECT_ID, project({
      snapshot: { ...project().snapshot, optionalFeatures: oversizedFeatures }
    }), NOW),
    error => error.status === 413
  );
});

test("creates projects under the authenticated account and isolates reads and lists by account", async () => {
  const db = new MemoryD1();
  const created = await saveAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 0, project(), NOW);
  assert.equal(created.revision, 1);
  assert.equal(created.project.id, PROJECT_ID);
  assert.equal((await listAccountTokenStudioProjects(db, ACCOUNT_A)).length, 1);
  assert.equal((await listAccountTokenStudioProjects(db, ACCOUNT_B)).length, 0);
  await assert.rejects(
    () => getAccountTokenStudioProject(db, ACCOUNT_B, PROJECT_ID),
    error => error.status === 404
  );
});

test("uses optimistic revisions and refuses stale updates rather than overwriting newer data", async () => {
  const db = new MemoryD1();
  await saveAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 0, project(), NOW);
  const updated = await saveAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 1,
    project({ name: "Updated project" }), "2026-12-29T03:01:00.000Z");
  assert.equal(updated.revision, 2);
  assert.equal(updated.project.name, "Updated project");
  await assert.rejects(
    () => saveAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 1, project({ name: "Stale edit" }), "2026-12-29T03:02:00.000Z"),
    error => error.status === 409
  );
  assert.equal((await getAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID)).project.name, "Updated project");
});

test("enforces the 25-project account limit and unique project names", async () => {
  const duplicateDb = new MemoryD1();
  await saveAccountTokenStudioProject(duplicateDb, ACCOUNT_A, PROJECT_ID, 0, project(), NOW);
  await assert.rejects(
    () => saveAccountTokenStudioProject(duplicateDb, ACCOUNT_A, "project-identifier-unique2", 0, project(), NOW),
    error => error.status === 409
  );

  const db = new MemoryD1();
  for (let index = 0; index < 25; index += 1) {
    const id = "project-identifier-" + String(index).padStart(4, "0");
    await saveAccountTokenStudioProject(db, ACCOUNT_A, id, 0, project({ name: "Project " + index }), NOW);
  }
  await assert.rejects(
    () => saveAccountTokenStudioProject(db, ACCOUNT_A, "project-identifier-overlimit", 0, project({ name: "Over limit" }), NOW),
    error => error.status === 413
  );
});

test("deletes with a revisioned tombstone and does not expose deleted project JSON", async () => {
  const db = new MemoryD1();
  await saveAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 0, project(), NOW);
  const deleted = await deleteAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 1, "2026-12-29T03:05:00.000Z");
  assert.equal(deleted.revision, 2);
  assert.equal((await listAccountTokenStudioProjects(db, ACCOUNT_A))[0].deletedAt, deleted.deletedAt);
  assert.equal(db.rows.get(db.key(ACCOUNT_A, PROJECT_ID)).project_json, "{}");
  assert.equal(db.rows.get(db.key(ACCOUNT_A, PROJECT_ID)).project_name, "Deleted project");
  await assert.rejects(
    () => getAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID),
    error => error.status === 404
  );
});

test("rejects stale deletes and keeps tombstones isolated to their owning account", async () => {
  const db = new MemoryD1();
  await saveAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 0, project(), NOW);
  await assert.rejects(
    () => deleteAccountTokenStudioProject(db, ACCOUNT_A, PROJECT_ID, 4, NOW),
    error => error.status === 409
  );
  await assert.rejects(
    () => deleteAccountTokenStudioProject(db, ACCOUNT_B, PROJECT_ID, 1, NOW),
    error => error.status === 404
  );
});

test("the migration scopes every project to auth_accounts and provides bounded indexed storage", async () => {
  const migration = await readFile(new URL("../migrations/0014_token-studio-projects.sql", import.meta.url), "utf8");
  assert.match(migration, /account_id TEXT NOT NULL REFERENCES auth_accounts\(account_id\) ON DELETE CASCADE/);
  assert.match(migration, /PRIMARY KEY \(account_id, project_id\)/);
  assert.match(migration, /length\(CAST\(project_json AS BLOB\)\) <= 40960/);
  assert.match(migration, /token_studio_projects_account_name_unique_idx/);
});

test("the Account Worker exposes only session-authenticated Token Studio project endpoints", async () => {
  const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.ok(source.includes("tokenStudioProjectRoute"));
  assert.ok(source.includes("const account = await activeAccount(db, request);"));
  assert.ok(source.includes("token-studio-project-write"));
  assert.ok(source.includes("payload.expectedRevision, payload.project"));
  assert.ok(source.includes("workspaceIdForRequest"));
});
