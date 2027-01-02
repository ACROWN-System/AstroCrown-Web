import assert from "node:assert/strict";
import test from "node:test";
import {
  listTokenStudioAssets,
  saveTokenStudioAsset,
  TOKEN_STUDIO_ASSETS_STORAGE_KEY
} from "../asset-workspace.mjs";
import {
  archiveTokenStudioProject,
  deleteTokenStudioProject,
  deleteTokenStudioProjectIfUnchanged,
  duplicateTokenStudioProject,
  exportTokenStudioBlueprint,
  getTokenStudioProject,
  importTokenStudioAccountProject,
  isTokenStudioProjectUnchanged,
  replaceTokenStudioAccountProject,
  listTokenStudioProjects,
  parseTokenStudioBlueprint,
  recordVerifiedTokenStudioDeployment,
  assertTokenStudioDeploymentCapacity,
  restoreTokenStudioProject,
  saveTokenStudioProject,
  TOKEN_STUDIO_PROJECTS_STORAGE_KEY
} from "../project-workspace.mjs";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const verifiedDeployment = (overrides = {}) => ({
  network: "solana-devnet",
  mintAddress: "11111111111111111111111111111111",
  signature: "5".repeat(88),
  finalizedSlot: 987654,
  name: "Example Token",
  symbol: "EXAMPLE",
  decimals: 6,
  supplyBaseUnits: "1000000000000",
  transactionSigner: "11111111111111111111111111111111",
  recipientAddress: "11111111111111111111111111111111",
  mintAuthorityAddress: "11111111111111111111111111111111",
  freezeAuthorityAddress: null,
  metadataAddress: "11111111111111111111111111111111",
  associatedTokenAddress: "11111111111111111111111111111111",
  ...overrides
});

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

test("project deletion unlinks associated assets while preserving their public references and provenance", () => {
  const storage = new MemoryStorage();
  const first = saveTokenStudioProject(storage, { name: "First", snapshot: snapshot() }, {
    createId: () => "project-identifier-0001"
  });
  const second = saveTokenStudioProject(storage, { name: "Second", snapshot: snapshot() }, {
    createId: () => "project-identifier-0002"
  });
  const firstAsset = saveTokenStudioAsset(storage, {
    network: "solana-devnet",
    mintAddress: "11111111111111111111111111111111",
    origin: "created-here",
    projectId: first.id
  }, { now: "2026-12-29T00:00:00.000Z", createId: () => "asset-reference-project-001" });
  const secondAsset = saveTokenStudioAsset(storage, {
    network: "solana-devnet",
    mintAddress: "11111111111111111111111111111112",
    origin: "external",
    projectId: second.id
  }, { now: "2026-12-29T00:00:00.000Z", createId: () => "asset-reference-project-002" });

  assert.equal(deleteTokenStudioProject(storage, first.id), true);
  const assets = listTokenStudioAssets(storage);
  const retainedFirst = assets.find((item) => item.id === firstAsset.id);
  const retainedSecond = assets.find((item) => item.id === secondAsset.id);
  assert.ok(retainedFirst, "the asset reference is not deleted with its project");
  assert.equal(retainedFirst.mintAddress, firstAsset.mintAddress);
  assert.equal(retainedFirst.network, firstAsset.network);
  assert.equal(retainedFirst.origin, "created-here");
  assert.equal(retainedFirst.projectId, null);
  assert.notEqual(retainedFirst.updatedAt, firstAsset.updatedAt);
  assert.equal(retainedSecond.projectId, second.id, "unrelated project associations are unchanged");
  assert.equal(getTokenStudioProject(storage, first.id), null);
  assert.ok(getTokenStudioProject(storage, second.id));
});

test("project deletion fails closed when the local asset-reference store is invalid", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Preserve on storage error", snapshot: snapshot() }, {
    createId: () => "project-identifier-storage-error"
  });
  saveTokenStudioAsset(storage, {
    mintAddress: "11111111111111111111111111111116",
    projectId: project.id
  }, { createId: () => "asset-reference-storage-error" });
  const malformedAssets = "{invalid-json";
  storage.setItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY, malformedAssets);

  assert.throws(() => deleteTokenStudioProject(storage, project.id), /invalid JSON/);
  assert.ok(getTokenStudioProject(storage, project.id), "the project remains available when its linked references cannot be safely updated");
  assert.equal(storage.getItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY), malformedAssets, "the invalid asset store is not overwritten");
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

test("supports a zero-supply verified deployment without inventing a recipient token account", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Zero supply", snapshot: snapshot() }, {
    createId: () => "project-identifier-zero-supply"
  });
  const record = recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({
    supplyBaseUnits: "0",
    associatedTokenAddress: null
  }));
  assert.equal(record.supplyBaseUnits, "0");
  assert.equal(record.associatedTokenAddress, null);
});

test("legacy project records without deployment metadata remain readable", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Legacy no deployments", snapshot: snapshot() }, {
    createId: () => "project-identifier-legacy-deploy"
  });
  const workspace = JSON.parse(storage.getItem(TOKEN_STUDIO_PROJECTS_STORAGE_KEY));
  delete workspace.projects[0].deployments;
  storage.setItem(TOKEN_STUDIO_PROJECTS_STORAGE_KEY, JSON.stringify(workspace));
  assert.deepEqual(getTokenStudioProject(storage, project.id).deployments, []);
  assert.equal(listTokenStudioProjects(storage)[0].deploymentCount, 0);
});

test("duplicates a project into an independent active draft with collision-safe names", () => {
  const storage = new MemoryStorage();
  const original = saveTokenStudioProject(storage, { name: "Community token", snapshot: snapshot() }, {
    now: "2026-12-27T00:00:00.000Z",
    createId: () => "project-identifier-original"
  });
  const sameNameCopy = saveTokenStudioProject(storage, { name: "Community token copy", snapshot: snapshot() }, {
    createId: () => "project-identifier-copy-0001"
  });
  const firstCopy = duplicateTokenStudioProject(storage, original.id, {
    now: "2026-12-28T01:00:00.000Z",
    createId: () => "project-identifier-copy-0002"
  });
  const secondCopy = duplicateTokenStudioProject(storage, original.id, {
    now: "2026-12-28T02:00:00.000Z",
    createId: () => "project-identifier-copy-0003"
  });

  assert.equal(firstCopy.name, "Community token copy 2");
  assert.equal(secondCopy.name, "Community token copy 3");
  assert.notEqual(firstCopy.id, original.id);
  assert.notEqual(secondCopy.id, firstCopy.id);
  assert.equal(firstCopy.archivedAt, null);
  assert.equal(firstCopy.snapshot.savedAt, "2026-12-28T01:00:00.000Z");
  assert.deepEqual(firstCopy.snapshot.token, original.snapshot.token);
  assert.equal(getTokenStudioProject(storage, original.id).name, "Community token");
  assert.equal(getTokenStudioProject(storage, sameNameCopy.id).name, "Community token copy");
});

test("records a verified DevNet deployment against its saved project and keeps it through rename/archive/restore", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Deployed project", snapshot: snapshot() }, {
    createId: () => "project-identifier-deployment"
  });
  const deployment = recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment(), {
    now: "2026-12-28T07:00:00.000Z"
  });
  assert.equal(deployment.verifiedAt, "2026-12-28T07:00:00.000Z");
  assert.equal(deployment.mintAddress, verifiedDeployment().mintAddress);
  assert.equal(deployment.signature, verifiedDeployment().signature);
  assert.equal(getTokenStudioProject(storage, project.id).deployments.length, 1);
  assert.equal(listTokenStudioProjects(storage)[0].deploymentCount, 1);

  const repeated = recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment(), {
    now: "2026-12-28T08:00:00.000Z"
  });
  assert.equal(repeated.verifiedAt, deployment.verifiedAt);
  assert.equal(getTokenStudioProject(storage, project.id).deployments.length, 1);

  const renamed = saveTokenStudioProject(storage, {
    id: project.id,
    name: "Deployed project renamed",
    snapshot: snapshot({ token: { ...snapshot().token, name: "Changed draft name" } })
  }, { now: "2026-12-28T09:00:00.000Z" });
  assert.equal(renamed.deployments.length, 1);
  assert.equal(renamed.deployments[0].name, "Example Token");

  assert.equal(archiveTokenStudioProject(storage, project.id, { now: "2026-12-28T10:00:00.000Z" }), true);
  assert.equal(getTokenStudioProject(storage, project.id).deployments.length, 1);
  assert.equal(restoreTokenStudioProject(storage, project.id, { now: "2026-12-28T11:00:00.000Z" }), true);
  assert.equal(getTokenStudioProject(storage, project.id).deployments[0].signature, deployment.signature);
});

test("checks project deployment capacity before signing and preserves idempotent relinking at capacity", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Deployment capacity", snapshot: snapshot() }, {
    createId: () => "project-identifier-capacity"
  });
  const first = verifiedDeployment();
  recordVerifiedTokenStudioDeployment(storage, project.id, first);
  assert.equal(assertTokenStudioDeploymentCapacity(storage, project.id), true);

  for (let index = 0; index < 9; index += 1) {
    const suffix = BASE58_ALPHABET[index + 1];
    recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({
      mintAddress: "1".repeat(31) + suffix,
      signature: "1".repeat(63) + suffix,
      finalizedSlot: 987655 + index
    }));
  }

  assert.equal(getTokenStudioProject(storage, project.id).deployments.length, 10);
  assert.throws(() => assertTokenStudioDeploymentCapacity(storage, project.id), /maximum of 10.*no wallet signature was requested/);
  assert.throws(() => recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({
    mintAddress: "1".repeat(31) + "B",
    signature: "1".repeat(63) + "B",
    finalizedSlot: 987700
  })), /maximum of 10/);

  const repeated = recordVerifiedTokenStudioDeployment(storage, project.id, first);
  assert.equal(repeated.signature, first.signature);
  assert.equal(getTokenStudioProject(storage, project.id).deployments.length, 10);
});

test("rejects malformed or unsupported deployment references and missing projects", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Deployment validation", snapshot: snapshot() }, {
    createId: () => "project-identifier-deploy-check"
  });
  assert.throws(() => recordVerifiedTokenStudioDeployment(storage, "missing-project-id", verifiedDeployment()), /no longer exists/);
  assert.throws(() => recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({ network: "solana-mainnet-beta" })), /valid Solana DevNet/);
  assert.throws(() => recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({ mintAddress: "not-a-mint" })), /valid Solana DevNet/);
  assert.throws(() => recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({ signature: "invalid" })), /valid Solana DevNet/);
  assert.throws(() => recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({ transactionSigner: "not-a-wallet" })), /invalid public address/);
  assert.throws(() => recordVerifiedTokenStudioDeployment(storage, project.id, verifiedDeployment({ supplyBaseUnits: "18446744073709551616" })), /supply or decimals are invalid/);
  assert.equal(getTokenStudioProject(storage, project.id).deployments.length, 0);
});

test("a duplicated deployed project starts as an independent draft without its original deployment links", () => {
  const storage = new MemoryStorage();
  const original = saveTokenStudioProject(storage, { name: "Token source", snapshot: snapshot() }, {
    createId: () => "project-identifier-deploy-source"
  });
  recordVerifiedTokenStudioDeployment(storage, original.id, verifiedDeployment());
  const duplicate = duplicateTokenStudioProject(storage, original.id, {
    createId: () => "project-identifier-deploy-copy"
  });
  assert.equal(getTokenStudioProject(storage, original.id).deployments.length, 1);
  assert.deepEqual(duplicate.deployments, []);
  assert.equal(listTokenStudioProjects(storage).find((item) => item.id === duplicate.id).deploymentCount, 0);
});

test("archives and restores a project without deleting its blueprint or deployed token", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Retained draft", snapshot: snapshot() }, {
    now: "2026-12-27T00:00:00.000Z",
    createId: () => "project-identifier-archive"
  });
  assert.equal(archiveTokenStudioProject(storage, project.id, { now: "2026-12-28T03:00:00.000Z" }), true);
  assert.equal(archiveTokenStudioProject(storage, project.id), false);
  const archived = getTokenStudioProject(storage, project.id);
  assert.equal(archived.archivedAt, "2026-12-28T03:00:00.000Z");
  assert.equal(archived.updatedAt, "2026-12-28T03:00:00.000Z");
  assert.equal(parseTokenStudioBlueprint(exportTokenStudioBlueprint(archived)).name, "Retained draft");

  assert.equal(restoreTokenStudioProject(storage, project.id, { now: "2026-12-28T04:00:00.000Z" }), true);
  assert.equal(restoreTokenStudioProject(storage, project.id), false);
  assert.equal(getTokenStudioProject(storage, project.id).archivedAt, null);
  assert.equal(listTokenStudioProjects(storage)[0].name, "Retained draft");
});

test("legacy local project records without archive metadata remain active", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Legacy project", snapshot: snapshot() }, {
    createId: () => "project-identifier-legacy-archive"
  });
  const legacyWorkspace = JSON.parse(storage.getItem(TOKEN_STUDIO_PROJECTS_STORAGE_KEY));
  delete legacyWorkspace.projects[0].archivedAt;
  storage.setItem(TOKEN_STUDIO_PROJECTS_STORAGE_KEY, JSON.stringify(legacyWorkspace));
  assert.equal(getTokenStudioProject(storage, project.id).archivedAt, null);
});

test("saving a renamed archived project preserves its archived state", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Before", snapshot: snapshot() }, {
    createId: () => "project-identifier-archive-save"
  });
  archiveTokenStudioProject(storage, project.id, { now: "2026-12-28T05:00:00.000Z" });
  const renamed = saveTokenStudioProject(storage, {
    id: project.id,
    name: "After",
    snapshot: snapshot({ token: { ...snapshot().token, name: "Renamed Token" } })
  }, { now: "2026-12-28T06:00:00.000Z" });
  assert.equal(renamed.name, "After");
  assert.equal(renamed.archivedAt, "2026-12-28T05:00:00.000Z");
});

test("duplication respects the 25-project browser-local workspace limit", () => {
  const storage = new MemoryStorage();
  let sourceId = "";
  for (let index = 0; index < 25; index += 1) {
    const project = saveTokenStudioProject(storage, {
      name: "Project " + index,
      snapshot: snapshot()
    }, {
      createId: () => "project-identifier-" + String(index).padStart(4, "0")
    });
    if (index === 0) sourceId = project.id;
  }
  assert.equal(listTokenStudioProjects(storage).length, 25);
  assert.throws(() => duplicateTokenStudioProject(storage, sourceId, {
    createId: () => "project-identifier-over-limit"
  }), /maximum of 25 saved projects/);
  assert.equal(listTokenStudioProjects(storage).length, 25);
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

test("imports an Account project locally while preserving its validated ID and deployment references", () => {
  const storage = new MemoryStorage();
  const remote = {
    id: "project-identifier-account-0001",
    name: "Account project",
    createdAt: "2026-12-28T00:00:00.000Z",
    updatedAt: "2026-12-29T01:00:00.000Z",
    archivedAt: null,
    deployments: [],
    snapshot: snapshot()
  };
  const imported = importTokenStudioAccountProject(storage, remote);
  assert.equal(imported.id, remote.id);
  assert.equal(imported.updatedAt, remote.updatedAt);
  assert.equal(getTokenStudioProject(storage, remote.id).name, "Account project");
});

test("Account project import rejects unknown authority fields, duplicate IDs and duplicate names", () => {
  const storage = new MemoryStorage();
  const remote = {
    id: "project-identifier-account-0002",
    name: "Account project",
    createdAt: "2026-12-28T00:00:00.000Z",
    updatedAt: "2026-12-29T01:00:00.000Z",
    archivedAt: null,
    deployments: [],
    snapshot: snapshot()
  };
  importTokenStudioAccountProject(storage, remote);
  assert.throws(() => importTokenStudioAccountProject(storage, { ...remote, id: "project-identifier-account-0003", accountId: "other" }), /unsupported shape/);
  assert.throws(() => importTokenStudioAccountProject(storage, remote), /already exists/);
  assert.throws(() => importTokenStudioAccountProject(storage, { ...remote, id: "project-identifier-account-0004", name: "Account project" }), /already uses this name/);
});

test("restoring an Account revision replaces only a local copy that has not changed during the request", () => {
  const storage = new MemoryStorage();
  const local = saveTokenStudioProject(storage, { name: "Original local", snapshot: snapshot() }, {
    createId: () => "project-identifier-account-0005",
    now: "2026-12-28T00:00:00.000Z"
  });
  const remote = {
    id: local.id,
    name: "Account revision",
    createdAt: local.createdAt,
    updatedAt: "2026-12-29T01:00:00.000Z",
    archivedAt: null,
    deployments: [],
    snapshot: snapshot({ token: { ...snapshot().token, name: "Account Token" } })
  };
  const replaced = replaceTokenStudioAccountProject(storage, remote, local.updatedAt);
  assert.equal(replaced.name, "Account revision");
  assert.equal(getTokenStudioProject(storage, local.id).snapshot.token.name, "Account Token");
});

test("Account restore refuses to overwrite a local edit made after the sync read", () => {
  const storage = new MemoryStorage();
  const local = saveTokenStudioProject(storage, { name: "Original local", snapshot: snapshot() }, {
    createId: () => "project-identifier-account-0006",
    now: "2026-12-28T00:00:00.000Z"
  });
  saveTokenStudioProject(storage, {
    id: local.id,
    name: local.name,
    snapshot: snapshot({ token: { ...snapshot().token, name: "Edited locally" } })
  }, { now: "2026-12-29T02:00:00.000Z" });
  const remote = {
    id: local.id,
    name: "Account revision",
    createdAt: local.createdAt,
    updatedAt: "2026-12-29T01:00:00.000Z",
    archivedAt: null,
    deployments: [],
    snapshot: snapshot({ token: { ...snapshot().token, name: "Account Token" } })
  };
  assert.throws(() => replaceTokenStudioAccountProject(storage, remote, local.updatedAt), /changed while Account synchronization/);
  assert.equal(getTokenStudioProject(storage, local.id).snapshot.token.name, "Edited locally");
});

test("Account restore and deletion compare the full local project when timestamps collide", () => {
  const storage = new MemoryStorage();
  const original = saveTokenStudioProject(storage, {
    name: "Same millisecond",
    snapshot: snapshot()
  }, {
    createId: () => "project-identifier-same-ms",
    now: "2026-12-29T04:00:00.000Z"
  });
  const captured = getTokenStudioProject(storage, original.id);
  assert.equal(isTokenStudioProjectUnchanged(storage, captured), true);

  saveTokenStudioProject(storage, {
    id: original.id,
    name: "Edited in same millisecond",
    snapshot: snapshot({ token: { ...snapshot().token, name: "Edited token" } })
  }, { now: "2026-12-29T04:00:00.000Z" });
  const changed = getTokenStudioProject(storage, original.id);
  assert.equal(changed.updatedAt, captured.updatedAt);
  assert.equal(isTokenStudioProjectUnchanged(storage, captured), false);

  const accountCopy = {
    ...captured,
    name: "Account copy",
    updatedAt: "2026-12-29T04:01:00.000Z"
  };
  assert.throws(
    () => replaceTokenStudioAccountProject(storage, accountCopy, captured),
    /changed while Account synchronization/
  );
  assert.throws(
    () => deleteTokenStudioProjectIfUnchanged(storage, original.id, captured),
    /changed while Account synchronization/
  );
  assert.equal(getTokenStudioProject(storage, original.id).name, "Edited in same millisecond");
});

test("a rejected revision-checked project deletion leaves its linked asset references unchanged", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Race checked", snapshot: snapshot() }, {
    createId: () => "project-identifier-race-check1",
    now: "2026-12-28T00:00:00.000Z"
  });
  const asset = saveTokenStudioAsset(storage, {
    mintAddress: "11111111111111111111111111111113",
    projectId: project.id
  }, { now: "2026-12-28T00:00:00.000Z", createId: () => "asset-reference-race-001" });
  saveTokenStudioProject(storage, { id: project.id, name: project.name, snapshot: snapshot({
    token: { ...snapshot().token, name: "Concurrent edit" }
  }) }, { now: "2026-12-29T00:00:00.000Z" });

  assert.throws(() => deleteTokenStudioProjectIfUnchanged(storage, project.id, project), /changed while Account synchronization/);
  assert.equal(getTokenStudioProject(storage, project.id).snapshot.token.name, "Concurrent edit");
  assert.equal(listTokenStudioAssets(storage).find((item) => item.id === asset.id).projectId, project.id);
});

test("Account synchronization deletes only the exact local project revision it reviewed", () => {
  const storage = new MemoryStorage();
  const project = saveTokenStudioProject(storage, { name: "Revision checked", snapshot: snapshot() }, {
    createId: () => "project-identifier-sync-delete1",
    now: "2026-12-28T00:00:00.000Z"
  });
  saveTokenStudioProject(storage, {
    id: project.id,
    name: project.name,
    snapshot: snapshot({ token: { ...snapshot().token, name: "Changed locally" } })
  }, { now: "2026-12-29T00:00:00.000Z" });
  const linkedAsset = saveTokenStudioAsset(storage, {
    mintAddress: "11111111111111111111111111111115",
    projectId: project.id
  }, { now: "2026-12-29T00:00:00.000Z", createId: () => "asset-reference-sync-delete" });
  assert.throws(
    () => deleteTokenStudioProjectIfUnchanged(storage, project.id, project.updatedAt),
    /changed while Account synchronization/
  );
  assert.ok(getTokenStudioProject(storage, project.id));
  assert.equal(listTokenStudioAssets(storage).find((item) => item.id === linkedAsset.id).projectId, project.id);
  assert.equal(deleteTokenStudioProjectIfUnchanged(storage, project.id, "2026-12-29T00:00:00.000Z"), true);
  assert.equal(getTokenStudioProject(storage, project.id), null);
  assert.equal(listTokenStudioAssets(storage).find((item) => item.id === linkedAsset.id).projectId, null);
});
