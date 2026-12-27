import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteTokenStudioProject,
  exportTokenStudioBlueprint,
  getTokenStudioProject,
  listTokenStudioProjects,
  parseTokenStudioBlueprint,
  saveTokenStudioProject,
  TOKEN_STUDIO_PROJECTS_STORAGE_KEY
} from "../project-workspace.mjs";

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

const snapshot = (overrides = {}) => ({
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
  mediaSelections: { logoFormat: "", animationFormat: "" },
  ...overrides
});

test("stores multiple named projects and sorts the project list by most recently saved", () => {
  const storage = new MemoryStorage();
  const first = saveTokenStudioProject(storage, { name: "First", snapshot: snapshot() }, {
    now: "2026-12-27T00:00:00.000Z",
    createId: () => "project-identifier-0001"
  });
  const second = saveTokenStudioProject(storage, { name: "Second", snapshot: snapshot({ token: { ...snapshot().token, name: "Second Token" } }) }, {
    now: "2026-12-28T00:00:00.000Z",
    createId: () => "project-identifier-0002"
  });
  assert.equal(first.name, "First");
  assert.deepEqual(listTokenStudioProjects(storage).map((project) => project.id), [second.id, first.id]);
  assert.equal(getTokenStudioProject(storage, first.id).snapshot.token.name, "Example Token");
});

test("upgrades version 3 drafts and preserves a declared creation purpose", () => {
  const storage = new MemoryStorage();
  const legacy = snapshot({ version: 3 });
  const savedLegacy = saveTokenStudioProject(storage, { name: "Legacy", snapshot: legacy }, {
    createId: () => "project-identifier-legacy"
  });
  assert.equal(savedLegacy.snapshot.version, 5);
  assert.equal(savedLegacy.snapshot.purpose, "");
  const current = saveTokenStudioProject(storage, { name: "Current", snapshot: snapshot({ purpose: "utility-access" }) }, {
    createId: () => "project-identifier-current"
  });
  const blueprint = parseTokenStudioBlueprint(exportTokenStudioBlueprint(current));
  assert.equal(blueprint.snapshot.purpose, "utility-access");
});

test("upgrades version 4 blueprints and preserves the optional recipient address", () => {
  const storage = new MemoryStorage();
  const legacyToken = { ...snapshot().token };
  delete legacyToken.initialRecipientAddress;
  const legacyV4 = snapshot({ version: 4, token: legacyToken });
  const savedLegacy = saveTokenStudioProject(storage, { name: "Legacy v4", snapshot: legacyV4 }, {
    createId: () => "project-identifier-legacy-v4"
  });
  assert.equal(savedLegacy.snapshot.version, 5);
  assert.equal(savedLegacy.snapshot.token.initialRecipientAddress, "");

  const recipient = "11111111111111111111111111111111";
  const project = saveTokenStudioProject(storage, {
    name: "Separate recipient",
    snapshot: snapshot({ token: { ...snapshot().token, initialRecipientAddress: recipient } })
  }, { createId: () => "project-identifier-recipient-01" });
  const blueprint = parseTokenStudioBlueprint(exportTokenStudioBlueprint(project));
  assert.equal(blueprint.snapshot.token.initialRecipientAddress, recipient);
});

test("rejects an invalid initial recipient in an imported or saved project", () => {
  const storage = new MemoryStorage();
  assert.throws(() => saveTokenStudioProject(storage, {
    name: "Invalid recipient",
    snapshot: snapshot({ token: { ...snapshot().token, initialRecipientAddress: "not-a-solana-key" } })
  }, { createId: () => "project-identifier-bad-recipient" }), /initial recipient must be a valid/);
});

test("updates the selected project without changing its identity or creation timestamp", () => {
  const storage = new MemoryStorage();
  const created = saveTokenStudioProject(storage, { name: "Example", snapshot: snapshot() }, {
    now: "2026-12-27T00:00:00.000Z",
    createId: () => "project-identifier-0001"
  });
  const updated = saveTokenStudioProject(storage, { id: created.id, name: "Renamed", snapshot: snapshot({ token: { ...snapshot().token, name: "Renamed Token" } }) }, {
    now: "2026-12-28T00:00:00.000Z"
  });
  assert.equal(updated.id, created.id);
  assert.equal(updated.createdAt, created.createdAt);
  assert.equal(updated.name, "Renamed");
  assert.equal(updated.snapshot.token.name, "Renamed Token");
});

test("rejects an unknown token purpose in imported or saved project data", () => {
  const storage = new MemoryStorage();
  assert.throws(() => saveTokenStudioProject(storage, {
    name: "Invalid purpose",
    snapshot: snapshot({ purpose: "unknown-purpose" })
  }, { createId: () => "project-identifier-invalid" }), /purpose selection is invalid/);
});

test("rejects duplicate names, unsupported mode/network pairs and malformed project names", () => {
  const storage = new MemoryStorage();
  saveTokenStudioProject(storage, { name: "Example", snapshot: snapshot() }, {
    createId: () => "project-identifier-0001"
  });
  assert.throws(() => saveTokenStudioProject(storage, { name: "example", snapshot: snapshot() }, {
    createId: () => "project-identifier-0002"
  }), /already exists/);
  assert.throws(() => saveTokenStudioProject(storage, { name: " ", snapshot: snapshot() }), /Project names/);
  assert.throws(() => saveTokenStudioProject(storage, { name: "Wrong network", snapshot: snapshot({
    token: { ...snapshot().token, network: "solana-mainnet-beta" }
  }) }), /mode and network do not match/);
});

test("preserves incomplete drafts so users can return and finish configuring later", () => {
  const storage = new MemoryStorage();
  const draft = snapshot({
    token: {
      ...snapshot().token,
      name: "",
      symbol: "",
      initialSupply: "",
      metadataUri: "not-yet-a-valid-uri"
    }
  });
  const saved = saveTokenStudioProject(storage, { name: "Incomplete draft", snapshot: draft }, {
    createId: () => "project-identifier-0003"
  });
  assert.equal(getTokenStudioProject(storage, saved.id).snapshot.token.name, "");
  assert.equal(getTokenStudioProject(storage, saved.id).snapshot.token.metadataUri, "not-yet-a-valid-uri");
});

test("exports a portable blueprint without local project identifiers and imports validated data", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Portable", snapshot: snapshot() }, {
    createId: () => "project-identifier-0001"
  });
  const serialized = exportTokenStudioBlueprint(project, "2026-12-28T00:00:00.000Z");
  assert.equal(serialized.includes(project.id), false);
  const imported = parseTokenStudioBlueprint(serialized);
  assert.equal(imported.name, "Portable");
  assert.equal(imported.snapshot.token.symbol, "EXAMPLE");
});

test("deletes a project without disturbing other saved projects", () => {
  const storage = new MemoryStorage();
  const first = saveTokenStudioProject(storage, { name: "First", snapshot: snapshot() }, {
    createId: () => "project-identifier-0001"
  });
  saveTokenStudioProject(storage, { name: "Second", snapshot: snapshot() }, {
    createId: () => "project-identifier-0002"
  });
  assert.equal(deleteTokenStudioProject(storage, first.id), true);
  assert.equal(deleteTokenStudioProject(storage, first.id), false);
  assert.deepEqual(listTokenStudioProjects(storage).map((project) => project.name), ["Second"]);
});

test("refuses to overwrite a corrupt workspace and rejects an untrusted blueprint shape", () => {
  const storage = new MemoryStorage();
  storage.setItem(TOKEN_STUDIO_PROJECTS_STORAGE_KEY, "{broken");
  assert.throws(() => listTokenStudioProjects(storage), /has not been overwritten/);
  assert.throws(() => parseTokenStudioBlueprint(JSON.stringify({
    schema: "astrocrown.token-blueprint",
    version: 1,
    name: "Bad",
    snapshot: snapshot({ mode: "mainnet" })
  })), /mode and network do not match/);
});
