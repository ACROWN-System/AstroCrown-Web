import { isValidSolanaPublicKey } from "./solana-token-config.mjs";

const PROJECTS_KEY = "astrocrown.token-studio.projects.v1";
const MAX_PROJECTS = 25;
const MAX_PROJECT_NAME = 80;
const MAX_SNAPSHOT_BYTES = 32768;
const MAX_WORKSPACE_BYTES = 512000;
const MAX_BLUEPRINT_BYTES = 65536;

const NETWORK_BY_MODE = Object.freeze({
  mainnet: "solana-mainnet-beta",
  testnet: "solana-testnet",
  devnet: "solana-devnet"
});
const ALLOWED_CURRENCIES = new Set(["USDT", "USDC", "SOL"]);
const ALLOWED_PURPOSES = new Set(["", "community", "utility-access", "governance", "rewards", "gaming", "asset-representation", "other"]);

function isRecord(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertStorage(storage) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new TypeError("A readable and writable browser storage object is required.");
  }
}

function normalizeName(value) {
  if (typeof value !== "string") throw new TypeError("Enter a name for this project.");
  const name = value.trim();
  if (!name || name.length > MAX_PROJECT_NAME || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new Error("Project names must contain 1–80 visible characters.");
  }
  return name;
}

function normalizeTimestamp(value) {
  const date = value === undefined ? new Date() : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("The project timestamp is invalid.");
  return date.toISOString();
}

function makeProjectId() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  if (typeof cryptoApi?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  throw new Error("Secure random project identifiers are unavailable in this browser.");
}

function validateSnapshot(snapshot) {
  if (!isRecord(snapshot) || ![3, 4, 5].includes(snapshot.version) || snapshot.chain !== "solana") {
    throw new Error("This project does not use a supported Token Studio draft format.");
  }
  if (!Object.hasOwn(NETWORK_BY_MODE, snapshot.mode)) {
    throw new Error("The project uses an unsupported Solana operating mode.");
  }
  if (typeof snapshot.savedAt !== "string" || !Number.isFinite(Date.parse(snapshot.savedAt))) {
    throw new Error("The project save timestamp is invalid.");
  }
  const purpose = snapshot.version === 3 ? "" : snapshot.purpose;
  if (typeof purpose !== "string" || !ALLOWED_PURPOSES.has(purpose)) {
    throw new Error("The project purpose selection is invalid.");
  }

  const token = snapshot.token;
  if (!isRecord(token)) throw new Error("The project token configuration is missing.");
  const initialRecipientAddress = token.initialRecipientAddress ?? "";
  if (typeof initialRecipientAddress !== "string" || initialRecipientAddress.length > 44
    || (initialRecipientAddress !== "" && !isValidSolanaPublicKey(initialRecipientAddress))) {
    throw new Error("The project initial recipient must be a valid 32-byte Solana public address or left as the transaction signer.");
  }
  const fieldLimits = {
    name: 32,
    symbol: 10,
    initialSupply: 256,
    mintAuthorityPolicy: 64,
    freezeAuthority: 64,
    metadataUri: 200
  };
  for (const [field, limit] of Object.entries(fieldLimits)) {
    if (typeof token[field] !== "string" || token[field].length > limit) {
      throw new Error("The project contains an invalid token field: " + field + ".");
    }
  }
  if (!Number.isInteger(token.decimals) || token.decimals < 0 || token.decimals > 9) {
    throw new Error("The project decimals are outside the supported Solana draft range.");
  }
  if (!["retain", "revoke-after-initial-mint"].includes(token.mintAuthorityPolicy)
    || !["none", "creator"].includes(token.freezeAuthority)) {
    throw new Error("The project contains an unsupported authority policy.");
  }
  if (token.network !== NETWORK_BY_MODE[snapshot.mode]) {
    throw new Error("The selected mode and network do not match.");
  }
  let declaredPrice = null;
  if (snapshot.declaredPrice !== null) {
    if (!isRecord(snapshot.declaredPrice)
      || typeof snapshot.declaredPrice.amount !== "string"
      || snapshot.declaredPrice.amount.length > 64
      || !ALLOWED_CURRENCIES.has(snapshot.declaredPrice.currency)) {
      throw new Error("The project contains an invalid reference-price configuration.");
    }
    declaredPrice = {
      amount: snapshot.declaredPrice.amount,
      currency: snapshot.declaredPrice.currency
    };
  }

  if (!isRecord(snapshot.optionalFeatures)) throw new Error("The project feature selection is invalid.");
  const optionalFeatures = {};
  for (const [key, value] of Object.entries(snapshot.optionalFeatures)) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(key) || typeof value !== "boolean") {
      throw new Error("The project contains an invalid optional-feature selection.");
    }
    optionalFeatures[key] = value;
  }
  if (typeof snapshot.preferredDomain !== "string" || snapshot.preferredDomain.length > 253) {
    throw new Error("The project preferred-domain field is invalid.");
  }
  if (!isRecord(snapshot.mediaSelections)) throw new Error("The project media selection is invalid.");
  const mediaSelections = {};
  for (const field of ["logoFormat", "animationFormat"]) {
    const value = snapshot.mediaSelections[field] ?? "";
    if (typeof value !== "string" || value.length > 40) {
      throw new Error("The project contains an invalid media selection.");
    }
    mediaSelections[field] = value;
  }

  const sanitized = {
    version: 5,
    savedAt: normalizeTimestamp(snapshot.savedAt),
    purpose,
    mode: snapshot.mode,
    chain: "solana",
    token: {
      name: token.name,
      symbol: token.symbol,
      decimals: token.decimals,
      initialSupply: token.initialSupply,
      mintAuthorityPolicy: token.mintAuthorityPolicy,
      freezeAuthority: token.freezeAuthority,
      metadataUri: token.metadataUri,
      network: token.network,
      initialRecipientAddress
    },
    declaredPrice,
    optionalFeatures,
    preferredDomain: snapshot.preferredDomain,
    mediaSelections
  };
  if (JSON.stringify(sanitized).length > MAX_SNAPSHOT_BYTES) {
    throw new Error("The project exceeds the local draft size limit.");
  }
  return sanitized;
}

function readWorkspace(storage) {
  assertStorage(storage);
  const raw = storage.getItem(PROJECTS_KEY);
  if (raw === null) return { schemaVersion: 1, projects: [] };
  if (typeof raw !== "string" || raw.length > MAX_WORKSPACE_BYTES) {
    throw new Error("The local Token Studio workspace exceeds its storage limit. Export or remove older drafts before continuing.");
  }
  let workspace;
  try { workspace = JSON.parse(raw); } catch {
    throw new Error("The local Token Studio workspace could not be read. It has not been overwritten.");
  }
  if (!isRecord(workspace) || workspace.schemaVersion !== 1 || !Array.isArray(workspace.projects)
    || workspace.projects.length > MAX_PROJECTS) {
    throw new Error("The local Token Studio workspace has an unsupported or invalid format. It has not been overwritten.");
  }
  const ids = new Set();
  const names = new Set();
  const projects = workspace.projects.map((project) => {
    if (!isRecord(project) || typeof project.id !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(project.id)) {
      throw new Error("A saved project identifier is invalid. The workspace has not been overwritten.");
    }
    if (ids.has(project.id)) throw new Error("The local workspace contains duplicate project identifiers.");
    ids.add(project.id);
    const name = normalizeName(project.name);
    const normalizedName = name.toLocaleLowerCase();
    if (names.has(normalizedName)) throw new Error("The local workspace contains duplicate project names.");
    names.add(normalizedName);
    const archivedAt = project.archivedAt === undefined || project.archivedAt === null
      ? null
      : normalizeTimestamp(project.archivedAt);
    return {
      id: project.id,
      name,
      createdAt: normalizeTimestamp(project.createdAt),
      updatedAt: normalizeTimestamp(project.updatedAt),
      archivedAt,
      snapshot: validateSnapshot(project.snapshot)
    };
  });
  return { schemaVersion: 1, projects };
}

function writeWorkspace(storage, workspace) {
  const serialized = JSON.stringify(workspace);
  if (serialized.length > MAX_WORKSPACE_BYTES) {
    throw new Error("The local Token Studio workspace is full. Export or delete an older project before saving.");
  }
  storage.setItem(PROJECTS_KEY, serialized);
}

export function listTokenStudioProjects(storage) {
  return readWorkspace(storage).projects
    .map(({ id, name, createdAt, updatedAt, archivedAt }) => ({ id, name, createdAt, updatedAt, archivedAt }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getTokenStudioProject(storage, id) {
  if (typeof id !== "string" || !id) return null;
  return readWorkspace(storage).projects.find((project) => project.id === id) ?? null;
}

export function saveTokenStudioProject(storage, input, options = {}) {
  if (!isRecord(input)) throw new TypeError("Project details are required.");
  const workspace = readWorkspace(storage);
  const name = normalizeName(input.name);
  const snapshot = validateSnapshot(input.snapshot);
  const now = normalizeTimestamp(options.now);
  const existingIndex = input.id ? workspace.projects.findIndex((project) => project.id === input.id) : -1;
  if (input.id && existingIndex < 0) throw new Error("This saved project no longer exists. Refresh the project list before saving.");
  if (workspace.projects.some((project) => project.name.toLocaleLowerCase() === name.toLocaleLowerCase()
    && project.id !== input.id)) {
    throw new Error("A project with that name already exists. Choose a different name.");
  }

  let id;
  let createdAt = now;
  if (existingIndex >= 0) {
    id = workspace.projects[existingIndex].id;
    createdAt = workspace.projects[existingIndex].createdAt;
  } else {
    if (workspace.projects.length >= MAX_PROJECTS) {
      throw new Error("This browser already has the maximum of 25 saved projects. Export or delete one before creating another.");
    }
    id = typeof options.createId === "function" ? options.createId() : makeProjectId();
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(id)
      || workspace.projects.some((project) => project.id === id)) {
      throw new Error("A unique secure project identifier could not be created.");
    }
  }

  const archivedAt = existingIndex >= 0 ? workspace.projects[existingIndex].archivedAt : null;
  const project = { id, name, createdAt, updatedAt: now, archivedAt, snapshot };
  if (existingIndex >= 0) workspace.projects[existingIndex] = project;
  else workspace.projects.push(project);
  writeWorkspace(storage, workspace);
  return project;
}

export function duplicateTokenStudioProject(storage, id, options = {}) {
  const workspace = readWorkspace(storage);
  const source = workspace.projects.find((project) => project.id === id);
  if (!source) throw new Error("The selected project no longer exists.");
  if (workspace.projects.length >= MAX_PROJECTS) {
    throw new Error("This browser already has the maximum of 25 saved projects. Export or delete one before duplicating.");
  }

  const now = normalizeTimestamp(options.now);
  let name = "";
  for (let attempt = 1; attempt <= 10000; attempt += 1) {
    const suffix = attempt === 1 ? " copy" : " copy " + attempt;
    const base = source.name.slice(0, MAX_PROJECT_NAME - suffix.length).trimEnd();
    const candidate = normalizeName((base || "Token project") + suffix);
    if (!workspace.projects.some((project) => project.name.toLocaleLowerCase() === candidate.toLocaleLowerCase())) {
      name = candidate;
      break;
    }
  }
  if (!name) throw new Error("A unique duplicate project name could not be created.");

  const newId = typeof options.createId === "function" ? options.createId() : makeProjectId();
  if (typeof newId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(newId)
    || workspace.projects.some((project) => project.id === newId)) {
    throw new Error("A unique secure project identifier could not be created.");
  }

  const project = {
    id: newId,
    name,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    snapshot: validateSnapshot({ ...source.snapshot, savedAt: now })
  };
  workspace.projects.push(project);
  writeWorkspace(storage, workspace);
  return project;
}

function updateTokenStudioProjectArchiveState(storage, id, archived, options = {}) {
  if (typeof id !== "string" || !id) return false;
  const workspace = readWorkspace(storage);
  const project = workspace.projects.find((item) => item.id === id);
  if (!project || Boolean(project.archivedAt) === archived) return false;
  const now = normalizeTimestamp(options.now);
  project.archivedAt = archived ? now : null;
  project.updatedAt = now;
  writeWorkspace(storage, workspace);
  return true;
}

export function archiveTokenStudioProject(storage, id, options = {}) {
  return updateTokenStudioProjectArchiveState(storage, id, true, options);
}

export function restoreTokenStudioProject(storage, id, options = {}) {
  return updateTokenStudioProjectArchiveState(storage, id, false, options);
}

export function deleteTokenStudioProject(storage, id) {
  if (typeof id !== "string" || !id) return false;
  const workspace = readWorkspace(storage);
  const nextProjects = workspace.projects.filter((project) => project.id !== id);
  if (nextProjects.length === workspace.projects.length) return false;
  workspace.projects = nextProjects;
  writeWorkspace(storage, workspace);
  return true;
}

export function exportTokenStudioBlueprint(project, exportedAt = new Date().toISOString()) {
  if (!isRecord(project)) throw new TypeError("A saved project is required for export.");
  const blueprint = {
    schema: "astrocrown.token-blueprint",
    version: 1,
    exportedAt: normalizeTimestamp(exportedAt),
    name: normalizeName(project.name),
    snapshot: validateSnapshot(project.snapshot)
  };
  return JSON.stringify(blueprint, null, 2);
}

export function parseTokenStudioBlueprint(serialized) {
  if (typeof serialized !== "string" || serialized.length > MAX_BLUEPRINT_BYTES) {
    throw new Error("The Token Blueprint file is empty or exceeds the 64 KB import limit.");
  }
  let blueprint;
  try { blueprint = JSON.parse(serialized); } catch {
    throw new Error("The selected file is not valid JSON.");
  }
  if (!isRecord(blueprint) || blueprint.schema !== "astrocrown.token-blueprint" || blueprint.version !== 1) {
    throw new Error("The selected file is not a supported AstroCrown Token Blueprint.");
  }
  return {
    name: normalizeName(blueprint.name),
    snapshot: validateSnapshot(blueprint.snapshot)
  };
}

export const TOKEN_STUDIO_PROJECTS_STORAGE_KEY = PROJECTS_KEY;
