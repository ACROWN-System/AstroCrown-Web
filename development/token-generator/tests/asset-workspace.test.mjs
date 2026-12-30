import assert from "node:assert/strict";
import test from "node:test";
import {
  TOKEN_STUDIO_ASSETS_STORAGE_KEY,
  deleteTokenStudioAsset,
  exportTokenStudioAssetLibrary,
  importTokenStudioAssetLibrary,
  listTokenStudioAssets,
  parseTokenStudioAssetLibrary,
  saveTokenStudioAsset,
  setTokenStudioAssetProject
} from "../asset-workspace.mjs";

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
  raw(key) { return this.#values.get(key) ?? null; }
}

const MINT_A = "11111111111111111111111111111111";
const MINT_B = "11111111111111111111111111111112";
const MINT_C = "11111111111111111111111111111113";
const MINT_D = "11111111111111111111111111111114";
const NOW = "2026-12-28T01:00:00.000Z";

test("stores only public DevNet mint references and does not duplicate the same mint", () => {
  const storage = new MemoryStorage();
  const saved = saveTokenStudioAsset(storage, { mintAddress: MINT_A }, {
    now: NOW,
    createId: () => "asset-reference-0001"
  });
  const duplicate = saveTokenStudioAsset(storage, { mintAddress: MINT_A }, {
    now: "2026-12-28T02:00:00.000Z",
    createId: () => "asset-reference-0002"
  });
  assert.equal(saved.id, "asset-reference-0001");
  assert.equal(duplicate.id, saved.id);
  assert.equal(listTokenStudioAssets(storage).length, 1);
  assert.equal(saved.origin, "external");
  assert.deepEqual(Object.keys(JSON.parse(storage.raw(TOKEN_STUDIO_ASSETS_STORAGE_KEY)).assets[0]).sort(), [
    "createdAt", "id", "mintAddress", "network", "origin", "projectId", "updatedAt"
  ]);
});

test("rejects invalid addresses and unsupported networks without modifying storage", () => {
  const storage = new MemoryStorage();
  assert.throws(() => saveTokenStudioAsset(storage, { mintAddress: "not-a-mint" }), /valid Classic SPL mint/);
  assert.throws(() => saveTokenStudioAsset(storage, { mintAddress: MINT_A, network: "solana-testnet" }), /valid Classic SPL mint/);
  assert.throws(() => saveTokenStudioAsset(storage, { mintAddress: MINT_A, origin: "claimed-created-here" }), /provenance marker is invalid/);
  assert.equal(storage.raw(TOKEN_STUDIO_ASSETS_STORAGE_KEY), null);
});

test("exports and imports portable references while deduplicating by mint address", () => {
  const source = new MemoryStorage();
  saveTokenStudioAsset(source, { mintAddress: MINT_A }, {
    now: NOW,
    createId: () => "asset-reference-0001"
  });
  saveTokenStudioAsset(source, { mintAddress: MINT_B }, {
    now: NOW,
    createId: () => "asset-reference-0002"
  });
  const archive = exportTokenStudioAssetLibrary(source);
  const parsed = parseTokenStudioAssetLibrary(archive);
  assert.deepEqual(parsed.map((item) => item.mintAddress), [MINT_A, MINT_B]);

  const destination = new MemoryStorage();
  saveTokenStudioAsset(destination, { mintAddress: MINT_A }, {
    now: NOW,
    createId: () => "asset-reference-existing"
  });
  const imported = importTokenStudioAssetLibrary(destination, archive, {
    now: "2026-12-28T03:00:00.000Z",
    createId: () => "asset-reference-imported"
  });
  assert.equal(imported.added.length, 1);
  assert.equal(imported.added[0].mintAddress, MINT_B);
  assert.deepEqual(listTokenStudioAssets(destination).map((item) => item.mintAddress).sort(), [MINT_A, MINT_B]);
  const twoNewArchive = JSON.stringify({
    kind: "astro-token-studio-asset-references",
    version: 1,
    exportedAt: NOW,
    assets: [
      { id: "archive-mint-c", network: "solana-devnet", mintAddress: MINT_C, createdAt: NOW, updatedAt: NOW },
      { id: "archive-mint-d", network: "solana-devnet", mintAddress: MINT_D, createdAt: NOW, updatedAt: NOW }
    ]
  });
  assert.throws(() => importTokenStudioAssetLibrary(destination, twoNewArchive, {
    now: NOW,
    createId: () => "asset-reference-collision"
  }), /identifier already exists/);
  assert.deepEqual(listTokenStudioAssets(destination).map((item) => item.mintAddress).sort(), [MINT_A, MINT_B]);
});

test("upgrades an existing external reference only after the verified-creation path marks it created here", () => {
  const storage = new MemoryStorage();
  const external = saveTokenStudioAsset(storage, {
    network: "solana-devnet",
    mintAddress: MINT_A
  }, {
    now: NOW,
    createId: () => "asset-reference-external"
  });
  assert.equal(external.origin, "external");

  const created = saveTokenStudioAsset(storage, {
    network: "solana-devnet",
    mintAddress: MINT_A,
    origin: "created-here"
  }, {
    now: "2026-12-29T02:00:00.000Z"
  });
  assert.equal(created.id, external.id);
  assert.equal(created.origin, "created-here");
  assert.equal(listTokenStudioAssets(storage)[0].origin, "created-here");
});

test("records AstroCrown-created provenance locally but never trusts provenance imported from an archive", () => {
  const source = new MemoryStorage();
  const created = saveTokenStudioAsset(source, {
    network: "solana-devnet",
    mintAddress: MINT_A,
    origin: "created-here"
  }, {
    now: NOW,
    createId: () => "asset-reference-created"
  });
  assert.equal(created.origin, "created-here");

  const archive = exportTokenStudioAssetLibrary(source);
  const destination = new MemoryStorage();
  const imported = importTokenStudioAssetLibrary(destination, archive, {
    now: NOW,
    createId: () => "asset-reference-imported"
  });
  assert.equal(imported.added.length, 1);
  assert.equal(imported.added[0].origin, "external");
  assert.equal(listTokenStudioAssets(destination)[0].origin, "external");
});

test("legacy asset references without provenance remain readable and are treated as external", () => {
  const storage = new MemoryStorage();
  storage.setItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY, JSON.stringify({
    schemaVersion: 1,
    assets: [{
      id: "legacy-devnet-ref",
      network: "solana-devnet",
      mintAddress: MINT_A,
      createdAt: NOW,
      updatedAt: NOW
    }]
  }));
  assert.equal(listTokenStudioAssets(storage)[0].origin, "external");
});

test("stores the same public mint separately for DevNet and Mainnet references", () => {
  const storage = new MemoryStorage();
  const devnet = saveTokenStudioAsset(storage, {
    network: "solana-devnet",
    mintAddress: MINT_A
  }, {
    now: NOW,
    createId: () => "asset-reference-devnet"
  });
  const mainnet = saveTokenStudioAsset(storage, {
    network: "solana-mainnet-beta",
    mintAddress: MINT_A
  }, {
    now: "2026-12-28T02:00:00.000Z",
    createId: () => "asset-reference-mainnet"
  });

  assert.notEqual(devnet.id, mainnet.id);
  assert.deepEqual(
    listTokenStudioAssets(storage).map((item) => [item.network, item.mintAddress]).sort(),
    [
      ["solana-devnet", MINT_A],
      ["solana-mainnet-beta", MINT_A]
    ]
  );

  const archive = exportTokenStudioAssetLibrary(storage);
  const destination = new MemoryStorage();
  const imported = importTokenStudioAssetLibrary(destination, archive, {
    now: NOW,
    createId: (() => {
      let count = 0;
      return () => "asset-reference-imported-" + (++count);
    })()
  });
  assert.equal(imported.added.length, 2);
  assert.deepEqual(
    listTokenStudioAssets(destination).map((item) => item.network).sort(),
    ["solana-devnet", "solana-mainnet-beta"]
  );
});

test("keeps legacy DevNet-only asset references readable without schema migration", () => {
  const storage = new MemoryStorage();
  storage.setItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY, JSON.stringify({
    schemaVersion: 1,
    assets: [{
      id: "legacy-devnet-ref",
      network: "solana-devnet",
      mintAddress: MINT_A,
      createdAt: NOW,
      updatedAt: NOW
    }]
  }));
  const [asset] = listTokenStudioAssets(storage);
  assert.equal(asset.network, "solana-devnet");
  assert.equal(asset.mintAddress, MINT_A);
});

test("links and unlinks an asset reference to a local project without changing provenance", () => {
  const storage = new MemoryStorage();
  const saved = saveTokenStudioAsset(storage, { mintAddress: MINT_A, origin: "external" }, {
    now: NOW, createId: () => "asset-reference-project-link"
  });
  const linked = setTokenStudioAssetProject(storage, saved.id, "project-identifier-0001", {
    now: "2026-12-29T02:00:00.000Z"
  });
  assert.equal(linked.projectId, "project-identifier-0001");
  assert.equal(linked.origin, "external");
  assert.equal(listTokenStudioAssets(storage)[0].projectId, "project-identifier-0001");
  const unchanged = setTokenStudioAssetProject(storage, saved.id, "project-identifier-0001");
  assert.equal(unchanged.updatedAt, linked.updatedAt);
  const unlinked = setTokenStudioAssetProject(storage, saved.id, null, {
    now: "2026-12-29T03:00:00.000Z"
  });
  assert.equal(unlinked.projectId, null);
  assert.equal(unlinked.origin, "external");
  assert.throws(() => setTokenStudioAssetProject(storage, saved.id, "invalid"), /association is invalid/);
  assert.throws(() => setTokenStudioAssetProject(storage, "missing-reference", null), /no longer exists/);
});

test("verified-creation updates preserve or explicitly change an existing local project link", () => {
  const storage = new MemoryStorage();
  const external = saveTokenStudioAsset(storage, {
    mintAddress: MINT_A,
    origin: "external"
  }, {
    now: NOW,
    createId: () => "asset-reference-creation-link"
  });
  setTokenStudioAssetProject(storage, external.id, "project-identifier-first", {
    now: "2026-12-29T01:00:00.000Z"
  });

  const verifiedCreation = saveTokenStudioAsset(storage, {
    mintAddress: MINT_A,
    origin: "created-here",
    projectId: "project-identifier-second"
  }, {
    now: "2026-12-29T02:00:00.000Z"
  });
  assert.equal(verifiedCreation.origin, "created-here");
  assert.equal(verifiedCreation.projectId, "project-identifier-second");

  const repeatedExternalSave = saveTokenStudioAsset(storage, {
    mintAddress: MINT_A,
    origin: "external"
  }, {
    now: "2026-12-29T03:00:00.000Z"
  });
  assert.equal(repeatedExternalSave.origin, "created-here");
  assert.equal(repeatedExternalSave.projectId, "project-identifier-second");

  const explicitUnlink = saveTokenStudioAsset(storage, {
    mintAddress: MINT_A,
    origin: "created-here",
    projectId: null
  }, {
    now: "2026-12-29T04:00:00.000Z"
  });
  assert.equal(explicitUnlink.projectId, null);
});

test("portable asset archives omit project associations and imports never inherit them", () => {
  const source = new MemoryStorage();
  saveTokenStudioAsset(source, {
    mintAddress: MINT_A, origin: "created-here", projectId: "project-identifier-source"
  }, { now: NOW, createId: () => "asset-reference-linked-export" });
  const serializedArchive = JSON.parse(exportTokenStudioAssetLibrary(source));
  assert.equal(Object.hasOwn(serializedArchive.assets[0], "projectId"), false);
  serializedArchive.assets[0].projectId = "project-identifier-target";
  const destination = new MemoryStorage();
  const imported = importTokenStudioAssetLibrary(destination, JSON.stringify(serializedArchive), {
    now: "2026-12-29T04:00:00.000Z",
    createId: () => "asset-reference-imported-linked"
  });
  assert.equal(imported.added[0].origin, "external");
  assert.equal(imported.added[0].projectId, null);
  assert.equal(listTokenStudioAssets(destination)[0].projectId, null);
});

test("rejects unsupported, malformed, oversized and duplicate asset archives", () => {
  assert.throws(() => parseTokenStudioAssetLibrary("not json"), /valid JSON/);
  assert.throws(() => parseTokenStudioAssetLibrary("x".repeat(32769)), /smaller than 32 KB/);
  assert.throws(() => parseTokenStudioAssetLibrary(JSON.stringify({ kind: "wrong", version: 1, assets: [] })), /not a supported/);
  const duplicate = {
    kind: "astro-token-studio-asset-references",
    version: 1,
    exportedAt: NOW,
    assets: [
      { id: "asset-reference-0001", network: "solana-devnet", mintAddress: MINT_A, createdAt: NOW, updatedAt: NOW },
      { id: "asset-reference-0002", network: "solana-devnet", mintAddress: MINT_A, createdAt: NOW, updatedAt: NOW }
    ]
  };
  assert.throws(() => parseTokenStudioAssetLibrary(JSON.stringify(duplicate)), /duplicate identifier or network\/mint pair/);
});

test("corrupt local storage is not overwritten and deletion removes only the selected reference", () => {
  const storage = new MemoryStorage();
  storage.setItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY, "{broken");
  assert.throws(() => saveTokenStudioAsset(storage, { mintAddress: MINT_A }), /invalid JSON and has not been overwritten/);
  assert.equal(storage.raw(TOKEN_STUDIO_ASSETS_STORAGE_KEY), "{broken");

  storage.removeItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY);
  const first = saveTokenStudioAsset(storage, { mintAddress: MINT_A }, {
    now: NOW,
    createId: () => "asset-reference-0001"
  });
  saveTokenStudioAsset(storage, { mintAddress: MINT_B }, {
    now: NOW,
    createId: () => "asset-reference-0002"
  });
  assert.equal(deleteTokenStudioAsset(storage, first.id), true);
  assert.equal(deleteTokenStudioAsset(storage, first.id), false);
  assert.deepEqual(listTokenStudioAssets(storage).map((item) => item.mintAddress), [MINT_B]);
});
