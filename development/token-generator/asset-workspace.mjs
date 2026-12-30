import { isValidSolanaPublicKey } from "./solana-token-config.mjs";

export const TOKEN_STUDIO_ASSETS_STORAGE_KEY = "astrocrown.token-studio.assets.v1";
export const TOKEN_STUDIO_ASSET_ARCHIVE_KIND = "astro-token-studio-asset-references";
export const TOKEN_STUDIO_ASSET_NETWORKS = Object.freeze([
  "solana-devnet",
  "solana-mainnet-beta"
]);
const SUPPORTED_ASSET_NETWORKS = new Set(TOKEN_STUDIO_ASSET_NETWORKS);
const MAX_ASSETS = 25;
const MAX_STORAGE_BYTES = 32768;
const MAX_ARCHIVE_BYTES = 32768;

function isRecord(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeTimestamp(value) {
  const date = value === undefined ? new Date() : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("The asset reference timestamp is invalid.");
  return date.toISOString();
}

function makeId() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  if (typeof cryptoApi?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  throw new Error("Secure random asset identifiers are unavailable in this browser.");
}

function validateReference(value) {
  if (!isRecord(value) || !SUPPORTED_ASSET_NETWORKS.has(value.network)
    || !isValidSolanaPublicKey(value.mintAddress)
    || (value.origin !== undefined && !["created-here", "external"].includes(value.origin))
    || (value.projectId !== undefined && value.projectId !== null
      && (typeof value.projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(value.projectId)))
    || typeof value.id !== "string" || !/^[A-Za-z0-9-]{8,80}$/.test(value.id)) {
    throw new Error("The local asset reference is invalid or uses an unsupported network.");
  }
  return Object.freeze({
    id: value.id,
    network: value.network,
    mintAddress: value.mintAddress,
    origin: value.origin === undefined ? "external" : value.origin,
    projectId: value.projectId ?? null,
    createdAt: normalizeTimestamp(value.createdAt),
    updatedAt: normalizeTimestamp(value.updatedAt)
  });
}

function readReferences(storage) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new TypeError("A readable and writable browser storage object is required.");
  }
  const raw = storage.getItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY);
  if (raw === null) return [];
  if (typeof raw !== "string" || raw.length > MAX_STORAGE_BYTES) {
    throw new Error("The local asset-reference list exceeds its storage limit. Export or remove references before continuing.");
  }
  let parsed;
  try { parsed = JSON.parse(raw); } catch {
    throw new Error("The local asset-reference list is invalid JSON and has not been overwritten.");
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== 1 || !Array.isArray(parsed.assets)
    || parsed.assets.length > MAX_ASSETS) {
    throw new Error("The local asset-reference list has an unsupported format and has not been overwritten.");
  }
  const ids = new Set();
  const mints = new Set();
  return parsed.assets.map((item) => {
    const reference = validateReference(item);
    const mintKey = reference.network + ":" + reference.mintAddress;
    if (ids.has(reference.id) || mints.has(mintKey)) {
      throw new Error("The local asset-reference list contains a duplicate identifier or network/mint pair.");
    }
    ids.add(reference.id);
    mints.add(mintKey);
    return reference;
  });
}

function writeReferences(storage, assets) {
  const payload = JSON.stringify({ schemaVersion: 1, assets });
  if (payload.length > MAX_STORAGE_BYTES) throw new Error("The local asset-reference list exceeds its storage limit.");
  storage.setItem(TOKEN_STUDIO_ASSETS_STORAGE_KEY, payload);
}

export function listTokenStudioAssets(storage) {
  return Object.freeze(readReferences(storage).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
}

export function saveTokenStudioAsset(storage, {
  id = null,
  network = "solana-devnet",
  mintAddress,
  origin = "external",
  projectId
}, {
  now,
  createId = makeId
} = {}) {
  if (!SUPPORTED_ASSET_NETWORKS.has(network) || !isValidSolanaPublicKey(mintAddress)) {
    throw new Error("Only a valid Classic SPL mint address on a supported Solana network can be saved in this asset workspace.");
  }
  if (!["created-here", "external"].includes(origin)) {
    throw new Error("The asset provenance marker is invalid.");
  }
  if (projectId !== undefined && projectId !== null
    && (typeof projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(projectId))) {
    throw new Error("The local project association is invalid.");
  }
  const assets = readReferences(storage);
  const existingByMint = assets.find((item) =>
    item.network === network && item.mintAddress === mintAddress
  );
  if (existingByMint) {
    const nextOrigin = origin === "created-here" ? "created-here" : existingByMint.origin;
    const nextProjectId = projectId === undefined ? existingByMint.projectId : projectId;
    if (nextOrigin !== existingByMint.origin || nextProjectId !== existingByMint.projectId) {
      const updated = validateReference({
        ...existingByMint,
        origin: nextOrigin,
        projectId: nextProjectId,
        updatedAt: normalizeTimestamp(now)
      });
      writeReferences(storage, assets.map((item) => item.id === existingByMint.id ? updated : item));
      return updated;
    }
    return existingByMint;
  }
  if (assets.length >= MAX_ASSETS) throw new Error("The local asset workspace is full. Export or remove an asset reference before adding another.");
  const timestamp = normalizeTimestamp(now);
  const reference = validateReference({
    id: id ?? createId(),
    network,
    mintAddress,
    origin,
    projectId: projectId ?? null,
    createdAt: timestamp,
    updatedAt: timestamp
  });
  if (assets.some((item) => item.id === reference.id)) {
    throw new Error("The asset reference identifier already exists.");
  }
  assets.push(reference);
  writeReferences(storage, assets);
  return reference;
}

export function setTokenStudioAssetProject(storage, id, projectId, { now } = {}) {
  if (typeof id !== "string" || !id) throw new TypeError("A saved asset reference must be selected.");
  if (projectId !== null
    && (typeof projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(projectId))) {
    throw new Error("The local project association is invalid.");
  }
  const assets = readReferences(storage);
  const current = assets.find((item) => item.id === id);
  if (!current) throw new Error("The selected asset reference no longer exists.");
  if (current.projectId === projectId) return current;
  const updated = validateReference({
    ...current,
    projectId,
    updatedAt: normalizeTimestamp(now)
  });
  writeReferences(storage, assets.map((item) => item.id === id ? updated : item));
  return updated;
}

/**
 * Remove only the local project pointer from asset references when that
 * project is deleted. The public mint reference and its provenance remain.
 */
export function unlinkTokenStudioAssetsFromProject(storage, projectId, { now } = {}) {
  if (typeof projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(projectId)) {
    throw new Error("The local project association is invalid.");
  }
  const assets = readReferences(storage);
  const linkedCount = assets.filter((item) => item.projectId === projectId).length;
  if (!linkedCount) return 0;
  const timestamp = normalizeTimestamp(now);
  writeReferences(storage, assets.map((item) => item.projectId === projectId
    ? validateReference({ ...item, projectId: null, updatedAt: timestamp })
    : item));
  return linkedCount;
}

export function deleteTokenStudioAsset(storage, id) {
  const assets = readReferences(storage);
  const next = assets.filter((item) => item.id !== id);
  if (next.length === assets.length) return false;
  writeReferences(storage, next);
  return true;
}

export function exportTokenStudioAssetLibrary(storage) {
  const assets = listTokenStudioAssets(storage);
  const archive = {
    kind: TOKEN_STUDIO_ASSET_ARCHIVE_KIND,
    version: 1,
    exportedAt: new Date().toISOString(),
    assets: assets.map(({ id, network, mintAddress, origin, createdAt, updatedAt }) => ({
      id, network, mintAddress, origin, createdAt, updatedAt
    }))
  };
  const serialized = JSON.stringify(archive, null, 2);
  if (serialized.length > MAX_ARCHIVE_BYTES) throw new Error("The exported asset-reference archive exceeds the 32 KB limit.");
  return serialized;
}

export function parseTokenStudioAssetLibrary(serialized) {
  if (typeof serialized !== "string" || serialized.length > MAX_ARCHIVE_BYTES) {
    throw new Error("The asset-reference archive must be a file smaller than 32 KB.");
  }
  let parsed;
  try { parsed = JSON.parse(serialized); } catch {
    throw new Error("The selected asset-reference file is not valid JSON.");
  }
  if (!isRecord(parsed) || parsed.kind !== TOKEN_STUDIO_ASSET_ARCHIVE_KIND
    || parsed.version !== 1 || !Array.isArray(parsed.assets) || parsed.assets.length > MAX_ASSETS) {
    throw new Error("The selected file is not a supported AstroCrown Token Studio asset-reference archive.");
  }
  const ids = new Set();
  const mints = new Set();
  const assets = parsed.assets.map((item) => {
    const portableItem = isRecord(item) ? { ...item, projectId: null } : item;
    const reference = validateReference(portableItem);
    const mintKey = reference.network + ":" + reference.mintAddress;
    if (ids.has(reference.id) || mints.has(mintKey)) {
      throw new Error("The asset-reference archive contains a duplicate identifier or network/mint pair.");
    }
    ids.add(reference.id);
    mints.add(mintKey);
    return reference;
  });
  return Object.freeze(assets);
}

export function importTokenStudioAssetLibrary(storage, serialized, options = {}) {
  const imported = parseTokenStudioAssetLibrary(serialized);
  const assets = readReferences(storage);
  const byMint = new Set(assets.map((item) => item.network + ":" + item.mintAddress));
  const byId = new Set(assets.map((item) => item.id));
  const added = [];
  for (const reference of imported) {
    const mintKey = reference.network + ":" + reference.mintAddress;
    if (byMint.has(mintKey)) continue;
    if (assets.length >= MAX_ASSETS) {
      throw new Error("The local asset workspace is full. Remove or export references before importing this archive.");
    }
    const timestamp = normalizeTimestamp(options.now);
    const next = validateReference({
      ...reference,
      origin: "external",
      projectId: null,
      id: options.createId ? options.createId() : makeId(),
      createdAt: timestamp,
      updatedAt: timestamp
    });
    if (byId.has(next.id)) throw new Error("The imported asset reference identifier already exists.");
    assets.push(next);
    byMint.add(next.network + ":" + next.mintAddress);
    byId.add(next.id);
    added.push(next);
  }
  if (added.length) writeReferences(storage, assets);
  return Object.freeze({ added: Object.freeze(added), assets: Object.freeze(assets) });
}
