const ACCOUNT_IDENTIFIER_PATTERN = /^AC-[A-F0-9]{10}$/;
const MAX_ALLOWLIST_LENGTH = 512;
const MAX_ALLOWLIST_ENTRIES = 20;

function isWithinPath(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

export function isDevelopmentWorkspaceProtectedPath(pathname) {
  if (typeof pathname !== "string" || !pathname.startsWith("/")) return false;
  let decoded = pathname;
  try {
    for (let depth = 0; depth < 4; depth += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch {
    return false;
  }
  const normalized = decoded.toLowerCase();
  return isWithinPath(normalized, "/development-workspace") ||
    isWithinPath(normalized, "/token-generator");
}

export function isTokenStudioPreviewPath(pathname) {
  if (typeof pathname !== "string" || !pathname.startsWith("/")) return false;
  let decoded = pathname;
  try {
    for (let depth = 0; depth < 4; depth += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch {
    return false;
  }
  return isWithinPath(decoded.toLowerCase(), "/token-generator");
}

export function hasDevelopmentWorkspaceAccess(env, account) {
  if (!env || env.ENVIRONMENT !== "staging" || !account) return false;
  const accountIdentifier = typeof account.account_identifier === "string"
    ? account.account_identifier.trim().toUpperCase()
    : "";
  if (!ACCOUNT_IDENTIFIER_PATTERN.test(accountIdentifier)) return false;

  const rawAllowlist = env.DEVELOPMENT_WORKSPACE_ACCOUNT_IDS;
  if (typeof rawAllowlist !== "string" ||
      rawAllowlist.length === 0 ||
      rawAllowlist.length > MAX_ALLOWLIST_LENGTH) return false;

  const entries = rawAllowlist.split(/[\s,]+/).filter(Boolean);
  if (entries.length === 0 || entries.length > MAX_ALLOWLIST_ENTRIES) return false;

  const normalizedEntries = entries.map((entry) => entry.trim().toUpperCase());
  if (normalizedEntries.some((entry) => !ACCOUNT_IDENTIFIER_PATTERN.test(entry))) return false;

  return normalizedEntries.includes(accountIdentifier);
}
