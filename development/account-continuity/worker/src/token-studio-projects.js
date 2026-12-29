const MAX_PROJECTS = 25;
const MAX_PROJECT_BYTES = 40960;
const MAX_WORKSPACE_BYTES = 512000;
const MAX_SNAPSHOT_BYTES = 32768;
const MAX_DEPLOYMENTS = 10;
const U64_MAX = (1n << 64n) - 1n;
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const NETWORK_BY_MODE = Object.freeze({
  mainnet: "solana-mainnet-beta",
  testnet: "solana-testnet",
  devnet: "solana-devnet"
});
const PURPOSES = new Set(["", "community", "utility-access", "governance", "rewards", "gaming", "asset-representation", "other"]);
const CURRENCIES = new Set(["USDT", "USDC", "SOL"]);

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function error(status, message) {
  const value = new Error(message);
  value.status = status;
  return value;
}
function exactKeys(value, allowed, label) {
  if (!record(value) || Object.keys(value).some(key => !allowed.includes(key))) {
    throw error(400, label + " contains an unsupported field or shape.");
  }
}
function timestamp(value, label) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw error(400, label + " must be a valid timestamp.");
  }
  return new Date(value).toISOString();
}
function base58Length(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 90) return 0;
  let number = 0n;
  for (const char of value) {
    const digit = BASE58.indexOf(char);
    if (digit < 0) return 0;
    number = number * 58n + BigInt(digit);
  }
  let bytes = 0;
  while (number > 0n) {
    bytes += 1;
    number >>= 8n;
  }
  for (const char of value) {
    if (char !== "1") break;
    bytes += 1;
  }
  return bytes;
}
function publicKey(value, label) {
  if (base58Length(value) !== 32) throw error(400, label + " must be a valid Solana public address.");
  return value;
}
function normalizeDeployment(value) {
  exactKeys(value, [
    "network", "mintAddress", "signature", "verifiedAt", "finalizedSlot",
    "name", "symbol", "decimals", "supplyBaseUnits", "transactionSigner",
    "recipientAddress", "mintAuthorityAddress", "freezeAuthorityAddress",
    "metadataAddress", "associatedTokenAddress"
  ], "A deployment reference");
  if (value.network !== "solana-devnet") throw error(400, "Only verified Solana DevNet deployment references can be stored in this release.");
  publicKey(value.mintAddress, "The deployment mint");
  if (typeof value.signature !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(value.signature)) {
    throw error(400, "The deployment transaction signature is invalid.");
  }
  const verifiedAt = timestamp(value.verifiedAt, "The deployment verification time");
  if (!Number.isSafeInteger(value.finalizedSlot) || value.finalizedSlot < 0) throw error(400, "The deployment finalized slot is invalid.");
  if (typeof value.name !== "string" || !value.name.trim() || new TextEncoder().encode(value.name).length > 32
    || typeof value.symbol !== "string" || !/^[A-Z0-9._-]{1,10}$/.test(value.symbol)) {
    throw error(400, "The deployment token identity is invalid.");
  }
  if (!Number.isInteger(value.decimals) || value.decimals < 0 || value.decimals > 9
    || typeof value.supplyBaseUnits !== "string" || !/^\d{1,20}$/.test(value.supplyBaseUnits)
    || BigInt(value.supplyBaseUnits) > U64_MAX) {
    throw error(400, "The deployment supply or decimals are invalid.");
  }
  for (const field of ["transactionSigner", "recipientAddress", "metadataAddress"]) publicKey(value[field], "The deployment " + field);
  for (const field of ["mintAuthorityAddress", "freezeAuthorityAddress"]) {
    if (value[field] !== null) publicKey(value[field], "The deployment " + field);
  }
  if (value.supplyBaseUnits === "0" ? value.associatedTokenAddress !== null : base58Length(value.associatedTokenAddress) !== 32) {
    throw error(400, "The deployment recipient token-account reference is invalid.");
  }
  return {
    network: value.network,
    mintAddress: value.mintAddress,
    signature: value.signature,
    verifiedAt,
    finalizedSlot: value.finalizedSlot,
    name: value.name.trim(),
    symbol: value.symbol,
    decimals: value.decimals,
    supplyBaseUnits: value.supplyBaseUnits,
    transactionSigner: value.transactionSigner,
    recipientAddress: value.recipientAddress,
    mintAuthorityAddress: value.mintAuthorityAddress,
    freezeAuthorityAddress: value.freezeAuthorityAddress,
    metadataAddress: value.metadataAddress,
    associatedTokenAddress: value.associatedTokenAddress
  };
}
function normalizeSnapshot(value) {
  exactKeys(value, [
    "version", "savedAt", "purpose", "mode", "chain", "token", "declaredPrice",
    "optionalFeatures", "preferredDomain", "mediaSelections"
  ], "The project snapshot");
  if (value.version !== 5 || value.chain !== "solana" || !Object.hasOwn(NETWORK_BY_MODE, value.mode)) {
    throw error(400, "The project snapshot uses an unsupported format, chain or environment.");
  }
  const savedAt = timestamp(value.savedAt, "The project save time");
  if (typeof value.purpose !== "string" || !PURPOSES.has(value.purpose)) throw error(400, "The project purpose is invalid.");
  exactKeys(value.token, [
    "name", "symbol", "decimals", "initialSupply", "mintAuthorityPolicy",
    "freezeAuthority", "metadataUri", "network", "initialRecipientAddress"
  ], "The token configuration");
  const token = value.token;
  for (const [field, max] of Object.entries({ name: 32, symbol: 10, initialSupply: 256, mintAuthorityPolicy: 64, freezeAuthority: 64, metadataUri: 200 })) {
    if (typeof token[field] !== "string" || token[field].length > max) throw error(400, "The token " + field + " field is invalid.");
  }
  if (!Number.isInteger(token.decimals) || token.decimals < 0 || token.decimals > 9) throw error(400, "Token decimals are outside the supported range.");
  if (!["retain", "revoke-after-initial-mint"].includes(token.mintAuthorityPolicy)
    || !["none", "creator"].includes(token.freezeAuthority)) throw error(400, "The token authority settings are invalid.");
  if (token.network !== NETWORK_BY_MODE[value.mode]) throw error(400, "The selected environment and token network do not match.");
  const initialRecipientAddress = token.initialRecipientAddress ?? "";
  if (typeof initialRecipientAddress !== "string" || initialRecipientAddress.length > 44
    || (initialRecipientAddress !== "" && base58Length(initialRecipientAddress) !== 32)) {
    throw error(400, "The initial recipient must be a valid Solana public address or blank.");
  }
  let declaredPrice = null;
  if (value.declaredPrice !== null) {
    exactKeys(value.declaredPrice, ["amount", "currency"], "The declared reference price");
    if (typeof value.declaredPrice.amount !== "string" || value.declaredPrice.amount.length > 64
      || !CURRENCIES.has(value.declaredPrice.currency)) throw error(400, "The declared reference price is invalid.");
    declaredPrice = { amount: value.declaredPrice.amount, currency: value.declaredPrice.currency };
  }
  if (!record(value.optionalFeatures)) throw error(400, "The optional feature selection is invalid.");
  const optionalFeatures = {};
  for (const [key, enabled] of Object.entries(value.optionalFeatures)) {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(key) || typeof enabled !== "boolean") throw error(400, "An optional feature selection is invalid.");
    optionalFeatures[key] = enabled;
  }
  if (typeof value.preferredDomain !== "string" || value.preferredDomain.length > 253) throw error(400, "The preferred domain is invalid.");
  exactKeys(value.mediaSelections, ["logoFormat", "animationFormat"], "The media selection");
  const mediaSelections = {};
  for (const field of ["logoFormat", "animationFormat"]) {
    const item = value.mediaSelections[field] ?? "";
    if (typeof item !== "string" || item.length > 40) throw error(400, "A media format selection is invalid.");
    mediaSelections[field] = item;
  }
  const normalized = {
    version: 5,
    savedAt,
    purpose: value.purpose,
    mode: value.mode,
    chain: "solana",
    token: { ...token, initialRecipientAddress },
    declaredPrice,
    optionalFeatures,
    preferredDomain: value.preferredDomain,
    mediaSelections
  };
  if (new TextEncoder().encode(JSON.stringify(normalized)).length > MAX_SNAPSHOT_BYTES) {
    throw error(413, "The project snapshot exceeds the 32 KB limit.");
  }
  return normalized;
}
export function validateTokenStudioProjectInput(projectId, input, now = new Date()) {
  if (typeof projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(projectId)) throw error(400, "The Token Studio project identifier is invalid.");
  exactKeys(input, ["name", "createdAt", "archivedAt", "deployments", "snapshot"], "The Token Studio project");
  if (typeof input.name !== "string") throw error(400, "Enter a project name.");
  const name = input.name.trim();
  if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) throw error(400, "Project names must contain 1–80 visible characters.");
  const createdAt = timestamp(input.createdAt, "The project creation time");
  const archivedAt = input.archivedAt === null ? null : timestamp(input.archivedAt, "The project archive time");
  if (!Array.isArray(input.deployments) || input.deployments.length > MAX_DEPLOYMENTS) throw error(400, "The deployment history is invalid or too large.");
  const deployments = input.deployments.map(normalizeDeployment);
  const signatures = new Set();
  const mints = new Set();
  for (const deployment of deployments) {
    if (signatures.has(deployment.signature) || mints.has(deployment.mintAddress)) throw error(400, "The project contains duplicate deployment references.");
    signatures.add(deployment.signature);
    mints.add(deployment.mintAddress);
  }
  const snapshot = normalizeSnapshot(input.snapshot);
  const updatedAt = new Date(now).toISOString();
  const project = { id: projectId, name, createdAt, updatedAt, archivedAt, deployments, snapshot };
  const json = JSON.stringify(project);
  const bytes = new TextEncoder().encode(json).length;
  if (bytes > MAX_PROJECT_BYTES) throw error(413, "The project exceeds the 40 KB storage limit.");
  return { project, json, bytes };
}
function normalizeExpectedRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 2147483646) throw error(400, "The expected project revision is invalid.");
  return value;
}
function parseStoredRow(row) {
  if (!row) return null;
  let project;
  try { project = JSON.parse(row.project_json); } catch { throw error(500, "A stored Token Studio project could not be read."); }
  return {
    project,
    revision: Number(row.revision),
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || null
  };
}
function assertAccountId(value) {
  if (typeof value !== "string" || !value || value.length > 128) throw error(500, "The authenticated account context is invalid.");
}
export async function listAccountTokenStudioProjects(db, accountId) {
  assertAccountId(accountId);
  const result = await db.prepare(
    "SELECT project_id,project_name,revision,updated_at,archived_at,deleted_at FROM token_studio_projects WHERE account_id = ? ORDER BY updated_at DESC,project_id"
  ).bind(accountId).all();
  return (result.results || []).map(row => ({
    projectId: row.project_id,
    name: row.project_name,
    revision: Number(row.revision),
    updatedAt: row.updated_at,
    archivedAt: row.archived_at || null,
    deletedAt: row.deleted_at || null
  }));
}
export async function getAccountTokenStudioProject(db, accountId, projectId) {
  assertAccountId(accountId);
  if (typeof projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(projectId)) throw error(400, "The Token Studio project identifier is invalid.");
  const row = await db.prepare(
    "SELECT project_json,revision,updated_at,deleted_at FROM token_studio_projects WHERE account_id = ? AND project_id = ?"
  ).bind(accountId, projectId).first();
  if (!row || row.deleted_at) throw error(404, "The Token Studio project was not found in this account.");
  return parseStoredRow(row);
}
export async function saveAccountTokenStudioProject(db, accountId, projectId, expectedRevisionValue, input, now = new Date()) {
  assertAccountId(accountId);
  const expectedRevision = normalizeExpectedRevision(expectedRevisionValue);
  const normalized = validateTokenStudioProjectInput(projectId, input, now);
  const updatedAt = normalized.project.updatedAt;
  const archivedAt = normalized.project.archivedAt;
  if (expectedRevision === 0) {
    let result;
    try {
      result = await db.prepare(
      "INSERT INTO token_studio_projects(account_id,project_id,project_name,project_json,revision,created_at,updated_at,archived_at) " +
      "SELECT ?,?,?,?,?,?,?,? WHERE " +
      "(SELECT COUNT(*) FROM token_studio_projects WHERE account_id = ? AND deleted_at IS NULL) < ? AND " +
      "(SELECT COALESCE(SUM(length(CAST(project_json AS BLOB))),0) FROM token_studio_projects WHERE account_id = ? AND deleted_at IS NULL) + length(CAST(? AS BLOB)) <= ?"
    ).bind(
      accountId, projectId, normalized.project.name, normalized.json, 1, normalized.project.createdAt, updatedAt, archivedAt,
      accountId, MAX_PROJECTS, accountId, normalized.json, MAX_WORKSPACE_BYTES
      ).run();
    } catch (cause) {
      const message = String(cause?.message || "");
      if (message.includes("UNIQUE constraint failed")) throw error(409, "A Token Studio project with this identifier or name already exists in the account.");
      throw cause;
    }
    if (Number(result.meta?.changes || 0) !== 1) throw error(413, "The Account Token Studio workspace is full or the project limit has been reached.");
  } else {
    const current = await db.prepare(
      "SELECT revision,deleted_at FROM token_studio_projects WHERE account_id = ? AND project_id = ?"
    ).bind(accountId, projectId).first();
    if (!current || current.deleted_at) throw error(404, "The Token Studio project was not found in this account.");
    if (Number(current.revision) !== expectedRevision) throw error(409, "This project changed on another device. Review the latest version before saving again.");
    let result;
    try {
      result = await db.prepare(
      "UPDATE token_studio_projects SET project_name = ?,project_json = ?,revision = revision + 1,updated_at = ?,archived_at = ? " +
      "WHERE account_id = ? AND project_id = ? AND revision = ? AND deleted_at IS NULL AND " +
      "(SELECT COALESCE(SUM(length(CAST(project_json AS BLOB))),0) FROM token_studio_projects WHERE account_id = ? AND deleted_at IS NULL AND project_id <> ?) + length(CAST(? AS BLOB)) <= ?"
    ).bind(
      normalized.project.name, normalized.json, updatedAt, archivedAt, accountId, projectId, expectedRevision,
      accountId, projectId, normalized.json, MAX_WORKSPACE_BYTES
      ).run();
    } catch (cause) {
      const message = String(cause?.message || "");
      if (message.includes("UNIQUE constraint failed")) throw error(409, "A Token Studio project with this name already exists in the account.");
      throw cause;
    }
    if (Number(result.meta?.changes || 0) !== 1) throw error(409, "This project changed or the Account Token Studio workspace reached its storage limit. Refresh before retrying.");
  }
  return getAccountTokenStudioProject(db, accountId, projectId);
}
export async function deleteAccountTokenStudioProject(db, accountId, projectId, expectedRevisionValue, now = new Date()) {
  assertAccountId(accountId);
  const expectedRevision = normalizeExpectedRevision(expectedRevisionValue);
  if (expectedRevision < 1) throw error(400, "A current project revision is required before deletion.");
  if (typeof projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(projectId)) throw error(400, "The Token Studio project identifier is invalid.");
  const deletedAt = new Date(now).toISOString();
  const result = await db.prepare(
    "UPDATE token_studio_projects SET project_name = 'Deleted project',project_json = '{}',deleted_at = ?,updated_at = ?,revision = revision + 1 WHERE account_id = ? AND project_id = ? AND revision = ? AND deleted_at IS NULL"
  ).bind(deletedAt, deletedAt, accountId, projectId, expectedRevision).run();
  if (Number(result.meta?.changes || 0) !== 1) {
    const current = await db.prepare(
      "SELECT revision,deleted_at FROM token_studio_projects WHERE account_id = ? AND project_id = ?"
    ).bind(accountId, projectId).first();
    if (!current || current.deleted_at) throw error(404, "The Token Studio project was not found in this account.");
    throw error(409, "This project changed on another device. Refresh before deleting it.");
  }
  return { projectId, revision: expectedRevision + 1, deletedAt };
}
