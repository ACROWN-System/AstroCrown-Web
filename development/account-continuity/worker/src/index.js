import { getAddress, isAddress, recoverMessageAddress } from "viem";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { createAptosMainnetVerificationClient, verifyAptosMainnetChain, normalizeAptosPrimaryWalletAddress, createAptosPrimaryWalletSignInInput, createAptosPrimaryWalletSignInMessage, createAptosWalletStandardMessageChallenge, verifyAptosWalletStandardSignMessage, APTOS_MAINNET_CHAIN_NAMESPACE, APTOS_MAINNET_CHAIN_REFERENCE, APTOS_SIWA_PROOF_METHOD, APTOS_SIGN_MESSAGE_PROOF_METHOD, APTOS_WALLET_FAMILY, APTOS_ADDRESS_FORMAT } from "./aptos-auth.js";
import { formatCaip2ChainId, formatCaip10AccountId } from "./chain-identifiers.js";
import { supporterStatusResponse } from "./supporters.js";
import { issueTransactionAutomationChallenge, verifyTransactionAutomationChallenge, listTransactionAutomationGrants } from "./transaction-automation.js";
import { handleGenesisWalletApi } from "./genesis.js";
import { normalizeSolanaAddress, createSolanaPrimaryWalletSignInMessage, verifySolanaPrimaryWalletSignature, SOLANA_MAINNET_CHAIN_NAMESPACE, SOLANA_MAINNET_CHAIN_REFERENCE } from "./solana-auth.js";
import { normalizeBitcoinMainnetAddress, createBitcoinPrimaryWalletSignInMessage, verifyBitcoinBip322SimpleSignature, BITCOIN_MAINNET_CHAIN_REFERENCE, BITCOIN_MAINNET_CHAIN_NAMESPACE, BITCOIN_BIP322_PROOF_METHOD, BITCOIN_WALLET_FAMILY } from "./bitcoin-auth.js";
import { normalizeTronPrimaryWalletAddress, createTronPrimaryWalletSignInMessage, verifyTronPrimaryWalletSignature, TRON_MAINNET_CHAIN_REFERENCE, TRON_MAINNET_CHAIN_NAMESPACE, TRON_TIP191_PROOF_METHOD, TRON_WALLET_FAMILY, TRON_ADDRESS_FORMAT } from "./tron-auth.js";
import { normalizeSuiPrimaryWalletAddress, createSuiPrimaryWalletSignInMessage, verifySuiPrimaryWalletSignature, SUI_MAINNET_CHAIN_NAMESPACE, SUI_MAINNET_CHAIN_REFERENCE, SUI_MAINNET_CHAIN_IDENTIFIER, SUI_PERSONAL_MESSAGE_PROOF_METHOD, SUI_WALLET_FAMILY, SUI_ADDRESS_FORMAT } from "./sui-auth.js";

const SESSION_COOKIE = "acrown_account_session";
const SESSION_SECONDS = 1800;
const CHALLENGE_SECONDS = 300;
const MAX_BODY_BYTES = 65536;
const STAGING_NOTICE_VERSION = "2026-12-01-public-staging-v4";
const STAGING_ACK_COOKIE = "acrown_staging_notice_ack";
const STAGING_ACK_SECONDS = 12 * 60 * 60;
const BROWSER_RECOGNITION_COOKIE = "acrown_browser_recognition";
const BROWSER_RECOGNITION_SECONDS = 180 * 24 * 60 * 60;
const ACCOUNT_TERMS_VERSION = "account-terms-draft-0.6-2026-12-03";
const WALLET_TERMS_VERSION = "wallet-connection-terms-draft-0.1-2026-12-02";
const PRIVACY_POLICY_VERSION = "privacy-policy-draft-0.6-2026-12-03";
const WALLET_LOSS_NOTICE_VERSION = "wallet-loss-warning-2026-11-28-v2";
const AVATARS = ["person", "crown", "star", "moon", "orbit", "shield"];
const ADMIN_PERMISSION_NAMES = ["admin.roles.grant", "admin.roles.revoke"];

// Only proof adapters that have passed the full account-authentication gate belong
// here. Namespace records in the identity registry do not automatically enable login.
const PRIMARY_WALLET_AUTH_ADAPTERS = Object.freeze({
  "eip155:eip191-personal-sign": "evm-eoa",
  "solana:solana-ed25519-message": "solana-wallet-standard",
  "bip122:bitcoin-bip322-simple": "bitcoin-browser-wallet",
  "tron:tip191-message": "tronlink-browser-wallet",
  "solana:solana-offchain-message-v1": "solana-wallet-standard",
  "sui:sui-personal-message": "sui-wallet-standard",
  "aptos:aptos-siwa-v3": "aptos-wallet-standard",
  "aptos:aptos-sign-message-v1": "aptos-wallet-standard",
});

function primaryWalletAuthAdapter(chainNamespace, proofMethod) {
  if (typeof chainNamespace !== "string" || typeof proofMethod !== "string") {
    throw fail(400, "The wallet authentication namespace or proof method is invalid.");
  }
  const family = PRIMARY_WALLET_AUTH_ADAPTERS[chainNamespace + ":" + proofMethod];
  if (!family) throw fail(400, "This wallet family has not completed AstroCrown account sign-in qualification.");
  return family;
}

function secureHeaders(headers = new Headers()) {
  const h = new Headers(headers);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "no-referrer");
  h.set("X-Frame-Options", "DENY");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return h;
}
function json(status, data, headers = {}) {
  const h = secureHeaders(headers);
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("Cache-Control", "no-store, max-age=0");
  return new Response(JSON.stringify(data), { status, headers: h });
}
function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
function bytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}
function b64u(data) {
  let binary = "";
  for (const item of data) binary += String.fromCharCode(item);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function unb64u(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid base64url.");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
function hex(data) {
  return Array.from(data, (item) => item.toString(16).padStart(2, "0")).join("");
}
async function digest(data) {
  return b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
}
async function hashText(value) {
  return digest(new TextEncoder().encode(value));
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}
function equalConstantTime(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i += 1) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
function accountId(value) {
  if (typeof value !== "string") throw fail(400, "Enter the AstroCrown account identifier shown after registration.");
  const candidate = value.trim().toUpperCase();
  if (!/^AC-[A-F0-9]{10}$/.test(candidate)) throw fail(400, "Enter the AstroCrown account identifier shown after registration.");
  return candidate;
}
function cookie(request, name) {
  const all = request.headers.get("Cookie") || "";
  for (const part of all.split(";")) {
    const i = part.indexOf("=");
    if (i >= 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
function sessionCookie(token, url) {
  return SESSION_COOKIE + "=" + token + "; Path=/; Max-Age=" + SESSION_SECONDS + "; HttpOnly; SameSite=Strict" + (url.protocol === "https:" ? "; Secure" : "");
}
function clearCookie(url) {
  return SESSION_COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict" + (url.protocol === "https:" ? "; Secure" : "");
}
function browserRecognitionCookie(token, url) {
  return BROWSER_RECOGNITION_COOKIE + "=" + token + "; Path=/; Max-Age=" + BROWSER_RECOGNITION_SECONDS + "; HttpOnly; SameSite=Strict" + (url.protocol === "https:" ? "; Secure" : "");
}
async function bodyJson(request) {
  const type = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") throw fail(415, "This endpoint accepts JSON requests only.");
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY_BYTES) throw fail(413, "The request is too large.");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw fail(413, "The request is too large.");
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected object");
    return value;
  } catch {
    throw fail(400, "Enter a valid JSON request.");
  }
}
function configuration(env, request) {
  if (!env.DB) throw fail(503, "The staging database is not bound.");
  if (!["local", "staging"].includes(env.ENVIRONMENT)) throw fail(503, "The account environment is not configured.");
  const rpId = String(env.RP_ID || "");
  const origin = String(env.EXPECTED_ORIGIN || "");
  if (!rpId || !origin || /SET_BEFORE_DEPLOY|example\.invalid|REPLACE/i.test(rpId + origin)) throw fail(503, "The WebAuthn host configuration is incomplete.");
  let parsed;
  try { parsed = new URL(origin); } catch { throw fail(503, "The WebAuthn origin is invalid."); }
  if (
    parsed.origin !== origin || parsed.hostname !== rpId || parsed.username || parsed.password ||
    parsed.pathname !== "/" || parsed.search || parsed.hash ||
    (env.ENVIRONMENT === "staging" && parsed.protocol !== "https:") ||
    (env.ENVIRONMENT === "local" && parsed.protocol === "http:" && !["localhost", "127.0.0.1"].includes(rpId))
  ) throw fail(503, "The WebAuthn RP ID and origin do not match an approved exact host.");
  if (new URL(request.url).origin !== origin) throw fail(403, "The request host is not the configured account origin.");
  return { rpId, origin, rpName: String(env.RP_NAME || "AstroCrown"), localDiagnostics: env.ENVIRONMENT === "local" };
}
function gate(request, env) {
  if (env.ENVIRONMENT !== "staging") return null;
  if (env.STAGING_ACCESS_MODE === "public") {
    if (typeof env.RATE_LIMIT_HMAC_KEY !== "string" || env.RATE_LIMIT_HMAC_KEY.length < 32) {
      return json(503, { error: "Public staging access is closed because its abuse-control key is not configured." });
    }
    return null;
  }
  if (!env.STAGING_ACCESS_CODE) return json(503, { error: "The staging access gate is not configured. Access is closed." });
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Basic ")) {
    return new Response("AstroCrown staging access is restricted.", {
      status: 401,
      headers: secureHeaders({ "WWW-Authenticate": 'Basic realm="AstroCrown staging", charset="UTF-8"', "Cache-Control": "no-store" }),
    });
  }
  let presented = "";
  try { presented = atob(header.slice(6)); } catch { presented = ""; }
  if (!equalConstantTime(presented, "staging:" + env.STAGING_ACCESS_CODE)) {
    return new Response("AstroCrown staging access was not accepted.", {
      status: 401,
      headers: secureHeaders({ "WWW-Authenticate": 'Basic realm="AstroCrown staging", charset="UTF-8"', "Cache-Control": "no-store" }),
    });
  }
  return null;
}
function checkOrigin(request, config) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (request.headers.get("Origin") !== config.origin) throw fail(403, "The request origin could not be verified.");
    if ((request.headers.get("Sec-Fetch-Site") || "").toLowerCase() === "cross-site") throw fail(403, "Cross-site account requests are not enabled.");
  }
}
async function createStagingAcknowledgement(env, payload, config) {
  if (
    Object.keys(payload).length !== 1 ||
    payload.noticeVersion !== STAGING_NOTICE_VERSION
  ) throw fail(400, "The staging safety notice version is invalid or outdated.");
  const secret = env.RATE_LIMIT_HMAC_KEY || (env.ENVIRONMENT === "local" ? "local-development-only-not-for-staging" : "");
  if (secret.length < 32) throw fail(503, "The staging acknowledgement service is not configured.");
  const expires = Math.floor(Date.now() / 1000) + STAGING_ACK_SECONDS;
  const nonce = b64u(bytes(18));
  const signed = "v1." + STAGING_NOTICE_VERSION + "." + expires + "." + nonce;
  const signature = await hmac(secret, "astro-staging-notice-ack\0" + signed);
  const value = signed + "." + signature;
  const cookieValue = STAGING_ACK_COOKIE + "=" + value +
    "; Path=/; Max-Age=" + STAGING_ACK_SECONDS + "; HttpOnly; SameSite=Strict" +
    (new URL(config.origin).protocol === "https:" ? "; Secure" : "");
  return json(200, {
    acknowledged: true,
    noticeVersion: STAGING_NOTICE_VERSION,
    expiresAt: new Date(expires * 1000).toISOString(),
  }, { "Set-Cookie": cookieValue });
}
async function hasStagingAcknowledgement(request, env) {
  if (env.ENVIRONMENT !== "staging") return true;
  const secret = env.RATE_LIMIT_HMAC_KEY || "";
  if (secret.length < 32) return false;
  const value = cookie(request, STAGING_ACK_COOKIE) || "";
  const parts = value.split(".");
  if (
    parts.length !== 5 ||
    parts[0] !== "v1" ||
    parts[1] !== STAGING_NOTICE_VERSION ||
    !/^\d{10}$/.test(parts[2]) ||
    !/^[A-Za-z0-9_-]{20,}$/.test(parts[3]) ||
    !/^[A-Za-z0-9_-]{20,}$/.test(parts[4])
  ) return false;
  const expires = Number(parts[2]);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(expires) || expires <= now || expires > now + STAGING_ACK_SECONDS + 60) return false;
  const signed = parts.slice(0, 4).join(".");
  const expected = await hmac(secret, "astro-staging-notice-ack\0" + signed);
  return equalConstantTime(parts[4], expected);
}
async function rateLimit(db, env, request, action, subject, maximum, seconds) {
  const secret = env.RATE_LIMIT_HMAC_KEY || (env.ENVIRONMENT === "local" ? "local-development-only-not-for-staging" : "");
  if (!secret) throw fail(503, "The staging rate-limit key is not configured.");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const subjectHash = await hmac(secret, action + "\0" + subject + "\0" + ip);
  const now = Math.floor(Date.now() / 1000);
  const result = await db.prepare(
    "INSERT INTO auth_rate_events(event_id, action, subject_hash, created_at) " +
    "SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM auth_rate_events WHERE action = ? AND subject_hash = ? AND created_at >= ?) < ?"
  ).bind(b64u(bytes(16)), action, subjectHash, now, action, subjectHash, now - seconds, maximum).run();
  if (Number(result.meta?.changes || 0) !== 1) throw fail(429, "Too many attempts. Please try again later.");
}
async function activeAccount(db, request) {
  // Browser recognition is never consulted here. Only a server session created
  // after a fresh, verified primary-wallet signature grants account access.
  const token = cookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const row = await db.prepare(
    "SELECT a.*, s.expires_at, s.admin_wallet_address, s.admin_authenticated_at, s.admin_expires_at " +
    "FROM auth_sessions s JOIN auth_accounts a ON a.account_id = s.account_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ).bind(tokenHash, now).first();
  if (!row) await db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
  return row || null;
}
async function summary(db, account) {
  const now = Math.floor(Date.now() / 1000);
  const [counts, role, permissions, wallets, walletHistory, notice, primaryWallet, linkedWalletRows] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS session_count FROM auth_sessions WHERE account_id = ? AND expires_at > ?")
      .bind(account.account_id, now).first(),
    db.prepare("SELECT granted_by_account_id,reason,created_at FROM auth_admin_roles WHERE account_id = ?")
      .bind(account.account_id).first(),
    db.prepare("SELECT permission,can_delegate FROM auth_admin_permissions WHERE account_id = ? ORDER BY permission")
      .bind(account.account_id).all(),
    db.prepare("SELECT address,chain_id FROM auth_admin_wallets WHERE account_id = ? AND active = 1 ORDER BY created_at,address")
      .bind(account.account_id).all(),
    db.prepare("SELECT COUNT(*) AS history_count FROM auth_admin_wallets WHERE account_id = ?")
      .bind(account.account_id).first(),
    db.prepare("SELECT notice_id,reason,created_at FROM auth_admin_revocation_notices WHERE account_id = ? AND acknowledged_at IS NULL ORDER BY created_at DESC,notice_id DESC LIMIT 1")
      .bind(account.account_id).first(),
    db.prepare("SELECT address,chain_namespace,chain_reference,address_format,wallet_family,proof_method,created_at FROM auth_wallet_identity_registry WHERE account_id = ? AND wallet_role = 'primary' AND active = 1 LIMIT 1")
      .bind(account.account_id).first(),
    db.prepare("SELECT link_id,address,chain_id,family,linked_at,permission_authorized_at FROM auth_linked_wallets WHERE account_id = ? AND active = 1 ORDER BY linked_at,address")
      .bind(account.account_id).all(),
  ]);
  const activeWallets = wallets.results || [];
  const currentWallet = String(account.admin_wallet_address || "");
  const matchedWallet = activeWallets.find((wallet) =>
    currentWallet && equalConstantTime(String(wallet.address || "").toLowerCase(), currentWallet.toLowerCase())
  );
  const roleAssigned = Boolean(role);
  const adminWalletHistoryCount = Number(walletHistory?.history_count || 0);
  const adminWalletRecoveryRequired = Boolean(roleAssigned && activeWallets.length === 0 && adminWalletHistoryCount > 0);
  const adminWalletAuthenticated = Boolean(
    roleAssigned && matchedWallet &&
    Number(account.admin_authenticated_at || 0) > 0 &&
    Number(account.admin_authenticated_at || 0) <= now &&
    Number(account.admin_expires_at || 0) > now &&
    Number(account.admin_expires_at || 0) <= Number(account.expires_at || 0) &&
    Number(account.admin_expires_at || 0) <= Number(account.admin_authenticated_at || 0) + 600
  );
  const adminPermissions = (permissions.results || []).map((row) => row.permission);
  const adminDelegablePermissions = (permissions.results || [])
    .filter((row) => Number(row.can_delegate) === 1).map((row) => row.permission);
  return {
    authenticated: true,
    email: null,
    accountIdentifier: account.account_identifier,
    authMethod: "wallet",
    primaryIdentityWallet: primaryWallet ? {
      address: primaryWallet.address,
      chainNamespace: primaryWallet.chain_namespace,
      chainReference: primaryWallet.chain_reference,
      caip2ChainId: formatCaip2ChainId(primaryWallet.chain_namespace, primaryWallet.chain_reference),
      caip10AccountId: formatCaip10AccountId(primaryWallet.chain_namespace, primaryWallet.chain_reference, primaryWallet.address),
      addressFormat: primaryWallet.address_format,
      chainId: primaryWallet.chain_namespace === "eip155" ? Number(primaryWallet.chain_reference) : null,
      network: primaryWallet.chain_namespace === "eip155" ? "ethereum"
        : primaryWallet.chain_namespace === "tron" ? "tron"
          : primaryWallet.chain_namespace === "solana" ? "solana"
            : primaryWallet.chain_namespace === "bip122" ? "bitcoin"
              : primaryWallet.chain_namespace === "sui" ? "sui"
              : primaryWallet.chain_namespace === "aptos" ? "aptos" : null,
      createdAt: primaryWallet.created_at,
      family: primaryWallet.wallet_family,
      proofMethod: primaryWallet.proof_method,
      immutable: true,
    } : null,
    linkedWallets: (linkedWalletRows.results || []).map((wallet) => ({
      linkId: wallet.link_id,
      address: wallet.address,
      chainId: Number(wallet.chain_id),
      family: wallet.family,
      linkedAt: wallet.linked_at,
      permissionAuthorized: Boolean(wallet.permission_authorized_at),
      permissionScope: wallet.permission_authorized_at ? "wallet-capabilities-only" : null,
      transactionAuthorized: false,
    })),
    createdAt: account.created_at,
    avatarId: account.avatar_id || "person",
    referralId: account.referral_id || "",
    newsletterOptIn: false,
    newsletterConsentAt: null,
    termsAccepted: Boolean(account.terms_accepted_at),
    termsVersion: account.terms_version,
    termsAcceptedAt: account.terms_accepted_at,
    walletLossAcknowledged: Boolean(account.wallet_loss_accepted_at),
    walletLossNoticeVersion: account.wallet_loss_notice_version || null,
    walletLossAcknowledgedAt: account.wallet_loss_accepted_at || null,
    emailVerified: false,
    emailVerificationDeliveryAvailable: false,
    passwordResetAvailable: false,
    sessionExpiresAt: new Date(Number(account.expires_at) * 1000).toISOString(),
    activeSessionCount: Number(counts?.session_count || 0),
    walletSignInAvailable: true,
    scope: "staging-test-account-only",
    role: roleAssigned ? "admin" : "user",
    adminRoleAssigned: roleAssigned,
    adminPermissions,
    adminDelegablePermissions,
    adminWalletCount: activeWallets.length,
    adminWalletEverEnrolled: adminWalletHistoryCount > 0,
    adminWalletRecoveryRequired,
    adminWalletAuthenticated,
    adminSessionAuthorized: adminWalletAuthenticated,
    admin: adminWalletAuthenticated,
    adminWalletAddress: adminWalletAuthenticated ? matchedWallet.address : null,
    adminSessionExpiresAt: adminWalletAuthenticated ? new Date(Number(account.admin_expires_at) * 1000).toISOString() : null,
    administratorRevocationNotice: notice ? {
      noticeId: notice.notice_id,
      reason: notice.reason,
      createdAt: notice.created_at,
    } : null,
    communicationsUnreadCounts: { alerts: 0, messages: 0 },
  };
}

function validateAdminReason(value) {
  if (typeof value !== "string") throw fail(400, "Enter a reason for the administrator change.");
  const reason = value.normalize("NFKC").replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!reason || reason.length > 500) {
    throw fail(400, "The administrator change reason must contain between 1 and 500 characters.");
  }
  return reason;
}
function validateAdminPermissions(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > ADMIN_PERMISSION_NAMES.length) {
    throw fail(400, "The permission list must contain recognized permission names only.");
  }
  if (value.some((item) => typeof item !== "string" || !ADMIN_PERMISSION_NAMES.includes(item))) {
    throw fail(400, "One or more administrator permissions are not recognized.");
  }
  if (new Set(value).size !== value.length) {
    throw fail(400, "An administrator permission may appear only once.");
  }
  return [...value].sort();
}
const ADMIN_PERMISSION_HOLDER_SQL =
  "SELECT p.can_delegate,s.admin_wallet_address,s.admin_expires_at " +
  "FROM auth_sessions s " +
  "JOIN auth_admin_roles r ON r.account_id = s.account_id " +
  "JOIN auth_admin_permissions p ON p.account_id = r.account_id " +
  "JOIN auth_admin_wallets w ON w.account_id = r.account_id " +
  "WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ? " +
  "AND s.admin_expires_at > ? AND s.admin_authenticated_at > 0 AND s.admin_authenticated_at <= ? AND s.admin_expires_at <= s.expires_at AND s.admin_expires_at <= s.admin_authenticated_at + 600 AND s.admin_wallet_address = w.address COLLATE NOCASE " +
  "AND w.active = 1 AND p.permission = ? LIMIT 1";
async function requireAdminPermission(db, account, request, permission) {
  if (!ADMIN_PERMISSION_NAMES.includes(permission)) throw fail(403, "The requested administrator permission is not recognized.");
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "Sign in before using administrator services.");
  const tokenHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const holder = await db.prepare(ADMIN_PERMISSION_HOLDER_SQL)
    .bind(tokenHash, account.account_id, now, now, now, permission).first();
  if (!holder) {
    throw fail(403, "This action requires the separately granted administrator permission and a current wallet-verified administrator session.");
  }
  return { tokenHash, accountId: account.account_id, now, walletAddress: holder.admin_wallet_address };
}
function adminHolderGuardParams(context, permission) {
  return [context.tokenHash, context.accountId, context.now, context.now, context.now, permission];
}


function normalizeEvmAddress(value) {
  if (typeof value !== "string" || !/^0x[0-9a-f]{40}$/i.test(value) || !isAddress(value, { strict: false })) {
    throw fail(400, "Enter a valid 20-byte EVM wallet address.");
  }
  try {
    return getAddress(value);
  } catch {
    throw fail(400, "The EVM wallet address checksum is invalid.");
  }
}
function validateEvmChainId(value) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw fail(400, "Enter a valid positive EVM chain ID.");
  }
  return value;
}
function createAdminSiweMessage(config, address, chainId, challengeId, nonce, issuedAt, expiresAt, purpose) {
  const origin = new URL(config.origin);
  const statement = purpose === "admin-session-step-up"
    ? "AstroCrown administrator session verification. This signature authorizes only a temporary administrator session and does not authorize a transaction."
    : "AstroCrown administrator wallet enrollment. This signature proves control of the proposed address only and does not authorize a transaction.";
  return [
    origin.protocol.replace(/:$/, "") + "://" + origin.host + " wants you to sign in with your Ethereum account:",
    address,
    "",
    statement,
    "",
    "URI: " + config.origin,
    "Version: 1",
    "Chain ID: " + String(chainId),
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
    "Request ID: " + challengeId,
  ].join("\n");
}
function createPrimaryWalletSignInMessage(config, address, chainId, challengeId, nonce, issuedAt, expiresAt) {
  const origin = new URL(config.origin);
  return [
    origin.protocol.replace(/:$/, "") + "://" + origin.host + " wants you to sign in with your Ethereum account:",
    address,
    "",
    "AstroCrown primary identity wallet sign-in. This off-chain signature authenticates your account only. It does not authorize a blockchain transaction, token approval, asset transfer or spending.",
    "",
    "URI: " + config.origin,
    "Version: 1",
    "Chain ID: " + String(chainId),
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
    "Request ID: " + challengeId,
  ].join("\n");
}
async function verifyEvmPersonalSignature(message, signature, expectedAddress) {
  if (typeof message !== "string" || !message || message.length > 8192 ||
      typeof signature !== "string" || !/^0x[0-9a-f]{130}$/i.test(signature)) {
    throw fail(401, "The EVM wallet signature is invalid.");
  }
  let recovered;
  try {
    recovered = normalizeEvmAddress(await recoverMessageAddress({ message, signature }));
  } catch {
    throw fail(401, "The EVM wallet signature could not be verified.");
  }
  if (recovered.toLowerCase() !== expectedAddress.toLowerCase()) {
    throw fail(401, "The signature was not produced by the expected EVM wallet.");
  }
  return recovered;
}
async function requireAdminAccountRole(db, account) {
  const role = await db.prepare(
    "SELECT account_id FROM auth_admin_roles WHERE account_id = ?"
  ).bind(account.account_id).first();
  if (!role) throw fail(403, "Administrator authority has not been assigned to this account.");
}
async function requireFreshAdminWalletSession(db, account, request) {
  const state = await summary(db, account);
  if (state.adminRoleAssigned !== true) throw fail(403, "Administrator authority has not been assigned to this account.");
  if (state.adminSessionAuthorized !== true) {
    throw fail(403, "A fresh signature from an active enrolled administrator wallet is required.");
  }
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  return {
    tokenHash: await hashText(token),
    walletAddress: state.adminWalletAddress,
    now: Math.floor(Date.now() / 1000),
  };
}
async function adminWalletOptions(db, request) {
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before reviewing administrator wallets.");
  await requireAdminAccountRole(db, account);
  const [wallets, state] = await Promise.all([
    db.prepare(
      "SELECT address,chain_id,created_at FROM auth_admin_wallets " +
      "WHERE account_id = ? AND active = 1 ORDER BY created_at,address"
    ).bind(account.account_id).all(),
    summary(db, account),
  ]);
  return json(200, {
    wallets: (wallets.results || []).map(row => ({
      address: row.address,
      chainId: Number(row.chain_id),
      createdAt: row.created_at,
    })),
    maxWallets: 3,
    requiresFreshSignature: true,
    adminSessionAuthorized: state.adminSessionAuthorized === true,
    transactionAuthorized: false,
    walletFamily: "evm-eoa",
  });
}
async function issueAdminWalletEnrollmentChallenge(db, env, request, payload, config) {
  if (Object.keys(payload).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(payload, "address") ||
      !Object.prototype.hasOwnProperty.call(payload, "chainId")) {
    throw fail(400, "Only the proposed EVM wallet address and chain ID are accepted.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before enrolling an administrator wallet.");
  await requireAdminAccountRole(db, account);
  await rateLimit(db, env, request, "admin-wallet-enrollment-options", account.account_id, 5, 300);
  const address = normalizeEvmAddress(payload.address);
  const chainId = validateEvmChainId(payload.chainId);
  const countRow = await db.prepare(
    "SELECT COUNT(*) AS history_count, " +
    "(SELECT COUNT(*) FROM auth_admin_wallets WHERE account_id = ? AND active = 1) AS active_count " +
    "FROM auth_admin_wallets WHERE account_id = ?"
  ).bind(account.account_id, account.account_id).first();
  const activeCount = Number(countRow?.active_count || 0);
  const historyCount = Number(countRow?.history_count || 0);
  if (activeCount >= 3) throw fail(409, "This administrator account already has three active wallets.");
  if (historyCount > 0 && activeCount === 0) {
    throw fail(409, "All previously enrolled administrator wallets are inactive. A separate owner-authorized recovery review is required; ordinary wallet sign-in cannot bypass administrator wallet recovery.");
  }
  const existing = await db.prepare(
    "SELECT account_id,active FROM auth_admin_wallets WHERE address = ? COLLATE NOCASE"
  ).bind(address).first();
  if (existing) {
    if (existing.account_id !== account.account_id) throw fail(409, "That wallet is already associated with another administrator account.");
    throw fail(409, "That wallet is already enrolled or was previously revoked. Use a different wallet address.");
  }
  let purpose = "initial-wallet-enrollment";
  let actorWalletAddress = null;
  if (historyCount > 0 && activeCount > 0) {
    const stepUp = await requireFreshAdminWalletSession(db, account, request);
    purpose = "wallet-enrollment";
    actorWalletAddress = stepUp.walletAddress;
  }
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  const sessionHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createAdminSiweMessage(config, address, chainId, challengeId, nonce, issuedAt, expiresAt, purpose);
  await db.prepare(
    "DELETE FROM auth_admin_wallet_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_admin_wallet_challenges(challenge_id,account_id,session_token_hash,purpose,actor_wallet_address,address,chain_id,message,created_at,expires_at) " +
    "VALUES(?,?,?,?,?,?,?,?,?,?)"
  ).bind(challengeId, account.account_id, sessionHash, purpose, actorWalletAddress, address, chainId, message, now, expires).run();
  return json(200, {
    challengeId,
    message,
    expiresAt,
    address,
    chainId,
    purpose: "administrator-wallet-enrollment",
    enrollmentType: activeCount === 0 ? "initial" : "additional",
    transactionAuthorized: false,
  });
}
async function verifyAdminWalletEnrollment(db, env, request, payload) {
  if (Object.keys(payload).length !== 3 ||
      !Object.prototype.hasOwnProperty.call(payload, "challengeId") ||
      !Object.prototype.hasOwnProperty.call(payload, "message") ||
      !Object.prototype.hasOwnProperty.call(payload, "signature")) {
    throw fail(400, "Only the issued wallet challenge ID, exact message and signature are accepted.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before verifying administrator wallet enrollment.");
  await requireAdminAccountRole(db, account);
  await rateLimit(db, env, request, "admin-wallet-enrollment-verify", account.account_id, 8, 300);
  if (typeof payload.challengeId !== "string" || !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId)) {
    throw fail(400, "The administrator wallet challenge reference is invalid.");
  }
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  const sessionHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_admin_wallet_challenges WHERE challenge_id = ? AND account_id = ? " +
    "AND session_token_hash = ? AND purpose IN ('initial-wallet-enrollment','wallet-enrollment') " +
    "AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, account.account_id, sessionHash, now).first();
  if (!challenge) throw fail(401, "This administrator wallet challenge is missing, expired or already used.");
  if (typeof payload.message !== "string" || payload.message !== challenge.message) {
    throw fail(401, "The signed message does not exactly match the challenge issued for this account session.");
  }
  const address = normalizeEvmAddress(challenge.address);
  const currentCount = await db.prepare(
    "SELECT COUNT(*) AS history_count, " +
    "(SELECT COUNT(*) FROM auth_admin_wallets WHERE account_id = ? AND active = 1) AS active_count " +
    "FROM auth_admin_wallets WHERE account_id = ?"
  ).bind(account.account_id, account.account_id).first();
  if (challenge.purpose === "initial-wallet-enrollment") {
    if (Number(currentCount?.active_count || 0) !== 0 ||
        Number(currentCount?.history_count || 0) !== 0 ||
        challenge.actor_wallet_address !== null) {
      throw fail(409, "Initial administrator wallet enrollment is only available before any wallet has ever been registered. A separate owner-authorized recovery review is required.");
    }
  } else {
    const current = await requireFreshAdminWalletSession(db, account, request);
    if (!challenge.actor_wallet_address ||
        current.walletAddress.toLowerCase() !== String(challenge.actor_wallet_address).toLowerCase()) {
      throw fail(401, "The previously verified administrator wallet changed. Start enrollment again.");
    }
  }
  if (Number(currentCount?.active_count || 0) >= 3) {
    throw fail(409, "This administrator account already has three active wallets.");
  }
  const duplicate = await db.prepare(
    "SELECT 1 FROM auth_admin_wallets WHERE address = ? COLLATE NOCASE"
  ).bind(address).first();
  if (duplicate) throw fail(409, "That wallet address has already been registered or revoked.");

  // Consume the one-use SIWE challenge before signature verification. A bad
  // signature therefore cannot be retried against the same nonce/message.
  const marker = b64u(bytes(18));
  const challengeGuard =
    "UPDATE auth_admin_wallet_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND account_id = ? AND session_token_hash = ? " +
    "AND used_at IS NULL AND expires_at > ? AND message = ? " +
    "AND EXISTS(SELECT 1 FROM auth_sessions s WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ?) " +
    "AND EXISTS(SELECT 1 FROM auth_admin_roles r WHERE r.account_id = ?) " +
    "AND ((purpose = 'initial-wallet-enrollment' AND NOT EXISTS(" +
    "SELECT 1 FROM auth_admin_wallets w WHERE w.account_id = ?)) " +
    "OR (purpose = 'wallet-enrollment' AND actor_wallet_address IS NOT NULL AND EXISTS(" +
    "SELECT 1 FROM auth_sessions s JOIN auth_admin_wallets w ON w.account_id = s.account_id " +
    "WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ? AND s.admin_expires_at > ? " +
    "AND s.admin_authenticated_at > 0 AND s.admin_authenticated_at <= ? " +
    "AND s.admin_expires_at <= s.expires_at AND s.admin_expires_at <= s.admin_authenticated_at + 600 " +
    "AND s.admin_wallet_address = actor_wallet_address COLLATE NOCASE AND w.address = actor_wallet_address COLLATE NOCASE AND w.active = 1)))";
  const consumed = await db.prepare(challengeGuard).bind(
    marker, challenge.challenge_id, account.account_id, sessionHash, now, payload.message,
    sessionHash, account.account_id, now, account.account_id, account.account_id,
    sessionHash, account.account_id, now, now, now
  ).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "The wallet challenge or administrator session changed. Begin enrollment again.");
  }

  await verifyEvmPersonalSignature(payload.message, payload.signature, address);
  const walletId = hex(bytes(16));
  const auditId = hex(bytes(16));
  const createdAt = new Date().toISOString();
  const statements = [
    db.prepare(
      "INSERT INTO auth_admin_wallets(wallet_id,account_id,address,chain_id,created_at,active,provisioning_source) " +
      "SELECT ?,?,?,?,?,1,'account-holder-siwe-enrollment' WHERE EXISTS(" +
      "SELECT 1 FROM auth_admin_wallet_challenges WHERE challenge_id = ? AND used_at = ?) " +
      "AND NOT EXISTS(SELECT 1 FROM auth_admin_wallets WHERE address = ? COLLATE NOCASE) " +
      "AND (SELECT COUNT(*) FROM auth_admin_wallets WHERE account_id = ? AND active = 1) < 3"
    ).bind(walletId, account.account_id, address, Number(challenge.chain_id), createdAt,
      challenge.challenge_id, marker, address, account.account_id),
    db.prepare(
      "UPDATE auth_sessions SET admin_wallet_address = NULL,admin_authenticated_at = NULL,admin_expires_at = NULL " +
      "WHERE account_id = ? AND EXISTS(SELECT 1 FROM auth_admin_wallets WHERE wallet_id = ? AND active = 1)"
    ).bind(account.account_id, walletId),
    db.prepare(
      "INSERT INTO auth_admin_wallet_audit(audit_id,event_type,account_id,wallet_id,address,chain_id,created_at,detail_json) " +
      "SELECT ?,'admin_wallet_enrolled',?,?,?,?,?,? WHERE EXISTS(" +
      "SELECT 1 FROM auth_admin_wallets WHERE wallet_id = ? AND account_id = ? AND active = 1)"
    ).bind(auditId, account.account_id, walletId, address, Number(challenge.chain_id), createdAt,
      JSON.stringify({ purpose: challenge.purpose, verification: "EIP-4361/EIP-191 EOA" }), walletId, account.account_id),
  ];
  const results = await db.batch(statements);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1 ||
      Number(results?.[2]?.meta?.changes || 0) !== 1) {
    throw fail(409, "Wallet enrollment state changed during verification. Refresh and begin again.");
  }
  const refreshed = await activeAccount(db, new Request(request.url, {
    headers: { Cookie: SESSION_COOKIE + "=" + token },
  }));
  const result = await summary(db, refreshed);
  result.walletEnrolledAddress = address;
  result.transactionAuthorized = false;
  result.message = challenge.purpose === "initial-wallet-enrollment"
    ? "The first administrator wallet was enrolled. A separate fresh signature from this wallet is required to open the Administrator dashboard."
    : "The additional administrator wallet was enrolled. Re-verify an enrolled wallet before returning to administrator services.";
  return json(200, result);
}
async function issueAdminWalletChallenge(db, env, request, payload, config) {
  if (Object.keys(payload).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(payload, "address") ||
      !Object.prototype.hasOwnProperty.call(payload, "chainId")) {
    throw fail(400, "Only a registered EVM wallet address and chain ID are accepted.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before verifying an administrator wallet.");
  await requireAdminAccountRole(db, account);
  await rateLimit(db, env, request, "admin-wallet-step-up-options", account.account_id, 5, 300);
  const address = normalizeEvmAddress(payload.address);
  const chainId = validateEvmChainId(payload.chainId);
  const wallet = await db.prepare(
    "SELECT address,chain_id FROM auth_admin_wallets WHERE account_id = ? " +
    "AND address = ? COLLATE NOCASE AND chain_id = ? AND active = 1"
  ).bind(account.account_id, address, chainId).first();
  if (!wallet) throw fail(403, "That wallet is not registered for this administrator account.");
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  const sessionHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createAdminSiweMessage(
    config, address, chainId, challengeId, nonce, issuedAt, expiresAt, "admin-session-step-up"
  );
  await db.prepare(
    "DELETE FROM auth_admin_wallet_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_admin_wallet_challenges(challenge_id,account_id,session_token_hash,purpose,actor_wallet_address,address,chain_id,message,created_at,expires_at) " +
    "VALUES(?,?,?,'admin-session-step-up',NULL,?,?,?,?,?)"
  ).bind(challengeId, account.account_id, sessionHash, address, chainId, message, now, expires).run();
  return json(200, {
    challengeId, message, expiresAt, address, chainId,
    purpose: "administrator-session-step-up",
    transactionAuthorized: false,
  });
}
async function verifyAdminWalletChallenge(db, env, request, payload, config) {
  if (Object.keys(payload).length !== 3 ||
      !Object.prototype.hasOwnProperty.call(payload, "challengeId") ||
      !Object.prototype.hasOwnProperty.call(payload, "message") ||
      !Object.prototype.hasOwnProperty.call(payload, "signature")) {
    throw fail(400, "Only the issued administrator challenge ID, exact message and signature are accepted.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before verifying an administrator wallet.");
  await requireAdminAccountRole(db, account);
  await rateLimit(db, env, request, "admin-wallet-step-up-verify", account.account_id, 8, 300);
  if (typeof payload.challengeId !== "string" || !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId)) {
    throw fail(400, "The administrator wallet challenge reference is invalid.");
  }
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  const sessionHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_admin_wallet_challenges WHERE challenge_id = ? AND account_id = ? " +
    "AND session_token_hash = ? AND purpose = 'admin-session-step-up' AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, account.account_id, sessionHash, now).first();
  if (!challenge) throw fail(401, "This administrator session challenge is missing, expired or already used.");
  if (typeof payload.message !== "string" || payload.message !== challenge.message) {
    throw fail(401, "The signed message does not exactly match the challenge issued for this account session.");
  }
  const address = normalizeEvmAddress(challenge.address);
  const wallet = await db.prepare(
    "SELECT wallet_id,address,chain_id FROM auth_admin_wallets WHERE account_id = ? " +
    "AND address = ? COLLATE NOCASE AND chain_id = ? AND active = 1"
  ).bind(account.account_id, address, Number(challenge.chain_id)).first();
  if (!wallet) throw fail(403, "The proposed administrator wallet is no longer active for this account.");
  const sessionExpiry = Number(account.expires_at);
  const adminExpiry = Math.min(sessionExpiry, now + 600);
  if (!Number.isSafeInteger(sessionExpiry) || sessionExpiry <= now || adminExpiry <= now) {
    throw fail(401, "The ordinary account session expired before administrator verification completed.");
  }

  // Consume the one-use nonce before signature verification, including when
  // the signature is invalid. The challenge cannot be brute-force retried.
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_admin_wallet_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND account_id = ? AND session_token_hash = ? " +
    "AND purpose = 'admin-session-step-up' AND used_at IS NULL AND expires_at > ? AND message = ? " +
    "AND EXISTS(SELECT 1 FROM auth_sessions s WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ?) " +
    "AND EXISTS(SELECT 1 FROM auth_admin_roles WHERE account_id = ?) " +
    "AND EXISTS(SELECT 1 FROM auth_admin_wallets w WHERE w.account_id = ? AND w.address = ? COLLATE NOCASE " +
    "AND w.chain_id = ? AND w.active = 1)"
  ).bind(marker, challenge.challenge_id, account.account_id, sessionHash, now, payload.message,
    sessionHash, account.account_id, now, account.account_id, account.account_id, address, Number(challenge.chain_id)).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "The administrator wallet or account session changed. Start a fresh verification.");
  }

  await verifyEvmPersonalSignature(payload.message, payload.signature, address);
  const auditId = hex(bytes(16));
  const createdAt = new Date().toISOString();
  const statements = [
    db.prepare(
      "UPDATE auth_sessions SET admin_wallet_address = ?,admin_authenticated_at = ?,admin_expires_at = ? " +
      "WHERE token_hash = ? AND account_id = ? AND expires_at > ? " +
      "AND EXISTS(SELECT 1 FROM auth_admin_wallet_challenges WHERE challenge_id = ? AND used_at = ?) " +
      "AND EXISTS(SELECT 1 FROM auth_admin_roles WHERE account_id = ?) " +
      "AND EXISTS(SELECT 1 FROM auth_admin_wallets WHERE account_id = ? AND address = ? COLLATE NOCASE " +
      "AND chain_id = ? AND active = 1)"
    ).bind(address, now, adminExpiry, sessionHash, account.account_id, now,
      challenge.challenge_id, marker, account.account_id, account.account_id, address, Number(challenge.chain_id)),
    db.prepare(
      "INSERT INTO auth_admin_wallet_audit(audit_id,event_type,account_id,wallet_id,address,chain_id,created_at,detail_json) " +
      "SELECT ?,'admin_session_authorized',?,?,?,?,?,? WHERE EXISTS(" +
      "SELECT 1 FROM auth_admin_wallet_challenges WHERE challenge_id = ? AND used_at = ?) " +
      "AND EXISTS(SELECT 1 FROM auth_sessions WHERE token_hash = ? AND account_id = ? AND admin_wallet_address = ? COLLATE NOCASE " +
      "AND admin_expires_at = ?)"
    ).bind(auditId, account.account_id, wallet.wallet_id, address, Number(challenge.chain_id), createdAt,
      JSON.stringify({ purpose: "admin-session-step-up", ttlSeconds: adminExpiry - now }),
      challenge.challenge_id, marker, sessionHash, account.account_id, address, adminExpiry),
  ];
  const results = await db.batch(statements);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1 ||
      Number(results?.[1]?.meta?.changes || 0) !== 1) {
    throw fail(409, "Administrator wallet state changed during verification. Sign in and try again.");
  }
  const refreshed = await activeAccount(db, new Request(request.url, {
    headers: { Cookie: SESSION_COOKIE + "=" + token },
  }));
  const result = await summary(db, refreshed);
  if (result.adminSessionAuthorized !== true) throw fail(403, "The wallet signature was accepted, but the administrator session did not pass the final authorization check.");
  result.transactionAuthorized = false;
  result.message = "Administrator wallet verification succeeded. The session is authorized for no more than ten minutes and no transaction was submitted.";
  return json(200, result);
}
async function endAdminWalletSession(db, request, payload) {
  if (Object.keys(payload).length !== 0) throw fail(400, "Administrator wallet sign-out accepts no request fields.");
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before ending administrator access.");
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  const sessionHash = await hashText(token);
  const previousAddress = account.admin_wallet_address || null;
  const result = await db.batch([
    db.prepare(
      "UPDATE auth_sessions SET admin_wallet_address = NULL,admin_authenticated_at = NULL,admin_expires_at = NULL " +
      "WHERE token_hash = ? AND account_id = ? AND expires_at > ?"
    ).bind(sessionHash, account.account_id, Math.floor(Date.now() / 1000)),
    db.prepare(
      "INSERT INTO auth_admin_wallet_audit(audit_id,event_type,account_id,address,created_at,detail_json) " +
      "SELECT ?,'admin_session_ended',?,?,?,? WHERE ? IS NOT NULL"
    ).bind(hex(bytes(16)), account.account_id, previousAddress, new Date().toISOString(),
      JSON.stringify({ purpose: "administrator-session-ended" }), previousAddress),
  ]);
  if (Number(result?.[0]?.meta?.changes || 0) !== 1) throw fail(401, "The ordinary account session is no longer active.");
  const refreshed = await activeAccount(db, new Request(request.url, {
    headers: { Cookie: SESSION_COOKIE + "=" + token },
  }));
  const state = await summary(db, refreshed);
  state.message = "Administrator access ended. Your ordinary AstroCrown account remains signed in.";
  return json(200, state);
}
async function revokeAdminWallet(db, request, payload) {
  if (Object.keys(payload).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(payload, "address") ||
      !Object.prototype.hasOwnProperty.call(payload, "chainId")) {
    throw fail(400, "Provide the enrolled wallet address and chain ID only.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before revoking an administrator wallet.");
  const context = await requireFreshAdminWalletSession(db, account, request);
  const address = normalizeEvmAddress(payload.address);
  const chainId = validateEvmChainId(payload.chainId);
  const wallet = await db.prepare(
    "SELECT wallet_id,address,chain_id FROM auth_admin_wallets WHERE account_id = ? " +
    "AND address = ? COLLATE NOCASE AND chain_id = ? AND active = 1"
  ).bind(account.account_id, address, chainId).first();
  if (!wallet) throw fail(404, "That active administrator wallet could not be found.");
  const count = await db.prepare(
    "SELECT COUNT(*) AS active_count FROM auth_admin_wallets WHERE account_id = ? AND active = 1"
  ).bind(account.account_id).first();
  if (Number(count?.active_count || 0) <= 1) {
    throw fail(409, "The last active administrator wallet cannot be removed while the role remains assigned. Revoke the administrator role separately or enroll another wallet first.");
  }
  const now = Math.floor(Date.now() / 1000);
  const createdAt = new Date().toISOString();
  const auditId = hex(bytes(16));
  const results = await db.batch([
    db.prepare(
      "UPDATE auth_admin_wallets SET active = 0 WHERE wallet_id = ? AND account_id = ? AND active = 1 " +
      "AND EXISTS(SELECT 1 FROM auth_sessions s JOIN auth_admin_roles r ON r.account_id = s.account_id " +
      "JOIN auth_admin_wallets aw ON aw.account_id = r.account_id " +
      "WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ? AND s.admin_expires_at > ? " +
      "AND s.admin_authenticated_at > 0 AND s.admin_authenticated_at <= ? " +
      "AND s.admin_expires_at <= s.expires_at AND s.admin_expires_at <= s.admin_authenticated_at + 600 " +
      "AND s.admin_wallet_address = aw.address COLLATE NOCASE AND aw.active = 1)"
    ).bind(wallet.wallet_id, account.account_id, context.tokenHash, account.account_id,
      now, now, now),
    db.prepare(
      "UPDATE auth_sessions SET admin_wallet_address = NULL,admin_authenticated_at = NULL,admin_expires_at = NULL " +
      "WHERE account_id = ? AND admin_wallet_address = ? COLLATE NOCASE"
    ).bind(account.account_id, address),
    db.prepare(
      "INSERT INTO auth_admin_wallet_audit(audit_id,event_type,account_id,wallet_id,address,chain_id,created_at,detail_json) " +
      "SELECT ?,'admin_wallet_revoked',?,?,?,?,?,? WHERE EXISTS(" +
      "SELECT 1 FROM auth_admin_wallets WHERE wallet_id = ? AND active = 0)"
    ).bind(auditId, account.account_id, wallet.wallet_id, address, chainId, createdAt,
      JSON.stringify({ reason: "administrator-self-service-wallet-revocation" }), wallet.wallet_id),
  ]);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1 ||
      Number(results?.[2]?.meta?.changes || 0) !== 1) {
    throw fail(409, "The administrator wallet changed during revocation. Refresh wallet status and try again.");
  }
  const refreshed = await activeAccount(db, new Request(request.url, {
    headers: { Cookie: SESSION_COOKIE + "=" + cookie(request, SESSION_COOKIE) },
  }));
  return json(200, await summary(db, refreshed));
}

async function grantAdminRole(db, request, payload) {
  if (Object.keys(payload).some((key) => !["accountIdentifier", "reason", "permissions"].includes(key)) ||
      !Object.prototype.hasOwnProperty.call(payload, "accountIdentifier") ||
      !Object.prototype.hasOwnProperty.call(payload, "reason")) {
    throw fail(400, "Provide the existing account identifier, a reason and optional delegated permissions only.");
  }
  const actor = await activeAccount(db, request);
  if (!actor) throw fail(401, "Sign in before appointing an administrator.");
  const context = await requireAdminPermission(db, actor, request, "admin.roles.grant");
  const targetIdentifier = accountId(payload.accountIdentifier);
  const reason = validateAdminReason(payload.reason);
  const delegated = validateAdminPermissions(payload.permissions);
  if (delegated.length) {
    const rows = await db.prepare(
      "SELECT permission FROM auth_admin_permissions WHERE account_id = ? AND can_delegate = 1"
    ).bind(actor.account_id).all();
    const allowed = new Set((rows.results || []).map((row) => row.permission));
    if (delegated.some((permission) => !allowed.has(permission))) {
      throw fail(403, "You may assign only permissions that were explicitly made delegable to your administrator account.");
    }
  }
  const target = await db.prepare(
    "SELECT account_id,account_identifier FROM auth_accounts WHERE account_identifier = ?"
  ).bind(targetIdentifier).first();
  if (!target) throw fail(404, "No existing AstroCrown account was found for that account identifier.");
  if (target.account_id === actor.account_id) throw fail(400, "An administrator cannot grant the role to their own account.");
  const existing = await db.prepare(
    "SELECT 1 FROM auth_admin_roles WHERE account_id = ?"
  ).bind(target.account_id).first();
  if (existing) throw fail(409, "The target account already holds the administrator role.");
  const createdAt = new Date().toISOString();
  const auditId = hex(bytes(16));
  const guard = adminHolderGuardParams(context, "admin.roles.grant");
  const statements = [
    db.prepare(
      "INSERT INTO auth_admin_roles(account_id,granted_by_account_id,reason,created_at) " +
      "SELECT ?,?,?,? WHERE " +
      "EXISTS(SELECT 1 FROM auth_admin_roles r JOIN auth_admin_permissions p ON p.account_id = r.account_id " +
      "JOIN auth_admin_wallets w ON w.account_id = r.account_id JOIN auth_sessions s ON s.account_id = r.account_id " +
      "WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ? AND s.admin_expires_at > ? AND s.admin_authenticated_at > 0 AND s.admin_authenticated_at <= ? AND s.admin_expires_at <= s.expires_at AND s.admin_expires_at <= s.admin_authenticated_at + 600 " +
      "AND s.admin_wallet_address = w.address COLLATE NOCASE AND w.active = 1 AND p.permission = ?) " +
      "AND NOT EXISTS(SELECT 1 FROM auth_admin_roles WHERE account_id = ?)"
    ).bind(target.account_id, actor.account_id, reason, createdAt, ...guard, target.account_id),
  ];
  for (const permission of delegated) {
    statements.push(
      db.prepare(
        "INSERT INTO auth_admin_permissions(account_id,permission,can_delegate,granted_by_account_id,reason,created_at) " +
        "SELECT ?,?,0,?,?,? WHERE EXISTS(SELECT 1 FROM auth_admin_roles WHERE account_id = ? AND granted_by_account_id = ? AND created_at = ?)"
      ).bind(target.account_id, permission, actor.account_id, reason, createdAt, target.account_id, actor.account_id, createdAt)
    );
  }
  statements.push(
    db.prepare(
      "INSERT INTO auth_admin_governance_audit(audit_id,event_type,actor_account_id,target_account_id,reason,created_at,detail_json) " +
      "SELECT ?,'admin_role_granted',?,?,?,?,? WHERE EXISTS(" +
      "SELECT 1 FROM auth_admin_roles WHERE account_id = ? AND granted_by_account_id = ? AND created_at = ?)"
    ).bind(auditId, actor.account_id, target.account_id, reason, createdAt,
      JSON.stringify({ permissionsAssigned: delegated, permissionsDelegable: [] }),
      target.account_id, actor.account_id, createdAt)
  );
  const results = await db.batch(statements);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1 ||
      Number(results?.[results.length - 1]?.meta?.changes || 0) !== 1) {
    throw fail(409, "Administrator authority changed during appointment. Refresh and verify again.");
  }
  return json(200, {
    granted: true,
    targetAccountIdentifier: target.account_identifier,
    role: "admin",
    adminRoleAssigned: true,
    adminPermissions: delegated,
    adminWalletCount: 0,
    walletEnrolled: false,
    message: "The existing account was granted the administrator role. The member must enrol and separately verify their own administrator wallet before administrator access is available.",
  });
}
async function revokeAdminRole(db, request, payload) {
  if (Object.keys(payload).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(payload, "accountIdentifier") ||
      !Object.prototype.hasOwnProperty.call(payload, "reason")) {
    throw fail(400, "Provide the existing administrator account identifier and a revocation reason only.");
  }
  const actor = await activeAccount(db, request);
  if (!actor) throw fail(401, "Sign in before revoking administrator authority.");
  const context = await requireAdminPermission(db, actor, request, "admin.roles.revoke");
  const targetIdentifier = accountId(payload.accountIdentifier);
  const reason = validateAdminReason(payload.reason);
  const target = await db.prepare(
    "SELECT account_id,account_identifier FROM auth_accounts WHERE account_identifier = ?"
  ).bind(targetIdentifier).first();
  if (!target) throw fail(404, "No existing AstroCrown account was found for that account identifier.");
  if (target.account_id === actor.account_id) throw fail(400, "An administrator cannot revoke their own role through this workflow.");
  const role = await db.prepare(
    "SELECT account_id FROM auth_admin_roles WHERE account_id = ?"
  ).bind(target.account_id).first();
  if (!role) throw fail(409, "The target account does not currently hold the administrator role.");
  const [permissionRows, walletCountRow] = await Promise.all([
    db.prepare("SELECT permission FROM auth_admin_permissions WHERE account_id = ? ORDER BY permission").bind(target.account_id).all(),
    db.prepare("SELECT COUNT(*) AS active_count FROM auth_admin_wallets WHERE account_id = ? AND active = 1").bind(target.account_id).first(),
  ]);
  const previousPermissions = (permissionRows.results || []).map((row) => row.permission);
  const revokedWalletCount = Number(walletCountRow?.active_count || 0);
  const createdAt = new Date().toISOString();
  const auditId = hex(bytes(16));
  const noticeId = hex(bytes(16));
  const guard = adminHolderGuardParams(context, "admin.roles.revoke");
  const statements = [
    db.prepare(
      "INSERT INTO auth_admin_governance_audit(audit_id,event_type,actor_account_id,target_account_id,reason,created_at,detail_json) " +
      "SELECT ?,'admin_role_revoked',?,?,?,?,? WHERE EXISTS(" +
      "SELECT 1 FROM auth_admin_roles r JOIN auth_admin_permissions p ON p.account_id = r.account_id " +
      "JOIN auth_admin_wallets w ON w.account_id = r.account_id JOIN auth_sessions s ON s.account_id = r.account_id " +
      "WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ? AND s.admin_expires_at > ? AND s.admin_authenticated_at > 0 AND s.admin_authenticated_at <= ? AND s.admin_expires_at <= s.expires_at AND s.admin_expires_at <= s.admin_authenticated_at + 600 " +
      "AND s.admin_wallet_address = w.address COLLATE NOCASE AND w.active = 1 AND p.permission = ?) " +
      "AND EXISTS(SELECT 1 FROM auth_admin_roles WHERE account_id = ?)"
    ).bind(auditId, actor.account_id, target.account_id, reason, createdAt,
      JSON.stringify({ permissionsRevoked: previousPermissions, walletsDisabled: revokedWalletCount }),
      ...guard, target.account_id),
    db.prepare(
      "DELETE FROM auth_admin_permissions WHERE account_id = ? AND EXISTS(SELECT 1 FROM auth_admin_governance_audit WHERE audit_id = ?)"
    ).bind(target.account_id, auditId),
    db.prepare(
      "UPDATE auth_admin_wallets SET active = 0 WHERE account_id = ? AND active = 1 " +
      "AND EXISTS(SELECT 1 FROM auth_admin_governance_audit WHERE audit_id = ?)"
    ).bind(target.account_id, auditId),
    db.prepare(
      "UPDATE auth_sessions SET admin_wallet_address = NULL,admin_authenticated_at = NULL,admin_expires_at = NULL " +
      "WHERE account_id = ? AND EXISTS(SELECT 1 FROM auth_admin_governance_audit WHERE audit_id = ?)"
    ).bind(target.account_id, auditId),
    db.prepare(
      "DELETE FROM auth_admin_roles WHERE account_id = ? AND EXISTS(SELECT 1 FROM auth_admin_governance_audit WHERE audit_id = ?)"
    ).bind(target.account_id, auditId),
    db.prepare(
      "INSERT INTO auth_admin_revocation_notices(notice_id,account_id,reason,created_at) " +
      "SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM auth_admin_governance_audit WHERE audit_id = ?)"
    ).bind(noticeId, target.account_id, reason, createdAt, auditId),
  ];
  const results = await db.batch(statements);
  if (Number(results?.[0]?.meta?.changes || 0) !== 1 ||
      Number(results?.[4]?.meta?.changes || 0) !== 1 ||
      Number(results?.[5]?.meta?.changes || 0) !== 1) {
    throw fail(409, "Administrator authority changed during revocation. Refresh and verify again.");
  }
  return json(200, {
    revoked: true,
    targetAccountIdentifier: target.account_identifier,
    role: "user",
    revokedWalletCount,
    revokedPermissions: previousPermissions,
    message: "Administrator authority, delegated permissions and enrolled administrator wallets have been revoked. The member's ordinary account sessions remain active.",
  });
}
async function acknowledgeAdminRevocationNotice(db, request, payload) {
  if (Object.keys(payload).length !== 1 || typeof payload.noticeId !== "string" || !/^[a-f0-9]{32}$/i.test(payload.noticeId)) {
    throw fail(400, "The administrator revocation notice reference is invalid.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in to acknowledge the administrator notice.");
  const result = await db.prepare(
    "UPDATE auth_admin_revocation_notices SET acknowledged_at = ? " +
    "WHERE notice_id = ? AND account_id = ? AND acknowledged_at IS NULL"
  ).bind(new Date().toISOString(), payload.noticeId.toLowerCase(), account.account_id).run();
  if (Number(result.meta?.changes || 0) !== 1) {
    throw fail(404, "That unacknowledged administrator notice could not be found for this account.");
  }
  const refreshed = await activeAccount(db, new Request(request.url, {
    headers: { Cookie: SESSION_COOKIE + "=" + cookie(request, SESSION_COOKIE) },
  }));
  return json(200, await summary(db, refreshed));
}



function createAdditionalWalletLinkMessage(config, accountIdentifier, ownerAddress, ownerChainId, address, chainId, action, challengeId, nonce, issuedAt, expiresAt) {
  const host = new URL(config.origin).host;
  const verb = action === "link" ? "link" : "unlink";
  return [
    host + " requests your authorization to " + verb + " an additional wallet for AstroCrown.",
    "",
    "AstroCrown account: " + accountIdentifier,
    "Permanent owner wallet: " + ownerAddress,
    "Owner network chain ID: " + ownerChainId,
    "Additional wallet: " + address,
    "Additional wallet chain ID: " + chainId,
    "Requested action: " + action,
    "Permission scope: wallet capabilities for explicitly initiated account operations only.",
    "This message does not authorize a blockchain transaction, token approval, transfer, payment or spending permission.",
    "Challenge ID: " + challengeId,
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
  ].join("\n");
}

async function issueAdditionalWalletLinkChallenge(db, env, request, payload, config) {
  const keys = Object.keys(payload).sort();
  if (keys.length !== 3 || keys.join(",") !== "action,address,chainId" ||
      !["link", "unlink"].includes(payload.action)) {
    throw fail(400, "Provide only the requested wallet action, EVM address and chain ID.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in with your permanent owner wallet before managing additional wallets.");
  const owner = await db.prepare(
    "SELECT address,chain_id FROM auth_primary_wallets WHERE account_id = ? AND active = 1 LIMIT 1"
  ).bind(account.account_id).first();
  if (!owner) {
    const primary = await db.prepare(
      "SELECT chain_namespace FROM auth_wallet_identity_registry WHERE account_id=? AND wallet_role='primary' AND active=1 LIMIT 1"
    ).bind(account.account_id).first();
    if (primary?.chain_namespace !== "eip155") {
      throw fail(403, "Additional-wallet linking for this primary wallet family is not enabled yet. Your permanent primary wallet remains the only account identity.");
    }
    throw fail(403, "This account has no active owner wallet. Additional wallets cannot replace account ownership.");
  }
  const address = normalizeEvmAddress(payload.address);
  const chainId = validateEvmChainId(payload.chainId);
  const ownerAddress = normalizeEvmAddress(owner.address);
  const ownerChainId = validateEvmChainId(Number(owner.chain_id));
  if (address.toLowerCase() === ownerAddress.toLowerCase()) {
    throw fail(400, "The permanent owner wallet cannot be linked or unlinked as an additional wallet.");
  }
  await rateLimit(
    db, env, request,
    payload.action === "link" ? "additional-wallet-link-options" : "additional-wallet-unlink-options",
    account.account_id, 8, 300,
  );
  if (payload.action === "link") {
    const primaryCollision = await db.prepare(
      "SELECT account_id FROM auth_primary_wallets WHERE address = ? COLLATE NOCASE AND active = 1 LIMIT 1"
    ).bind(address).first();
    if (primaryCollision) throw fail(409, "That address is already an immutable owner wallet and cannot be linked as an additional wallet.");
    const linked = await db.prepare(
      "SELECT account_id FROM auth_linked_wallets WHERE address = ? COLLATE NOCASE AND active = 1 LIMIT 1"
    ).bind(address).first();
    if (linked) throw fail(409, linked.account_id === account.account_id
      ? "This wallet is already linked to your account."
      : "This wallet is actively linked to another AstroCrown account.");
  } else {
    const linked = await db.prepare(
      "SELECT link_id FROM auth_linked_wallets WHERE account_id = ? AND address = ? COLLATE NOCASE AND chain_id = ? AND active = 1 LIMIT 1"
    ).bind(account.account_id, address, chainId).first();
    if (!linked) throw fail(404, "That additional wallet is not currently linked to this account.");
  }
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createAdditionalWalletLinkMessage(
    config, account.account_identifier, ownerAddress, ownerChainId,
    address, chainId, payload.action, challengeId, nonce, issuedAt, expiresAt,
  );
  await db.prepare(
    "DELETE FROM auth_wallet_link_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_link_challenges(challenge_id,account_id,session_token_hash,action,owner_address,owner_chain_id,address,chain_id,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, account.account_id, await hashText(token), payload.action,
    ownerAddress, ownerChainId, address, chainId, message, now, expires,
  ).run();
  return json(200, {
    challengeId,
    message,
    action: payload.action,
    ownerAddress,
    ownerChainId,
    address,
    chainId,
    expiresAt,
    ownerSignatureRequired: true,
    additionalWalletSignatureRequired: payload.action === "link",
    permissionScope: payload.action === "link" ? "wallet-capabilities-only" : null,
    transactionAuthorized: false,
    spendingAuthorized: false,
  });
}

async function verifyAdditionalWalletLink(db, env, request, payload) {
  const allowed = new Set(["challengeId", "message", "ownerSignature", "walletSignature", "permissionAuthorized"]);
  if (Object.keys(payload).some((key) => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.message !== "string" ||
      typeof payload.ownerSignature !== "string") {
    throw fail(400, "The additional-wallet authorization response is incomplete or contains unsupported fields.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in with your permanent owner wallet before managing additional wallets.");
  const token = cookie(request, SESSION_COOKIE);
  if (!token) throw fail(401, "The ordinary account session is no longer active.");
  const tokenHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_link_challenges WHERE challenge_id = ? AND account_id = ? AND session_token_hash = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, account.account_id, tokenHash, now).first();
  if (!challenge || payload.message !== challenge.message) {
    throw fail(401, "The additional-wallet authorization is missing, expired, already used or does not match the issued message.");
  }
  const owner = await db.prepare(
    "SELECT address,chain_id FROM auth_primary_wallets WHERE account_id = ? AND active = 1 LIMIT 1"
  ).bind(account.account_id).first();
  if (!owner ||
      normalizeEvmAddress(owner.address).toLowerCase() !== String(challenge.owner_address).toLowerCase() ||
      Number(owner.chain_id) !== Number(challenge.owner_chain_id)) {
    throw fail(409, "The permanent owner-wallet identity changed or is unavailable. No owner-wallet replacement is permitted.");
  }
  if (challenge.action === "link") {
    if (Object.keys(payload).length !== 5 || typeof payload.walletSignature !== "string" ||
        payload.permissionAuthorized !== true) {
      throw fail(400, "Linking requires a fresh signature from the additional wallet and explicit authorization for wallet capabilities.");
    }
  } else if (challenge.action === "unlink") {
    if (Object.keys(payload).length !== 3 || payload.walletSignature !== undefined || payload.permissionAuthorized !== undefined) {
      throw fail(400, "Unlinking requires only the permanent owner-wallet signature.");
    }
    const linked = await db.prepare(
      "SELECT link_id FROM auth_linked_wallets WHERE account_id = ? AND address = ? COLLATE NOCASE AND chain_id = ? AND active = 1 LIMIT 1"
    ).bind(account.account_id, challenge.address, Number(challenge.chain_id)).first();
    if (!linked) throw fail(409, "The additional wallet is no longer linked. Refresh the account and try again.");
  } else {
    throw fail(400, "The additional-wallet challenge action is invalid.");
  }
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_link_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND account_id = ? AND session_token_hash = ? AND action = ? " +
    "AND used_at IS NULL AND expires_at > ? AND message = ? " +
    "AND EXISTS(SELECT 1 FROM auth_sessions s WHERE s.token_hash = ? AND s.account_id = ? AND s.expires_at > ?) " +
    "AND EXISTS(SELECT 1 FROM auth_primary_wallets w WHERE w.account_id = ? AND w.address = ? COLLATE NOCASE AND w.chain_id = ? AND w.active = 1)"
  ).bind(
    marker, challenge.challenge_id, account.account_id, tokenHash, challenge.action,
    now, payload.message, tokenHash, account.account_id, now,
    account.account_id, challenge.owner_address, Number(challenge.owner_chain_id),
  ).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "The account session or owner-wallet authorization changed. Start a fresh wallet-management action.");
  }
  const ownerAddress = normalizeEvmAddress(challenge.owner_address);
  const address = normalizeEvmAddress(challenge.address);
  await verifyEvmPersonalSignature(payload.message, payload.ownerSignature, ownerAddress);
  const timestamp = new Date().toISOString();
  if (challenge.action === "link") {
    await verifyEvmPersonalSignature(payload.message, payload.walletSignature, address);
    const primaryCollision = await db.prepare(
      "SELECT account_id FROM auth_primary_wallets WHERE address = ? COLLATE NOCASE AND active = 1 LIMIT 1"
    ).bind(address).first();
    if (primaryCollision) throw fail(409, "That address is an immutable owner wallet and cannot be added as a secondary wallet.");
    const activeCollision = await db.prepare(
      "SELECT account_id FROM auth_linked_wallets WHERE address = ? COLLATE NOCASE AND active = 1 LIMIT 1"
    ).bind(address).first();
    if (activeCollision) throw fail(409, "That wallet became linked while this request was being verified. Refresh the account and try again.");
    const previous = await db.prepare(
      "SELECT link_id,active FROM auth_linked_wallets WHERE account_id = ? AND address = ? COLLATE NOCASE LIMIT 1"
    ).bind(account.account_id, address).first();
    if (previous && Number(previous.active) === 1) {
      throw fail(409, "This wallet is already linked to your account.");
    }
    if (previous) {
      const reactivated = await db.prepare(
        "UPDATE auth_linked_wallets SET chain_id = ?,family = 'evm-eoa',linked_at = ?,active = 1,revoked_at = NULL,permission_authorized_at = ? " +
        "WHERE link_id = ? AND account_id = ? AND active = 0 " +
        "AND NOT EXISTS(SELECT 1 FROM auth_linked_wallets w WHERE w.address = ? COLLATE NOCASE AND w.active = 1) " +
        "AND NOT EXISTS(SELECT 1 FROM auth_primary_wallets p WHERE p.address = ? COLLATE NOCASE AND p.active = 1)"
      ).bind(Number(challenge.chain_id), timestamp, timestamp, previous.link_id, account.account_id, address, address).run();
      if (Number(reactivated?.meta?.changes || 0) !== 1) {
        throw fail(409, "The wallet could not be relinked because its authorization state changed. Refresh and try again.");
      }
    } else {
      await db.prepare(
        "INSERT INTO auth_linked_wallets(link_id,account_id,address,chain_id,family,linked_at,active,permission_scope,permission_authorized_at) VALUES(?,?,?,?,'evm-eoa',?,1,'wallet-capabilities-only',?)"
      ).bind(hex(bytes(16)), account.account_id, address, Number(challenge.chain_id), timestamp, timestamp).run();
    }
    await db.prepare(
      "INSERT INTO auth_security_audit(audit_id,account_id,event_type,created_at,detail) VALUES(?,?,'additional_wallet_linked',?,'owner_signature_verified=true;additional_wallet_signature_verified=true;permission_scope=wallet-capabilities-only;transaction_authorized=false')"
    ).bind(b64u(bytes(16)), account.account_id, timestamp).run();
  } else {
    const revoked = await db.prepare(
      "UPDATE auth_linked_wallets SET active = 0,revoked_at = ?,permission_authorized_at = NULL " +
      "WHERE account_id = ? AND address = ? COLLATE NOCASE AND chain_id = ? AND active = 1"
    ).bind(timestamp, account.account_id, address, Number(challenge.chain_id)).run();
    if (Number(revoked?.meta?.changes || 0) !== 1) {
      throw fail(409, "The additional wallet could not be unlinked because its state changed. Refresh and try again.");
    }
    await db.prepare(
      "INSERT INTO auth_security_audit(audit_id,account_id,event_type,created_at,detail) VALUES(?,?,'additional_wallet_unlinked',?,'owner_signature_verified=true;wallet_capabilities_permission_revoked=true;transaction_authorized=false')"
    ).bind(b64u(bytes(16)), account.account_id, timestamp).run();
  }
  const refreshed = await activeAccount(db, new Request(request.url, {
    headers: { Cookie: SESSION_COOKIE + "=" + token },
  }));
  if (!refreshed) throw fail(401, "The account session ended before the wallet update could be confirmed.");
  const result = await summary(db, refreshed);
  result.additionalWalletAction = challenge.action;
  result.transactionAuthorized = false;
  result.spendingAuthorized = false;
  result.message = challenge.action === "link"
    ? "The additional wallet was linked and its wallet-capabilities permission was freshly authorized. Transactions and spending still require separate approval."
    : "The additional wallet was unlinked and its AstroCrown permission was revoked. It may be linked again later with fresh wallet proofs and authorization.";
  return json(200, result);
}

async function issuePrimaryWalletAuthenticationChallenge(db, env, request, payload, config) {
  const allowed = new Set(["address", "chainId", "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged", "privacyPolicyVersion"]);
  if (Object.keys(payload).length !== allowed.size || Object.keys(payload).some((key) => !allowed.has(key)) ||
      !Object.prototype.hasOwnProperty.call(payload, "address") ||
      !Object.prototype.hasOwnProperty.call(payload, "chainId")) {
    throw fail(400, "Provide only the EVM wallet address, chain ID and required current account agreement versions.");
  }
  validateAccountAgreement(payload);
  const address = normalizeEvmAddress(payload.address);
  const chainId = validateEvmChainId(payload.chainId);
  const chainNamespace = "eip155";
  const chainReference = String(chainId);
  const addressKey = address.toLowerCase();
  const addressFormat = "evm-checksummed-hex";
  const proofMethod = "eip191-personal-sign";
  const walletFamily = primaryWalletAuthAdapter(chainNamespace, proofMethod);
  await rateLimit(db, env, request, "primary-wallet-auth-options", "wallet-sign-in", 20, 300);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createPrimaryWalletSignInMessage(
    config, address, chainId, challengeId, nonce, issuedAt, expiresAt
  );
  await db.prepare(
    "DELETE FROM auth_wallet_identity_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, chainNamespace, chainReference, address, addressKey,
    addressFormat, walletFamily, proofMethod, message, now, expires,
  ).run();
  return json(200, {
    challengeId,
    message,
    address,
    chainId,
    expiresAt,
    signatureOnly: true,
    transactionAuthorized: false,
    walletFamily,
    walletIdentity: {
      chainNamespace,
      chainReference,
      address,
      addressKey,
      addressFormat,
      walletFamily,
      proofMethod,
    },
  });
}

function validateAccountAgreement(payload) {
  if (payload.accountTermsAccepted !== true || payload.accountTermsVersion !== ACCOUNT_TERMS_VERSION ||
      payload.walletTermsVersion !== WALLET_TERMS_VERSION ||
      payload.privacyAcknowledged !== true || payload.privacyPolicyVersion !== PRIVACY_POLICY_VERSION) {
    throw fail(400, "Accept the current Terms & Conditions and acknowledge the current Privacy Policy before connecting to your AstroCrown account.");
  }
}

async function walletIdentityAgreementDigest(env, identityData) {
  const secret = env.RATE_LIMIT_HMAC_KEY || (env.ENVIRONMENT === "local" ? "local-development-only-not-for-staging" : "");
  if (typeof secret !== "string" || secret.length < 32) {
    throw fail(503, "The agreement-recording service is not configured. No wallet or account connection was completed.");
  }
  formatCaip2ChainId(identityData.chainNamespace, identityData.chainReference);
  formatCaip10AccountId(identityData.chainNamespace, identityData.chainReference, identityData.address);
  const canonical = [identityData.chainNamespace, identityData.chainReference, identityData.addressKey].join("\0");
  return hmac(secret, "astro-wallet-agreement-identity\0" + canonical);
}

async function completePrimaryWalletAuthentication(db, env, payload, config, identityData, now) {
  validateAccountAgreement(payload);
  const evmExternallyOwnedIdentity = identityData.chainNamespace === "eip155" && identityData.walletFamily === "evm-eoa";
  const identityQuery = evmExternallyOwnedIdentity
    ? db.prepare(
      "SELECT account_id FROM auth_wallet_identity_registry " +
      "WHERE chain_namespace = ? AND address_key = ? " +
      "AND wallet_role = 'primary' AND active = 1 LIMIT 1"
    ).bind(identityData.chainNamespace, identityData.addressKey)
    : db.prepare(
      "SELECT account_id FROM auth_wallet_identity_registry " +
      "WHERE chain_namespace = ? AND chain_reference = ? AND address_key = ? " +
      "AND wallet_role = 'primary' AND active = 1 LIMIT 1"
    ).bind(identityData.chainNamespace, identityData.chainReference, identityData.addressKey);
  const linkedQuery = evmExternallyOwnedIdentity
    ? db.prepare(
      "SELECT account_id FROM auth_wallet_identity_registry " +
      "WHERE chain_namespace = ? AND address_key = ? " +
      "AND wallet_role = 'linked' AND active = 1 LIMIT 1"
    ).bind(identityData.chainNamespace, identityData.addressKey)
    : db.prepare(
      "SELECT account_id FROM auth_wallet_identity_registry " +
      "WHERE chain_namespace = ? AND chain_reference = ? AND address_key = ? " +
      "AND wallet_role = 'linked' AND active = 1 LIMIT 1"
    ).bind(identityData.chainNamespace, identityData.chainReference, identityData.addressKey);
  const [identity, linkedIdentity] = await Promise.all([identityQuery.first(), linkedQuery.first()]);
  if (linkedIdentity && (!identity || linkedIdentity.account_id !== identity.account_id)) {
    throw fail(409, "This wallet is linked as an additional wallet and cannot be used to sign in or create another AstroCrown account. Sign in with its permanent owner wallet first.");
  }

  let accountRecord;
  if (!identity) {
    if (payload.createAccount !== true) {
      throw fail(404, "No AstroCrown account is linked to this wallet. Continue with the account creation step after reviewing the owner-wallet warning.");
    }
    if (payload.walletLossAcknowledged !== true || payload.walletLossNoticeVersion !== WALLET_LOSS_NOTICE_VERSION) {
      throw fail(409, "ACCOUNT_CREATION_REQUIRES_OWNER_ACKNOWLEDGEMENT: Read and acknowledge the permanent primary-wallet loss and recovery warning, then explicitly choose Create account.");
    }
    const referral = payload.referralId == null ? "" : String(payload.referralId).trim();
    if (referral && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(referral)) {
      throw fail(400, "Enter a valid Referral ID or leave the field blank.");
    }
    const accountIdentifier = "AC-" + hex(bytes(5)).toUpperCase();
    const accountPrimaryId = b64u(bytes(16));
    const userHandle = b64u(bytes(16));
    const walletId = hex(bytes(16));
    const token = b64u(bytes(32));
    const tokenHash = await hashText(token);
    const sessionRef = hex(bytes(16));
    const created = new Date().toISOString();
    const expires = now + SESSION_SECONDS;
    const walletInsert = identityData.chainNamespace === "eip155" && identityData.walletFamily === "evm-eoa"
      ? db.prepare(
        "INSERT INTO auth_primary_wallets(wallet_id,account_id,address,chain_id,created_at,active,proof_type) VALUES(?,?,?,?,?,1,'eip191-personal-sign')"
      ).bind(walletId, accountPrimaryId, identityData.address, identityData.chainId, created)
      : db.prepare(
        "INSERT INTO auth_wallet_identity_registry(identity_id,account_id,wallet_role,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,created_at,active,permission_scope,permission_authorized_at) " +
        "VALUES(?,?,'primary',?,?,?,?,?,?,?, ?,1,NULL,NULL)"
      ).bind(
        "primary:" + walletId,
        accountPrimaryId,
        identityData.chainNamespace,
        identityData.chainReference,
        identityData.address,
        identityData.addressKey,
        identityData.addressFormat,
        identityData.walletFamily,
        identityData.proofMethod,
        created,
      );
    const acceptedAt = new Date().toISOString();
    const identityDigest = await walletIdentityAgreementDigest(env, identityData);
    const providerId = typeof payload.walletProviderId === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(payload.walletProviderId)
      ? payload.walletProviderId : "unspecified";
    const auditDetail = "wallet_signature_verified=true;wallet_namespace=" + identityData.chainNamespace +
      ";wallet_family=" + identityData.walletFamily + ";proof_method=" + identityData.proofMethod +
      ";account_terms_version=" + ACCOUNT_TERMS_VERSION + ";wallet_terms_version=" + WALLET_TERMS_VERSION +
      ";privacy_policy_version=" + PRIVACY_POLICY_VERSION + ";transaction_authorized=false";
    try {
      await db.batch([
        db.prepare(
          "INSERT INTO auth_accounts(account_id,account_identifier,user_handle,created_at,avatar_id,referral_id,terms_version,terms_accepted_at,wallet_loss_notice_version,wallet_loss_accepted_at,role) " +
          "VALUES(?,?,?,?,'person',?,?,?,?,?,'user')"
        ).bind(accountPrimaryId, accountIdentifier, userHandle, created, referral, ACCOUNT_TERMS_VERSION, acceptedAt, WALLET_LOSS_NOTICE_VERSION, acceptedAt),
        walletInsert,
        db.prepare(
          "INSERT INTO auth_agreement_acceptances(acceptance_id,account_id,consent_scope,wallet_identity_hash,chain_namespace,chain_reference,provider_id,account_terms_version,wallet_terms_version,privacy_policy_version,accepted_at) VALUES(?,?,'account',?,?,?,?,?,?,?,?)"
        ).bind(b64u(bytes(16)), accountPrimaryId, identityDigest, identityData.chainNamespace, identityData.chainReference, providerId, ACCOUNT_TERMS_VERSION, WALLET_TERMS_VERSION, PRIVACY_POLICY_VERSION, acceptedAt),
        db.prepare(
          "INSERT INTO auth_sessions(token_hash,account_id,session_ref,created_at,expires_at) VALUES(?,?,?,?,?)"
        ).bind(tokenHash, accountPrimaryId, sessionRef, now, expires),
        db.prepare(
          "INSERT INTO auth_security_audit(audit_id,account_id,event_type,created_at,detail) VALUES(?,?,'account_created_with_primary_wallet',?,?)"
        ).bind(b64u(bytes(16)), accountPrimaryId, acceptedAt, auditDetail),
      ]);
    } catch {
      throw fail(409, "This wallet could not be registered as a new AstroCrown identity. It may already be linked to an account; try signing in again.");
    }
    const syntheticRequest = new Request(config.origin, {
      headers: { Cookie: SESSION_COOKIE + "=" + token },
    });
    accountRecord = await activeAccount(db, syntheticRequest);
    if (!accountRecord) throw fail(500, "The new wallet account session could not be initialized.");
    const result = await summary(db, accountRecord);
    result.walletAccountCreated = true;
    result.message = "Your AstroCrown account was created with your primary wallet. AstroCrown never receives your wallet's private key or recovery phrase.";
    return json(200, result, { "Set-Cookie": sessionCookie(token, new URL(config.origin)) });
  }

  const token = b64u(bytes(32));
  const tokenHash = await hashText(token);
  const sessionRef = hex(bytes(16));
  const expires = now + SESSION_SECONDS;
  const timestamp = new Date().toISOString();
  const identityDigest = await walletIdentityAgreementDigest(env, identityData);
  const providerId = typeof payload.walletProviderId === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(payload.walletProviderId)
    ? payload.walletProviderId : "unspecified";
  const auditDetail = "wallet_signature_verified=true;wallet_namespace=" + identityData.chainNamespace +
    ";wallet_family=" + identityData.walletFamily + ";proof_method=" + identityData.proofMethod +
    ";account_terms_version=" + ACCOUNT_TERMS_VERSION + ";wallet_terms_version=" + WALLET_TERMS_VERSION +
    ";privacy_policy_version=" + PRIVACY_POLICY_VERSION + ";transaction_authorized=false";
  await db.batch([
    db.prepare(
      "UPDATE auth_accounts SET terms_version = ?, terms_accepted_at = ? WHERE account_id = ?"
    ).bind(ACCOUNT_TERMS_VERSION, timestamp, identity.account_id),
    db.prepare(
      "INSERT INTO auth_sessions(token_hash,account_id,session_ref,created_at,expires_at) VALUES(?,?,?,?,?)"
    ).bind(tokenHash, identity.account_id, sessionRef, now, expires),
    db.prepare(
      "INSERT INTO auth_agreement_acceptances(acceptance_id,account_id,consent_scope,wallet_identity_hash,chain_namespace,chain_reference,provider_id,account_terms_version,wallet_terms_version,privacy_policy_version,accepted_at) VALUES(?,?,'account',?,?,?,?,?,?,?,?)"
    ).bind(b64u(bytes(16)), identity.account_id, identityDigest, identityData.chainNamespace, identityData.chainReference, providerId, ACCOUNT_TERMS_VERSION, WALLET_TERMS_VERSION, PRIVACY_POLICY_VERSION, timestamp),
    db.prepare(
      "INSERT INTO auth_security_audit(audit_id,account_id,event_type,created_at,detail) VALUES(?,?,'primary_wallet_sign_in',?,?)"
    ).bind(b64u(bytes(16)), identity.account_id, timestamp, auditDetail),
  ]);
  accountRecord = await activeAccount(db, new Request(config.origin, {
    headers: { Cookie: SESSION_COOKIE + "=" + token },
  }));
  if (!accountRecord) throw fail(401, "Wallet sign-in could not be completed. Start again.");
  const result = await summary(db, accountRecord);
  result.walletAccountCreated = false;
  result.message = "You are signed in to AstroCrown with your primary identity wallet.";
  return json(200, result, { "Set-Cookie": sessionCookie(token, new URL(config.origin)) });
}

async function verifyPrimaryWalletAuthentication(db, env, request, payload, config) {
  const allowed = new Set([
    "challengeId", "message", "signature", "createAccount",
    "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged", "privacyPolicyVersion", "walletProviderId", "walletLossAcknowledged", "walletLossNoticeVersion", "referralId",
  ]);
  if (Object.keys(payload).some((key) => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.message !== "string" ||
      typeof payload.signature !== "string" ||
      typeof payload.createAccount !== "boolean") {
    throw fail(400, "The primary-wallet sign-in response is incomplete or contains unsupported fields.");
  }
  await rateLimit(db, env, request, "primary-wallet-auth-verify", "wallet-sign-in", 12, 300);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_identity_challenges WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, now).first();
  if (!challenge || payload.message !== challenge.message) {
    throw fail(401, "The wallet sign-in request is missing, expired, already used or does not match the issued message.");
  }
  const walletFamily = primaryWalletAuthAdapter(challenge.chain_namespace, challenge.proof_method);
  if (walletFamily !== challenge.wallet_family || challenge.address_format !== "evm-checksummed-hex" ||
      challenge.chain_namespace !== "eip155") {
    throw fail(401, "This wallet identity does not have a qualified account sign-in proof adapter.");
  }
  const address = normalizeEvmAddress(challenge.address);
  const chainId = validateEvmChainId(Number(challenge.chain_reference));
  if (challenge.address_key !== address.toLowerCase()) {
    throw fail(401, "The wallet address identity failed canonical normalization.");
  }
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_identity_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ? AND message = ?"
  ).bind(marker, payload.challengeId, now, payload.message).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "This wallet sign-in request has already been used. Start again.");
  }
  await verifyEvmPersonalSignature(payload.message, payload.signature, address);
  return completePrimaryWalletAuthentication(db, env, payload, config, {
    chainNamespace: "eip155",
    chainReference: String(chainId),
    address,
    addressKey: address.toLowerCase(),
    addressFormat: challenge.address_format,
    walletFamily,
    proofMethod: challenge.proof_method,
    chainId,
  }, now);
}

async function issueSolanaPrimaryWalletAuthenticationChallenge(db, env, request, payload, config) {
  const keys = Object.keys(payload).sort();
  const expected = "accountTermsAccepted,accountTermsVersion,address,chainReference,privacyAcknowledged,privacyPolicyVersion,proofMethod,walletTermsVersion";
  if (keys.length !== 8 || keys.join(",") !== expected ||
      payload.chainReference !== SOLANA_MAINNET_CHAIN_REFERENCE ||
      !["solana-ed25519-message", "solana-offchain-message-v1"].includes(payload.proofMethod)) {
    throw fail(400, "Provide a canonical Solana mainnet address, the supported proof method and required current account agreement versions.");
  }
  validateAccountAgreement(payload);
  let normalized;
  try {
    normalized = normalizeSolanaAddress(payload.address);
  } catch {
    throw fail(400, "The selected Solana wallet address is not a canonical 32-byte public key.");
  }
  const chainNamespace = SOLANA_MAINNET_CHAIN_NAMESPACE;
  const chainReference = SOLANA_MAINNET_CHAIN_REFERENCE;
  const addressFormat = "solana-base58-32";
  const proofMethod = payload.proofMethod;
  const walletFamily = primaryWalletAuthAdapter(chainNamespace, proofMethod);
  await rateLimit(db, env, request, "primary-wallet-auth-options-solana", "wallet-sign-in", 20, 300);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createSolanaPrimaryWalletSignInMessage(
    config, normalized.address, challengeId, nonce, issuedAt, expiresAt,
  );
  await db.prepare(
    "DELETE FROM auth_wallet_identity_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, chainNamespace, chainReference, normalized.address, normalized.addressKey,
    addressFormat, walletFamily, proofMethod, message, now, expires,
  ).run();
  return json(200, {
    challengeId,
    message,
    address: normalized.address,
    chainNamespace,
    chainReference,
    expiresAt,
    signatureOnly: true,
    transactionAuthorized: false,
    walletFamily,
    proofMethod,
    walletIdentity: {
      chainNamespace,
      chainReference,
      address: normalized.address,
      addressKey: normalized.addressKey,
      addressFormat,
      walletFamily,
      proofMethod,
    },
  });
}

async function verifySolanaPrimaryWalletAuthentication(db, env, request, payload, config) {
  const allowed = new Set([
    "challengeId", "message", "signature", "signedOffchainMessage", "createAccount",
    "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged", "privacyPolicyVersion", "walletProviderId", "walletLossAcknowledged", "walletLossNoticeVersion", "referralId",
  ]);
  if (Object.keys(payload).some((key) => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.message !== "string" ||
      typeof payload.signature !== "string" ||
      typeof payload.createAccount !== "boolean") {
    throw fail(400, "The Solana primary-wallet sign-in response is incomplete or contains unsupported fields.");
  }
  await rateLimit(db, env, request, "primary-wallet-auth-verify-solana", "wallet-sign-in", 12, 300);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_identity_challenges WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, now).first();
  if (!challenge || payload.message !== challenge.message) {
    throw fail(401, "The Solana wallet sign-in request is missing, expired, already used or does not match the issued message.");
  }
  const walletFamily = primaryWalletAuthAdapter(challenge.chain_namespace, challenge.proof_method);
  if (walletFamily !== "solana-wallet-standard" || challenge.wallet_family !== walletFamily ||
      challenge.chain_namespace !== SOLANA_MAINNET_CHAIN_NAMESPACE || challenge.chain_reference !== SOLANA_MAINNET_CHAIN_REFERENCE ||
      challenge.address_format !== "solana-base58-32") {
    throw fail(401, "This Solana wallet identity does not have a qualified account sign-in proof adapter.");
  }
  let normalized;
  try {
    normalized = normalizeSolanaAddress(challenge.address);
  } catch {
    throw fail(401, "The Solana wallet address failed canonical normalization.");
  }
  if (challenge.address_key !== normalized.addressKey) {
    throw fail(401, "The Solana wallet address identity failed canonical normalization.");
  }
  if (challenge.proof_method === "solana-ed25519-message" && payload.signedOffchainMessage !== undefined) {
    throw fail(400, "A raw Solana message proof cannot include an off-chain message envelope.");
  }
  if (challenge.proof_method === "solana-offchain-message-v1" &&
      typeof payload.signedOffchainMessage !== "string") {
    throw fail(400, "The Solana off-chain proof must include the exact version-1 message bytes signed by the wallet.");
  }
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_identity_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ? AND message = ?"
  ).bind(marker, payload.challengeId, now, payload.message).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "This Solana wallet sign-in request has already been used. Start again.");
  }
  const verified = await verifySolanaPrimaryWalletSignature({
    address: normalized.address,
    message: challenge.message,
    signature: payload.signature,
    proofMethod: challenge.proof_method,
    signedOffchainMessage: payload.signedOffchainMessage,
  });
  if (!verified) throw fail(401, "The Solana wallet signature or the exact signed message could not be verified.");
  return completePrimaryWalletAuthentication(db, env, payload, config, {
    chainNamespace: SOLANA_MAINNET_CHAIN_NAMESPACE,
    chainReference: SOLANA_MAINNET_CHAIN_REFERENCE,
    address: normalized.address,
    addressKey: normalized.addressKey,
    addressFormat: challenge.address_format,
    walletFamily,
    proofMethod: challenge.proof_method,
    chainId: null,
  }, now);
}


function createSuiMainnetVerificationClient(env) {
  const endpoint = typeof env.SUI_MAINNET_GRPC_URL === "string" && env.SUI_MAINNET_GRPC_URL.trim()
    ? env.SUI_MAINNET_GRPC_URL.trim()
    : "https://fullnode.mainnet.sui.io:443";
  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw fail(503, "The Sui mainnet verification endpoint is not configured correctly.");
  }
  // Keep the public staging verifier on the published Mysten Labs mainnet
  // endpoint. A deployment variable must not turn this account-signature
  // verifier into a general-purpose outbound HTTP/gRPC proxy.
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "fullnode.mainnet.sui.io" ||
      (parsed.port && parsed.port !== "443") || parsed.pathname !== "/" ||
      parsed.search || parsed.username || parsed.password || parsed.hash) {
    throw fail(503, "The Sui mainnet verifier must use the official fullnode.mainnet.sui.io HTTPS endpoint.");
  }
  return new SuiGrpcClient({ network: "mainnet", baseUrl: parsed.toString() });
}

async function issueSuiPrimaryWalletAuthenticationChallenge(db, env, request, payload, config) {
  const keys = Object.keys(payload).sort();
  const expected = "accountTermsAccepted,accountTermsVersion,address,chainReference,privacyAcknowledged,privacyPolicyVersion,walletTermsVersion";
  if (keys.length !== 7 || keys.join(",") !== expected ||
      payload.chainReference !== SUI_MAINNET_CHAIN_REFERENCE) {
    throw fail(400, "Provide an exact Sui mainnet address and the required current account agreement versions.");
  }
  validateAccountAgreement(payload);
  let normalized;
  try {
    normalized = normalizeSuiPrimaryWalletAddress(payload.address);
  } catch {
    throw fail(400, "The selected Sui address is not a valid canonical account address.");
  }
  const chainNamespace = SUI_MAINNET_CHAIN_NAMESPACE;
  const chainReference = SUI_MAINNET_CHAIN_REFERENCE;
  const addressFormat = SUI_ADDRESS_FORMAT;
  const proofMethod = SUI_PERSONAL_MESSAGE_PROOF_METHOD;
  const walletFamily = primaryWalletAuthAdapter(chainNamespace, proofMethod);
  if (walletFamily !== SUI_WALLET_FAMILY) throw fail(400, "The Sui personal-message authentication adapter is not enabled.");
  await rateLimit(db, env, request, "primary-wallet-auth-options-sui", "wallet-sign-in", 20, 300);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createSuiPrimaryWalletSignInMessage(
    config, normalized.address, challengeId, nonce, issuedAt, expiresAt,
  );
  await db.prepare(
    "DELETE FROM auth_wallet_identity_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, chainNamespace, chainReference, normalized.address, normalized.addressKey,
    addressFormat, walletFamily, proofMethod, message, now, expires,
  ).run();
  return json(200, {
    challengeId,
    message,
    address: normalized.address,
    chainNamespace,
    chainReference,
    addressFormat,
    expiresAt,
    signatureOnly: true,
    transactionAuthorized: false,
    spendingAuthorized: false,
    walletFamily,
    proofMethod,
    walletIdentity: {
      chainNamespace,
      chainReference,
      address: normalized.address,
      addressKey: normalized.addressKey,
      addressFormat,
      walletFamily,
      proofMethod,
    },
  });
}

async function verifySuiPrimaryWalletAuthentication(db, env, request, payload, config) {
  const allowed = new Set([
    "challengeId", "message", "signature", "signedMessageBytes", "createAccount",
    "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged",
    "privacyPolicyVersion", "walletProviderId", "walletLossAcknowledged", "walletLossNoticeVersion", "referralId",
  ]);
  if (Object.keys(payload).some((key) => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.message !== "string" ||
      typeof payload.signature !== "string" ||
      typeof payload.signedMessageBytes !== "string" ||
      typeof payload.createAccount !== "boolean") {
    throw fail(400, "The Sui primary-wallet sign-in response is incomplete or contains unsupported fields.");
  }
  await rateLimit(db, env, request, "primary-wallet-auth-verify-sui", "wallet-sign-in", 12, 300);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_identity_challenges WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, now).first();
  if (!challenge || payload.message !== challenge.message) {
    throw fail(401, "The Sui wallet sign-in request is missing, expired, already used or does not match the issued message.");
  }
  const walletFamily = primaryWalletAuthAdapter(challenge.chain_namespace, challenge.proof_method);
  if (walletFamily !== SUI_WALLET_FAMILY || challenge.wallet_family !== walletFamily ||
      challenge.chain_namespace !== SUI_MAINNET_CHAIN_NAMESPACE ||
      challenge.chain_reference !== SUI_MAINNET_CHAIN_REFERENCE ||
      challenge.address_format !== SUI_ADDRESS_FORMAT ||
      challenge.proof_method !== SUI_PERSONAL_MESSAGE_PROOF_METHOD) {
    throw fail(401, "This Sui wallet identity does not have a qualified mainnet personal-message proof adapter.");
  }
  let normalized;
  try {
    normalized = normalizeSuiPrimaryWalletAddress(challenge.address);
  } catch {
    throw fail(401, "The Sui wallet address failed canonical normalization.");
  }
  if (challenge.address_key !== normalized.addressKey) {
    throw fail(401, "The Sui wallet address identity failed canonical normalization.");
  }
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_identity_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ? AND message = ?"
  ).bind(marker, payload.challengeId, now, payload.message).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "This Sui wallet sign-in request has already been used. Start again.");
  }

  let client;
  let chain;
  try {
    client = createSuiMainnetVerificationClient(env);
    chain = await client.getChainIdentifier();
  } catch {
    throw fail(503, "Sui mainnet account verification is temporarily unavailable. Your one-time sign-in request was consumed; start again when verification is available.");
  }
  if (!chain || chain.chainIdentifier !== SUI_MAINNET_CHAIN_IDENTIFIER) {
    throw fail(503, "The configured Sui verification endpoint did not confirm the official Sui mainnet chain identity.");
  }

  let verified;
  try {
    verified = await verifySuiPrimaryWalletSignature({
      client,
      address: normalized.address,
      message: challenge.message,
      signature: payload.signature,
      signedMessageBytes: payload.signedMessageBytes,
    });
  } catch {
    throw fail(503, "Sui mainnet could not verify this account signature. No account session was created; request a fresh challenge and retry.");
  }
  if (!verified) throw fail(401, "The Sui personal-message signature is invalid or is not authorized for the exact selected Sui account.");

  return completePrimaryWalletAuthentication(db, env, payload, config, {
    chainNamespace: SUI_MAINNET_CHAIN_NAMESPACE,
    chainReference: SUI_MAINNET_CHAIN_REFERENCE,
    address: normalized.address,
    addressKey: normalized.addressKey,
    addressFormat: SUI_ADDRESS_FORMAT,
    walletFamily,
    proofMethod: SUI_PERSONAL_MESSAGE_PROOF_METHOD,
    chainId: null,
  }, now);
}


async function issueAptosPrimaryWalletAuthenticationChallenge(db, env, request, payload, config) {
  const keys = Object.keys(payload).sort();
  const expected = "accountTermsAccepted,accountTermsVersion,address,chainReference,privacyAcknowledged,privacyPolicyVersion,walletTermsVersion";
  if (keys.length !== 7 || keys.join(",") !== expected ||
      payload.chainReference !== APTOS_MAINNET_CHAIN_REFERENCE) {
    throw fail(400, "Provide an exact Aptos mainnet account address and the required current account agreement versions.");
  }
  validateAccountAgreement(payload);
  let normalized;
  try {
    normalized = normalizeAptosPrimaryWalletAddress(payload.address);
  } catch {
    throw fail(400, "The selected Aptos account address is not a valid 32-byte hexadecimal address.");
  }

  const proofMethod = APTOS_SIWA_PROOF_METHOD;
  const walletFamily = primaryWalletAuthAdapter(APTOS_MAINNET_CHAIN_NAMESPACE, proofMethod);
  if (walletFamily !== APTOS_WALLET_FAMILY) {
    throw fail(400, "The Aptos SIWA authentication adapter is not enabled.");
  }
  await rateLimit(db, env, request, "primary-wallet-auth-options-aptos", "wallet-sign-in", 20, 300);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = b64u(bytes(24));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const input = createAptosPrimaryWalletSignInInput(
    config, normalized.address, challengeId, nonce, issuedAt, expiresAt,
  );
  const message = createAptosPrimaryWalletSignInMessage(input);

  await db.prepare(
    "DELETE FROM auth_wallet_identity_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, APTOS_MAINNET_CHAIN_NAMESPACE, APTOS_MAINNET_CHAIN_REFERENCE,
    normalized.address, normalized.addressKey, APTOS_ADDRESS_FORMAT, walletFamily,
    proofMethod, message, now, expires,
  ).run();

  return json(200, {
    challengeId,
    message,
    input,
    address: normalized.address,
    chainNamespace: APTOS_MAINNET_CHAIN_NAMESPACE,
    chainReference: APTOS_MAINNET_CHAIN_REFERENCE,
    addressFormat: APTOS_ADDRESS_FORMAT,
    expiresAt,
    signatureOnly: true,
    transactionAuthorized: false,
    spendingAuthorized: false,
    walletFamily,
    proofMethod,
    walletIdentity: {
      chainNamespace: APTOS_MAINNET_CHAIN_NAMESPACE,
      chainReference: APTOS_MAINNET_CHAIN_REFERENCE,
      address: normalized.address,
      addressKey: normalized.addressKey,
      addressFormat: APTOS_ADDRESS_FORMAT,
      walletFamily,
      proofMethod,
    },
  });
}

async function verifyAptosPrimaryWalletAuthentication(db, env, request, payload, config) {
  const allowed = new Set([
    "challengeId", "output", "createAccount",
    "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged",
    "privacyPolicyVersion", "walletProviderId", "walletLossAcknowledged", "walletLossNoticeVersion", "referralId",
  ]);
  if (Object.keys(payload).some((key) => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.createAccount !== "boolean" ||
      !payload.output || typeof payload.output !== "object" || Array.isArray(payload.output)) {
    throw fail(400, "The Aptos SIWA sign-in response is incomplete or contains unsupported fields.");
  }

  const outputKeys = Object.keys(payload.output).sort().join(",");
  if (outputKeys !== "input,publicKey,signature,type,version" ||
      payload.output.version !== "3" ||
      !["ed25519", "multi_ed25519", "single_key", "multi_key"].includes(payload.output.type) ||
      typeof payload.output.publicKey !== "string" ||
      typeof payload.output.signature !== "string" ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(payload.output.publicKey) ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(payload.output.signature) ||
      payload.output.publicKey.length > 32768 ||
      payload.output.signature.length > 32768 ||
      !payload.output.input || typeof payload.output.input !== "object" ||
      Array.isArray(payload.output.input)) {
    throw fail(400, "The Aptos SIWA output format or public-key signing scheme is not supported.");
  }

  const inputKeys = Object.keys(payload.output.input).sort().join(",");
  if (inputKeys !== "address,chainId,domain,expirationTime,issuedAt,nonce,requestId,statement,uri,version" ||
      typeof payload.output.input.address !== "string" ||
      typeof payload.output.input.domain !== "string" ||
      typeof payload.output.input.uri !== "string" ||
      typeof payload.output.input.version !== "string" ||
      typeof payload.output.input.chainId !== "string" ||
      typeof payload.output.input.statement !== "string" ||
      typeof payload.output.input.nonce !== "string" ||
      typeof payload.output.input.issuedAt !== "string" ||
      typeof payload.output.input.expirationTime !== "string" ||
      typeof payload.output.input.requestId !== "string" ||
      payload.output.input.domain.length > 255 ||
      payload.output.input.uri.length > 2048 ||
      payload.output.input.statement.length > 512 ||
      payload.output.input.nonce.length > 128 ||
      payload.output.input.requestId.length > 128) {
    throw fail(400, "The Aptos SIWA message contains missing, extra or oversized fields.");
  }

  await rateLimit(db, env, request, "primary-wallet-auth-verify-aptos", "wallet-sign-in", 12, 300);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_identity_challenges WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, now).first();
  if (!challenge) {
    throw fail(401, "The Aptos wallet sign-in request is missing, expired or already used. Start again.");
  }
  const walletFamily = primaryWalletAuthAdapter(challenge.chain_namespace, challenge.proof_method);
  if (walletFamily !== APTOS_WALLET_FAMILY || challenge.wallet_family !== walletFamily ||
      challenge.chain_namespace !== APTOS_MAINNET_CHAIN_NAMESPACE ||
      challenge.chain_reference !== APTOS_MAINNET_CHAIN_REFERENCE ||
      challenge.address_format !== APTOS_ADDRESS_FORMAT ||
      challenge.proof_method !== APTOS_SIWA_PROOF_METHOD) {
    throw fail(401, "This Aptos wallet identity does not have a qualified mainnet SIWA proof adapter.");
  }
  let normalized;
  try {
    normalized = normalizeAptosPrimaryWalletAddress(challenge.address);
  } catch {
    throw fail(401, "The Aptos owner address failed canonical normalization.");
  }
  if (challenge.address_key !== normalized.addressKey) {
    throw fail(401, "The Aptos owner identity failed canonical normalization.");
  }

  // The server message is the source of truth. The wallet-supplied input is
  // checked against it by the official SIWA verifier after BCS deserialization.
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_identity_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ? AND message = ?"
  ).bind(marker, payload.challengeId, now, challenge.message).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "This Aptos wallet sign-in request has already been used. Start again.");
  }

  let aptosClient;
  try {
    aptosClient = createAptosMainnetVerificationClient();
    await verifyAptosMainnetChain(aptosClient);
  } catch {
    throw fail(503, "Aptos mainnet account verification is temporarily unavailable or did not confirm chain ID 1. Your one-time sign-in request was consumed; start again when verification is available.");
  }

  let verified;
  try {
    verified = await verifyAptosPrimaryWalletSignIn({
      client: aptosClient,
      expectedMessage: challenge.message,
      serializedOutput: payload.output,
    });
  } catch {
    throw fail(503, "Aptos mainnet could not complete the SIWA signature or current authentication-key check. No AstroCrown session was created; request a fresh challenge and retry.");
  }
  if (!verified) {
    throw fail(401, "The Aptos SIWA signature, requested origin, chain, nonce or current on-chain authentication key did not match this exact account.");
  }

  return completePrimaryWalletAuthentication(db, env, payload, config, {
    chainNamespace: APTOS_MAINNET_CHAIN_NAMESPACE,
    chainReference: APTOS_MAINNET_CHAIN_REFERENCE,
    address: normalized.address,
    addressKey: normalized.addressKey,
    addressFormat: APTOS_ADDRESS_FORMAT,
    walletFamily,
    proofMethod: APTOS_SIWA_PROOF_METHOD,
    chainId: null,
  }, now);
}


async function issueAptosWalletStandardMessageChallenge(db, env, request, payload, config) {
  const keys = Object.keys(payload).sort();
  const expected = "accountTermsAccepted,accountTermsVersion,address,chainReference,privacyAcknowledged,privacyPolicyVersion,walletTermsVersion";
  if (keys.length !== 7 || keys.join(",") !== expected ||
      payload.chainReference !== APTOS_MAINNET_CHAIN_REFERENCE) {
    throw fail(400, "Provide an exact Aptos mainnet account address and the required current account agreement versions.");
  }
  validateAccountAgreement(payload);
  let normalized;
  try {
    normalized = normalizeAptosPrimaryWalletAddress(payload.address);
  } catch {
    throw fail(400, "The selected Aptos account address is not a valid 32-byte hexadecimal address.");
  }

  const proofMethod = APTOS_SIGN_MESSAGE_PROOF_METHOD;
  const walletFamily = primaryWalletAuthAdapter(APTOS_MAINNET_CHAIN_NAMESPACE, proofMethod);
  if (walletFamily !== APTOS_WALLET_FAMILY) throw fail(400, "The Aptos Wallet Standard signMessage fallback is not enabled.");
  await rateLimit(db, env, request, "primary-wallet-auth-options-aptos-message", "wallet-sign-in", 20, 300);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = b64u(bytes(24));
  const expiresAt = new Date(expires * 1000).toISOString();
  const challenge = createAptosWalletStandardMessageChallenge(
    config, normalized.address, challengeId, nonce, expiresAt,
  );

  await db.prepare(
    "DELETE FROM auth_wallet_identity_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, APTOS_MAINNET_CHAIN_NAMESPACE, APTOS_MAINNET_CHAIN_REFERENCE,
    normalized.address, normalized.addressKey, APTOS_ADDRESS_FORMAT, walletFamily,
    proofMethod, challenge.fullMessage, now, expires,
  ).run();

  return json(200, {
    challengeId,
    address: normalized.address,
    chainNamespace: APTOS_MAINNET_CHAIN_NAMESPACE,
    chainReference: APTOS_MAINNET_CHAIN_REFERENCE,
    addressFormat: APTOS_ADDRESS_FORMAT,
    application: challenge.application,
    chainId: challenge.chainId,
    nonce: challenge.nonce,
    message: challenge.message,
    fullMessage: challenge.fullMessage,
    expiresAt,
    signatureOnly: true,
    transactionAuthorized: false,
    spendingAuthorized: false,
    walletFamily,
    proofMethod,
    walletIdentity: {
      chainNamespace: APTOS_MAINNET_CHAIN_NAMESPACE,
      chainReference: APTOS_MAINNET_CHAIN_REFERENCE,
      address: normalized.address,
      addressKey: normalized.addressKey,
      addressFormat: APTOS_ADDRESS_FORMAT,
      walletFamily,
      proofMethod,
    },
  });
}

async function verifyAptosWalletStandardMessageAuthentication(db, env, request, payload, config) {
  const allowed = new Set([
    "challengeId", "output", "createAccount",
    "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged",
    "privacyPolicyVersion", "walletProviderId", "walletLossAcknowledged", "walletLossNoticeVersion", "referralId",
  ]);
  if (Object.keys(payload).some((key) => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.createAccount !== "boolean" ||
      !payload.output || typeof payload.output !== "object" || Array.isArray(payload.output)) {
    throw fail(400, "The Aptos Wallet Standard signMessage response is incomplete or contains unsupported fields.");
  }
  const allowedOutputKeys = new Set([
    "address", "application", "chainId", "fullMessage", "message",
    "nonce", "prefix", "publicKey", "signature",
  ]);
  if (Object.keys(payload.output).some((key) => !allowedOutputKeys.has(key)) ||
      payload.output.prefix !== "APTOS" ||
      typeof payload.output.fullMessage !== "string" ||
      typeof payload.output.message !== "string" ||
      typeof payload.output.nonce !== "string" ||
      typeof payload.output.publicKey !== "string" ||
      typeof payload.output.signature !== "string" ||
      (payload.output.address !== undefined && typeof payload.output.address !== "string") ||
      (payload.output.application !== undefined && typeof payload.output.application !== "string") ||
      (payload.output.chainId !== undefined && payload.output.chainId !== 1) ||
      payload.output.fullMessage.length > 4096 ||
      payload.output.message.length > 1024 ||
      payload.output.nonce.length > 128 ||
      (payload.output.application !== undefined && payload.output.application.length > 255) ||
      payload.output.publicKey.length > 32768 ||
      payload.output.signature.length > 32768 ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(payload.output.publicKey) ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(payload.output.signature)) {
    throw fail(400, "The Aptos Wallet Standard signMessage response contains missing, extra or oversized fields.");
  }

  await rateLimit(db, env, request, "primary-wallet-auth-verify-aptos-message", "wallet-sign-in", 12, 300);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_identity_challenges WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, now).first();
  if (!challenge || challenge.message !== payload.output.fullMessage) {
    throw fail(401, "The Aptos message-signing challenge is missing, expired, already used or differs from the issued full message.");
  }
  const walletFamily = primaryWalletAuthAdapter(challenge.chain_namespace, challenge.proof_method);
  if (walletFamily !== APTOS_WALLET_FAMILY || challenge.wallet_family !== walletFamily ||
      challenge.chain_namespace !== APTOS_MAINNET_CHAIN_NAMESPACE ||
      challenge.chain_reference !== APTOS_MAINNET_CHAIN_REFERENCE ||
      challenge.address_format !== APTOS_ADDRESS_FORMAT ||
      challenge.proof_method !== APTOS_SIGN_MESSAGE_PROOF_METHOD) {
    throw fail(401, "This Aptos wallet identity does not have the qualified mainnet signMessage fallback adapter.");
  }
  let normalized;
  try {
    normalized = normalizeAptosPrimaryWalletAddress(challenge.address);
  } catch {
    throw fail(401, "The Aptos owner address failed canonical normalization.");
  }
  if (challenge.address_key !== normalized.addressKey) {
    throw fail(401, "The Aptos owner identity failed canonical normalization.");
  }

  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_identity_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ? AND message = ?"
  ).bind(marker, payload.challengeId, now, challenge.message).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "This Aptos message-signing challenge has already been used. Start again.");
  }

  let aptosClient;
  try {
    aptosClient = createAptosMainnetVerificationClient();
    await verifyAptosMainnetChain(aptosClient);
  } catch {
    throw fail(503, "Aptos mainnet account verification is temporarily unavailable or did not confirm chain ID 1. Your one-time sign-in request was consumed; start again when verification is available.");
  }

  let verified;
  try {
    verified = await verifyAptosWalletStandardSignMessage({
      client: aptosClient,
      expectedFullMessage: challenge.message,
      expectedOrigin: config.origin,
      output: payload.output,
    });
  } catch {
    throw fail(503, "Aptos mainnet could not complete the Wallet Standard message signature or current authentication-key check. No AstroCrown session was created; request a fresh challenge and retry.");
  }
  if (!verified) {
    throw fail(401, "The Aptos Wallet Standard signature, application, account, chain, nonce or current authentication key did not match this exact owner wallet.");
  }

  return completePrimaryWalletAuthentication(db, env, payload, config, {
    chainNamespace: APTOS_MAINNET_CHAIN_NAMESPACE,
    chainReference: APTOS_MAINNET_CHAIN_REFERENCE,
    address: normalized.address,
    addressKey: normalized.addressKey,
    addressFormat: APTOS_ADDRESS_FORMAT,
    walletFamily,
    proofMethod: APTOS_SIGN_MESSAGE_PROOF_METHOD,
    chainId: null,
  }, now);
}


async function issueBitcoinPrimaryWalletAuthenticationChallenge(db, env, request, payload, config) {
  const keys = Object.keys(payload).sort();
  const expected = "accountTermsAccepted,accountTermsVersion,address,privacyAcknowledged,privacyPolicyVersion,walletTermsVersion";
  if (keys.length !== 6 || keys.join(",") !== expected) {
    throw fail(400, "Provide only the exact Bitcoin mainnet address and required current account agreement versions.");
  }
  validateAccountAgreement(payload);
  let normalized;
  try {
    normalized = normalizeBitcoinMainnetAddress(payload.address);
  } catch {
    throw fail(400, "Choose a supported Bitcoin mainnet native SegWit or single-key Taproot address.");
  }
  const chainNamespace = BITCOIN_MAINNET_CHAIN_NAMESPACE;
  const chainReference = BITCOIN_MAINNET_CHAIN_REFERENCE;
  const proofMethod = BITCOIN_BIP322_PROOF_METHOD;
  const walletFamily = primaryWalletAuthAdapter(chainNamespace, proofMethod);
  await rateLimit(db, env, request, "primary-wallet-auth-options-bitcoin", "wallet-sign-in", 20, 300);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createBitcoinPrimaryWalletSignInMessage(
    config, normalized.address, challengeId, nonce, issuedAt, expiresAt,
  );
  await db.prepare(
    "DELETE FROM auth_wallet_identity_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, chainNamespace, chainReference, normalized.address, normalized.addressKey,
    normalized.addressFormat, walletFamily, proofMethod, message, now, expires,
  ).run();
  return json(200, {
    challengeId,
    message,
    address: normalized.address,
    chainNamespace,
    chainReference,
    addressFormat: normalized.addressFormat,
    expiresAt,
    signatureOnly: true,
    transactionAuthorized: false,
    walletFamily,
    proofMethod,
    walletIdentity: {
      chainNamespace,
      chainReference,
      address: normalized.address,
      addressKey: normalized.addressKey,
      addressFormat: normalized.addressFormat,
      walletFamily,
      proofMethod,
    },
  });
}

async function verifyBitcoinPrimaryWalletAuthentication(db, env, request, payload, config) {
  const allowed = new Set([
    "challengeId", "message", "signature", "createAccount",
    "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged", "privacyPolicyVersion", "walletProviderId", "walletLossAcknowledged", "walletLossNoticeVersion", "referralId",
  ]);
  if (Object.keys(payload).some(key => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.message !== "string" ||
      typeof payload.signature !== "string" ||
      typeof payload.createAccount !== "boolean") {
    throw fail(400, "The Bitcoin primary-wallet sign-in response is incomplete or contains unsupported fields.");
  }
  await rateLimit(db, env, request, "primary-wallet-auth-verify-bitcoin", "wallet-sign-in", 12, 300);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_identity_challenges WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, now).first();
  if (!challenge || payload.message !== challenge.message) {
    throw fail(401, "The Bitcoin wallet sign-in request is missing, expired, already used or does not match the issued message.");
  }
  const walletFamily = primaryWalletAuthAdapter(challenge.chain_namespace, challenge.proof_method);
  if (walletFamily !== BITCOIN_WALLET_FAMILY || challenge.wallet_family !== walletFamily ||
      challenge.chain_namespace !== BITCOIN_MAINNET_CHAIN_NAMESPACE ||
      challenge.chain_reference !== BITCOIN_MAINNET_CHAIN_REFERENCE ||
      challenge.proof_method !== BITCOIN_BIP322_PROOF_METHOD) {
    throw fail(401, "This Bitcoin wallet identity does not have a qualified mainnet proof adapter.");
  }
  let normalized;
  try {
    normalized = normalizeBitcoinMainnetAddress(challenge.address);
  } catch {
    throw fail(401, "The Bitcoin wallet address failed canonical mainnet normalization.");
  }
  if (challenge.address_key !== normalized.addressKey ||
      challenge.address_format !== normalized.addressFormat) {
    throw fail(401, "The Bitcoin wallet address identity failed canonical script-type validation.");
  }
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_identity_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ? AND message = ?"
  ).bind(marker, payload.challengeId, now, payload.message).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "This Bitcoin wallet sign-in request has already been used. Start again.");
  }
  const verified = verifyBitcoinBip322SimpleSignature({
    address: normalized.address,
    message: challenge.message,
    signature: payload.signature,
  });
  if (!verified) {
    throw fail(401, "The Bitcoin BIP-322 Simple signature did not prove control of the exact selected mainnet address.");
  }
  return completePrimaryWalletAuthentication(db, env, payload, config, {
    chainNamespace: BITCOIN_MAINNET_CHAIN_NAMESPACE,
    chainReference: BITCOIN_MAINNET_CHAIN_REFERENCE,
    address: normalized.address,
    addressKey: normalized.addressKey,
    addressFormat: normalized.addressFormat,
    walletFamily,
    proofMethod: challenge.proof_method,
    chainId: null,
  }, now);
}

async function issueTronPrimaryWalletAuthenticationChallenge(db, env, request, payload, config) {
  const keys = Object.keys(payload).sort();
  const expected = "accountTermsAccepted,accountTermsVersion,address,privacyAcknowledged,privacyPolicyVersion,walletTermsVersion";
  if (keys.length !== 6 || keys.join(",") !== expected) {
    throw fail(400, "Provide only the exact TRON mainnet address and required current account agreement versions.");
  }
  validateAccountAgreement(payload);
  let normalized;
  try {
    normalized = await normalizeTronPrimaryWalletAddress(payload.address);
  } catch {
    throw fail(400, "Choose a valid TRON mainnet Base58Check address.");
  }
  const chainNamespace = TRON_MAINNET_CHAIN_NAMESPACE;
  const chainReference = TRON_MAINNET_CHAIN_REFERENCE;
  const proofMethod = TRON_TIP191_PROOF_METHOD;
  const walletFamily = TRON_WALLET_FAMILY;
  if (primaryWalletAuthAdapter(chainNamespace, proofMethod) !== walletFamily) {
    throw fail(400, "The TRON TIP-191 wallet proof adapter is not enabled.");
  }
  await rateLimit(db, env, request, "primary-wallet-auth-options-tron", "wallet-sign-in", 20, 300);
  const now = Math.floor(Date.now() / 1000);
  const expires = now + CHALLENGE_SECONDS;
  const challengeId = b64u(bytes(24));
  const nonce = hex(bytes(16));
  const issuedAt = new Date(now * 1000).toISOString();
  const expiresAt = new Date(expires * 1000).toISOString();
  const message = createTronPrimaryWalletSignInMessage(
    config, normalized.address, challengeId, nonce, issuedAt, expiresAt,
  );
  await db.prepare(
    "DELETE FROM auth_wallet_identity_challenges WHERE expires_at <= ? OR (used_at IS NOT NULL AND created_at < ?)"
  ).bind(now, now - 86400).run();
  await db.prepare(
    "INSERT INTO auth_wallet_identity_challenges(challenge_id,chain_namespace,chain_reference,address,address_key,address_format,wallet_family,proof_method,message,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    challengeId, chainNamespace, chainReference, normalized.address, normalized.addressKey,
    normalized.addressFormat, walletFamily, proofMethod, message, now, expires,
  ).run();
  return json(200, {
    challengeId,
    message,
    address: normalized.address,
    chainNamespace,
    chainReference,
    addressFormat: normalized.addressFormat,
    expiresAt,
    signatureOnly: true,
    transactionAuthorized: false,
    walletFamily,
    proofMethod,
    walletIdentity: {
      chainNamespace,
      chainReference,
      address: normalized.address,
      addressKey: normalized.addressKey,
      addressFormat: normalized.addressFormat,
      walletFamily,
      proofMethod,
    },
  });
}

async function verifyTronPrimaryWalletAuthentication(db, env, request, payload, config) {
  const allowed = new Set([
    "challengeId", "message", "signature", "createAccount",
    "accountTermsAccepted", "accountTermsVersion", "walletTermsVersion", "privacyAcknowledged", "privacyPolicyVersion", "walletProviderId", "walletLossAcknowledged", "walletLossNoticeVersion", "referralId",
  ]);
  if (Object.keys(payload).some(key => !allowed.has(key)) ||
      typeof payload.challengeId !== "string" ||
      !/^[A-Za-z0-9_-]{24,64}$/.test(payload.challengeId) ||
      typeof payload.message !== "string" ||
      typeof payload.signature !== "string" ||
      typeof payload.createAccount !== "boolean") {
    throw fail(400, "The TRON primary-wallet sign-in response is incomplete or contains unsupported fields.");
  }
  await rateLimit(db, env, request, "primary-wallet-auth-verify-tron", "wallet-sign-in", 12, 300);
  const now = Math.floor(Date.now() / 1000);
  const challenge = await db.prepare(
    "SELECT * FROM auth_wallet_identity_challenges WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(payload.challengeId, now).first();
  if (!challenge || payload.message !== challenge.message) {
    throw fail(401, "The TRON wallet sign-in request is missing, expired, already used or does not match the issued message.");
  }
  const walletFamily = primaryWalletAuthAdapter(challenge.chain_namespace, challenge.proof_method);
  if (walletFamily !== TRON_WALLET_FAMILY || challenge.wallet_family !== walletFamily ||
      challenge.chain_namespace !== TRON_MAINNET_CHAIN_NAMESPACE ||
      challenge.chain_reference !== TRON_MAINNET_CHAIN_REFERENCE ||
      challenge.address_format !== TRON_ADDRESS_FORMAT ||
      challenge.proof_method !== TRON_TIP191_PROOF_METHOD) {
    throw fail(401, "This TRON wallet identity does not have a qualified mainnet TIP-191 proof adapter.");
  }
  let normalized;
  try {
    normalized = await normalizeTronPrimaryWalletAddress(challenge.address);
  } catch {
    throw fail(401, "The TRON wallet address failed canonical mainnet Base58Check validation.");
  }
  if (challenge.address_key !== normalized.addressKey ||
      challenge.address_format !== normalized.addressFormat) {
    throw fail(401, "The TRON wallet address identity failed canonical normalization.");
  }
  const marker = b64u(bytes(18));
  const consumed = await db.prepare(
    "UPDATE auth_wallet_identity_challenges SET used_at = ? " +
    "WHERE challenge_id = ? AND used_at IS NULL AND expires_at > ? AND message = ?"
  ).bind(marker, payload.challengeId, now, payload.message).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) {
    throw fail(409, "This TRON wallet sign-in request has already been used. Start again.");
  }
  const verified = await verifyTronPrimaryWalletSignature({
    address: normalized.address,
    message: challenge.message,
    signature: payload.signature,
  });
  if (!verified) {
    throw fail(401, "The TRON TIP-191 message signature did not prove control of the exact selected mainnet address.");
  }
  return completePrimaryWalletAuthentication(db, env, payload, config, {
    chainNamespace: TRON_MAINNET_CHAIN_NAMESPACE,
    chainReference: TRON_MAINNET_CHAIN_REFERENCE,
    address: normalized.address,
    addressKey: normalized.addressKey,
    addressFormat: normalized.addressFormat,
    walletFamily,
    proofMethod: challenge.proof_method,
    chainId: null,
  }, now);
}

async function browserRecognitionStatus(db, request) {
  const token = cookie(request, BROWSER_RECOGNITION_COOKIE);
  if (!token || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    return json(200, { recognized: false, recognizedForAccount: false });
  }
  const tokenHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const account = await activeAccount(db, request);
  const anyRecord = await db.prepare(
    "SELECT 1 AS recognized FROM auth_recognized_browsers WHERE token_hash = ? AND expires_at > ? AND revoked_at IS NULL LIMIT 1"
  ).bind(tokenHash, now).first();
  const accountRecord = account ? await db.prepare(
    "SELECT 1 AS recognized FROM auth_recognized_browsers WHERE token_hash = ? AND account_id = ? AND expires_at > ? AND revoked_at IS NULL LIMIT 1"
  ).bind(tokenHash, account.account_id, now).first() : null;
  const accountRows = await db.prepare(
    "SELECT DISTINCT account_id FROM auth_recognized_browsers WHERE token_hash = ? AND expires_at > ? AND revoked_at IS NULL LIMIT 2"
  ).bind(tokenHash, now).all();
  const providerRows = await db.prepare(
    "SELECT DISTINCT wallet_provider_hint FROM auth_recognized_browsers WHERE token_hash = ? AND expires_at > ? AND revoked_at IS NULL AND wallet_provider_hint <> '' ORDER BY wallet_provider_hint LIMIT 2"
  ).bind(tokenHash, now).all();
  const providerHints = providerRows.results || [];
  const walletProviderHint = (accountRows.results || []).length === 1 && providerHints.length === 1
    ? String(providerHints[0].wallet_provider_hint || "") : "";
  if (accountRecord) {
    await db.prepare(
      "UPDATE auth_recognized_browsers SET last_used_at = ? WHERE account_id = ? AND token_hash = ? AND revoked_at IS NULL"
    ).bind(now, account.account_id, tokenHash).run();
  }
  return json(200, {
    recognized: Boolean(anyRecord),
    recognizedForAccount: Boolean(accountRecord),
    walletProviderHint: walletProviderHint,
  });
}
async function enableBrowserRecognition(db, env, request, payload, config) {
  const allowedKeys = ["remember", "walletProviderHint"];
  if (Object.keys(payload).some((key) => !allowedKeys.includes(key)) ||
      !Object.prototype.hasOwnProperty.call(payload, "remember") ||
      payload.remember !== true) {
    throw fail(400, "Confirm that you want AstroCrown to remember this browser.");
  }
  const walletProviderHint = payload.walletProviderHint === undefined ? "" : payload.walletProviderHint;
  if (typeof walletProviderHint !== "string" || walletProviderHint.length > 64 ||
      (walletProviderHint && !/^[A-Za-z0-9 ._-]+$/.test(walletProviderHint))) {
    throw fail(400, "The remembered wallet preference is not valid.");
  }
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in with your permanent owner wallet before remembering this browser.");
  await rateLimit(db, env, request, "browser-recognition-enable", account.account_id, 5, 3600);
  const supplied = cookie(request, BROWSER_RECOGNITION_COOKIE);
  const token = supplied && /^[A-Za-z0-9_-]{40,64}$/.test(supplied) ? supplied : b64u(bytes(32));
  const tokenHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const deviceId = b64u(bytes(16));
  await db.prepare(
    "INSERT INTO auth_recognized_browsers(device_id,account_id,token_hash,wallet_provider_hint,created_at,last_used_at,expires_at,revoked_at) VALUES(?,?,?,?,?,?,?,NULL) " +
    "ON CONFLICT(account_id,token_hash) DO UPDATE SET wallet_provider_hint = CASE WHEN excluded.wallet_provider_hint <> '' THEN excluded.wallet_provider_hint ELSE auth_recognized_browsers.wallet_provider_hint END, last_used_at = excluded.last_used_at, expires_at = excluded.expires_at, revoked_at = NULL"
  ).bind(deviceId, account.account_id, tokenHash, walletProviderHint, now, now, now + BROWSER_RECOGNITION_SECONDS).run();
  return json(200, {
    recognized: true,
    recognizedForAccount: true,
    expiresAt: new Date((now + BROWSER_RECOGNITION_SECONDS) * 1000).toISOString(),
    message: "This browser is remembered for this AstroCrown account. A fresh signature from the permanent owner wallet is still required for every login.",
  }, { "Set-Cookie": browserRecognitionCookie(token, new URL(config.origin)) });
}
async function revokeBrowserRecognition(db, env, request, payload) {
  if (Object.keys(payload).length !== 0) throw fail(400, "Browser-recognition revocation accepts no request fields.");
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in with your permanent owner wallet before changing browser-recognition settings.");
  const token = cookie(request, BROWSER_RECOGNITION_COOKIE);
  if (!token || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    return json(200, { revoked: false, recognizedForAccount: false, message: "This browser was not remembered for the account." });
  }
  await rateLimit(db, env, request, "browser-recognition-revoke", account.account_id, 5, 3600);
  const tokenHash = await hashText(token);
  const now = Math.floor(Date.now() / 1000);
  const result = await db.prepare(
    "UPDATE auth_recognized_browsers SET revoked_at = ? WHERE account_id = ? AND token_hash = ? AND revoked_at IS NULL"
  ).bind(now, account.account_id, tokenHash).run();
  return json(200, {
    revoked: Number(result?.meta?.changes || 0) === 1,
    recognizedForAccount: false,
    message: "Browser recognition was revoked for this account. Your permanent owner wallet was not changed.",
  });
}

async function diagnostics() {
  return {
    runtime: "cloudflare-workers",
    primaryWalletAuthentication: "EIP-191 personal_sign (EVM); Ed25519 or OCMS v1 message proof (Solana mainnet); BIP-322 Simple (Bitcoin mainnet P2WPKH/P2TR); TIP-191 off-chain message proof (TRON mainnet, TronLink); Sui Wallet Standard personal-message signature verified against Sui mainnet account authorization; Aptos Wallet Standard SIWA v3 or strict AIP-62 signMessage fallback with on-chain authentication-key verification",
    walletAuthFamilies: ["evm-eoa", "solana-wallet-standard", "bitcoin-browser-wallet", "tronlink-browser-wallet", "sui-wallet-standard", "aptos-wallet-standard"],
    accountRecovery: "none; losing the permanent owner wallet permanently ends account access; only the same owner wallet can sign in",
    signInAuthorizesTransaction: false,
    paymentAcceptanceEnabled: false,
  };
}
async function recordWalletOnlyAgreement(db, env, request, payload) {
  const allowed = new Set([
    "walletTermsAccepted", "walletTermsVersion", "privacyAcknowledged",
    "privacyPolicyVersion", "address", "chainNamespace", "chainReference", "walletProviderId",
  ]);
  if (Object.keys(payload).some((key) => !allowed.has(key)) ||
      payload.walletTermsAccepted !== true ||
      payload.walletTermsVersion !== WALLET_TERMS_VERSION ||
      payload.privacyAcknowledged !== true ||
      payload.privacyPolicyVersion !== PRIVACY_POLICY_VERSION ||
      typeof payload.address !== "string" ||
      typeof payload.chainNamespace !== "string" ||
      typeof payload.chainReference !== "string" ||
      typeof payload.walletProviderId !== "string" ||
      !/^[A-Za-z0-9._:-]{1,80}$/.test(payload.walletProviderId)) {
    throw fail(400, "Accept the current Terms & Conditions and acknowledge the Privacy Policy before connecting a wallet.");
  }

  let identityData;
  try {
    if (payload.chainNamespace === "eip155") {
      const address = normalizeEvmAddress(payload.address);
      const chainId = validateEvmChainId(Number(payload.chainReference));
      if (String(chainId) !== payload.chainReference) throw new Error("The EVM chain reference is not canonical.");
      identityData = {
        chainNamespace: "eip155",
        chainReference: String(chainId),
        address,
        addressKey: address.toLowerCase(),
      };
    } else if (payload.chainNamespace === "solana") {
      if (payload.chainReference !== SOLANA_MAINNET_CHAIN_REFERENCE) throw new Error("Only Solana mainnet wallet connections are currently supported.");
      const normalized = normalizeSolanaAddress(payload.address);
      identityData = {
        chainNamespace: SOLANA_MAINNET_CHAIN_NAMESPACE,
        chainReference: SOLANA_MAINNET_CHAIN_REFERENCE,
        address: normalized.address,
        addressKey: normalized.addressKey,
      };
    } else if (payload.chainNamespace === "bip122") {
      const normalized = normalizeBitcoinMainnetAddress(payload.address);
      if (payload.chainReference !== BITCOIN_MAINNET_CHAIN_REFERENCE) throw new Error("Only Bitcoin mainnet wallet connections are currently supported.");
      identityData = normalized;
    } else if (payload.chainNamespace === "tron") {
      const normalized = await normalizeTronPrimaryWalletAddress(payload.address);
      if (payload.chainReference !== TRON_MAINNET_CHAIN_REFERENCE) throw new Error("Only TRON mainnet wallet connections are currently supported.");
      identityData = normalized;
    } else if (payload.chainNamespace === SUI_MAINNET_CHAIN_NAMESPACE) {
      const normalized = normalizeSuiPrimaryWalletAddress(payload.address);
      if (payload.chainReference !== SUI_MAINNET_CHAIN_REFERENCE) throw new Error("Only Sui mainnet wallet connections are currently supported.");
      identityData = normalized;
    } else if (payload.chainNamespace === APTOS_MAINNET_CHAIN_NAMESPACE) {
      const normalized = normalizeAptosPrimaryWalletAddress(payload.address);
      if (payload.chainReference !== APTOS_MAINNET_CHAIN_REFERENCE) throw new Error("Only Aptos mainnet wallet connections are currently supported.");
      identityData = normalized;
    } else {
      throw new Error("This wallet network is not supported by the wallet connection agreement service.");
    }
  } catch (error) {
    if (error && Number.isInteger(error.status)) throw error;
    throw fail(400, error && error.message ? error.message : "The wallet address or network could not be validated.");
  }

  // Bound wallet-only consent writes by originating IP before deriving a
  // wallet-specific bucket. Varying public addresses must not bypass this cap
  // and create an unbounded number of permanent consent-ledger rows.
  await rateLimit(db, env, request, "wallet-only-agreement-ip", "shared", 60, 300);
  const identityDigest = await walletIdentityAgreementDigest(env, identityData);
  await rateLimit(db, env, request, "wallet-only-agreement", identityDigest, 20, 300);
  const acceptedAt = new Date().toISOString();
  await db.prepare(
    "INSERT INTO auth_agreement_acceptances(acceptance_id,account_id,consent_scope,wallet_identity_hash,chain_namespace,chain_reference,provider_id,account_terms_version,wallet_terms_version,privacy_policy_version,accepted_at) " +
    "VALUES(?,NULL,'wallet',?,?,?,?,NULL,?,?,?)"
  ).bind(
    b64u(bytes(16)), identityDigest, identityData.chainNamespace, identityData.chainReference,
    payload.walletProviderId, WALLET_TERMS_VERSION, PRIVACY_POLICY_VERSION, acceptedAt,
  ).run();

  return json(200, {
    accepted: true,
    acceptedAt,
    consentScope: "wallet",
    walletTermsVersion: WALLET_TERMS_VERSION,
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
    transactionAuthorized: false,
    accountCreated: false,
    accountLinked: false,
  });
}

async function status(db, request) {
  const account = await activeAccount(db, request);
  if (account) return json(200, await summary(db, account));
  return json(200, {
    authenticated: false,
    avatarId: "person",
    role: "user",
    adminRoleAssigned: false,
    adminWalletCount: 0,
    adminWalletAuthenticated: false,
    adminSessionAuthorized: false,
    admin: false,
    adminWalletAddress: null,
    adminSessionExpiresAt: null,
    walletSignInAvailable: true,
    walletAuthFamily: "qualified-multi-family",
    walletAuthFamilies: ["evm-eoa", "solana-wallet-standard", "bitcoin-browser-wallet", "tronlink-browser-wallet", "sui-wallet-standard", "aptos-wallet-standard"],
    emailVerificationDeliveryAvailable: false,
    passwordResetAvailable: false,
    activeSessionCount: 0,
    scope: "staging-test-account-only",
  });
}
async function logout(db, request, config) {
  const token = cookie(request, SESSION_COOKIE);
  if (token) await db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(await hashText(token)).run();
  return json(200, { authenticated: false, message: "You are signed out." }, { "Set-Cookie": clearCookie(new URL(config.origin)) });
}
async function avatar(db, request, payload) {
  const account = await activeAccount(db, request);
  if (!account) throw fail(401, "Sign in before changing your avatar.");
  if (Object.keys(payload).length !== 1 || !AVATARS.includes(payload.avatarId)) throw fail(400, "Choose one of the available AstroCrown avatars.");
  await db.prepare("UPDATE auth_accounts SET avatar_id = ? WHERE account_id = ?").bind(payload.avatarId, account.account_id).run();
  const updated = await activeAccount(db, new Request(request.url, { headers: { Cookie: SESSION_COOKIE + "=" + cookie(request, SESSION_COOKIE) } }));
  return json(200, await summary(db, updated));
}
async function communications(db, request) {
  if (!(await activeAccount(db, request))) throw fail(401, "Sign in to view account communications.");
  return json(200, { items: [], unreadCounts: { alerts: 0, messages: 0 }, nextCursor: null, available: false, message: "Staging communications are disabled in this qualification build." });
}
async function api(request, env, config) {
  const url = new URL(request.url);
  const db = env.DB;
  if ((url.pathname === "/api/genesis/status" || url.pathname === "/api/supporters/status") && request.method === "GET") return supporterStatusResponse(env);
  if (url.pathname === "/api/genesis/directory" || url.pathname.startsWith("/api/genesis/")) {
    const account = await activeAccount(db, request);
    const primaryWallet = account ? await db.prepare(
      "SELECT address,chain_namespace,chain_reference,proof_method FROM auth_wallet_identity_registry " +
      "WHERE account_id=? AND wallet_role='primary' AND active=1 LIMIT 1"
    ).bind(account.account_id).first() : null;
    const network = primaryWallet?.chain_namespace === "eip155"
      ? "ethereum"
      : primaryWallet?.chain_namespace || null;
    return handleGenesisWalletApi(request, env, config, account && primaryWallet && network ? {
      accountId: account.account_id,
      primaryWallet: {
        address: primaryWallet.address,
        network,
        proofMethod: primaryWallet.proof_method,
      },
    } : null);
  }
  if (url.pathname.startsWith("/api/supporters/")) return json(410, { error: "Legacy member registration endpoints are retired. Genesis identity is established and recovered through the primary wallet only." });
  if (url.pathname === "/api/diagnostics/runtime" && request.method === "GET") return json(200, await diagnostics());
  if (url.pathname === "/api/account/transaction-automation/grants" && request.method === "GET") {
    const account = await activeAccount(db, request);
    if (!account) throw fail(401, "Sign in with the permanent owner wallet to view transaction-automation permissions.");
    await rateLimit(db, env, request, "transaction-automation-list", account.account_id, 30, 60);
    return json(200, await listTransactionAutomationGrants(db, account));
  }
  if (url.pathname === "/api/account/status" && request.method === "GET") return status(db, request);
  if (url.pathname === "/api/account/browser-recognition" && request.method === "GET") return browserRecognitionStatus(db, request);
  if (url.pathname === "/api/account/primary-wallet/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issuePrimaryWalletAuthenticationChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/solana/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issueSolanaPrimaryWalletAuthenticationChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/bitcoin/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issueBitcoinPrimaryWalletAuthenticationChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/tron/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issueTronPrimaryWalletAuthenticationChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/sui/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issueSuiPrimaryWalletAuthenticationChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/aptos/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issueAptosPrimaryWalletAuthenticationChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/aptos/sign-message/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issueAptosWalletStandardMessageChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/transaction-automation/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    const account = await activeAccount(db, request);
    if (!account) throw fail(401, "Sign in with the permanent owner wallet before creating or revoking automation permissions.");
    const token = cookie(request, SESSION_COOKIE);
    if (!token) throw fail(401, "The ordinary account session is no longer active.");
    const result = await issueTransactionAutomationChallenge({
      db,
      account,
      tokenHash: await hashText(token),
      payload,
      origin: config.origin,
      rateLimit: (action, subject, maximum, seconds) => rateLimit(db, env, request, action, subject, maximum, seconds),
    });
    return json(200, result);
  }
  if (url.pathname === "/api/account/transaction-automation/verify" && request.method === "POST") {
    const payload = await bodyJson(request);
    const account = await activeAccount(db, request);
    if (!account) throw fail(401, "Sign in with the permanent owner wallet before confirming an automation permission.");
    const token = cookie(request, SESSION_COOKIE);
    if (!token) throw fail(401, "The ordinary account session is no longer active.");
    const result = await verifyTransactionAutomationChallenge({
      db,
      account,
      tokenHash: await hashText(token),
      payload,
      rateLimit: (action, subject, maximum, seconds) => rateLimit(db, env, request, action, subject, maximum, seconds),
    });
    return json(200, result);
  }
  if (url.pathname === "/api/account/wallet-links/options" && request.method === "POST") {
    const payload = await bodyJson(request);
    return issueAdditionalWalletLinkChallenge(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/wallet-links/verify" && request.method === "POST") {
    const payload = await bodyJson(request);
    return verifyAdditionalWalletLink(db, env, request, payload);
  }
  if (url.pathname === "/api/account/communications" && request.method === "GET") return communications(db, request);
  if (url.pathname === "/api/admin/wallet-options" && request.method === "GET") return adminWalletOptions(db, request);
  if (url.pathname === "/api/admin/status" && request.method === "GET") {
    const account = await activeAccount(db, request);
    if (!account) throw fail(401, "Sign in before opening administrator services.");
    const state = await summary(db, account);
    if (state.adminRoleAssigned !== true) throw fail(403, "Administrator authority has not been assigned to this account.");
    if (state.adminSessionAuthorized !== true) throw fail(403, "A fresh signature from an active enrolled administrator wallet is required.");
    return json(200, state);
  }
  if (request.method === "GET" || request.method === "HEAD") throw fail(404, "The account endpoint does not exist.");
  if (request.method !== "POST") throw fail(405, "The account endpoint requires POST.");
  const payload = await bodyJson(request);
  if (url.pathname === "/api/wallet/connection/consent") return recordWalletOnlyAgreement(db, env, request, payload);
  if (url.pathname === "/api/account/browser-recognition/enable") return enableBrowserRecognition(db, env, request, payload, config);
  if (url.pathname === "/api/account/browser-recognition/revoke") return revokeBrowserRecognition(db, env, request, payload);
  if (url.pathname === "/api/staging/acknowledge") {
    await rateLimit(db, env, request, "staging-notice-acknowledgement", "public", 60, 3600);
    return createStagingAcknowledgement(env, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/verify") {
    return verifyPrimaryWalletAuthentication(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/solana/verify") {
    return verifySolanaPrimaryWalletAuthentication(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/bitcoin/verify") {
    return verifyBitcoinPrimaryWalletAuthentication(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/tron/verify") {
    return verifyTronPrimaryWalletAuthentication(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/sui/verify") {
    return verifySuiPrimaryWalletAuthentication(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/aptos/verify") {
    return verifyAptosPrimaryWalletAuthentication(db, env, request, payload, config);
  }
  if (url.pathname === "/api/account/primary-wallet/aptos/sign-message/verify") {
    return verifyAptosWalletStandardMessageAuthentication(db, env, request, payload, config);
  }
  if (url.pathname === "/api/admin/wallet-enrollment-challenge") return issueAdminWalletEnrollmentChallenge(db, env, request, payload, config);
  if (url.pathname === "/api/admin/wallet-enrollment-verify") return verifyAdminWalletEnrollment(db, env, request, payload);
  if (url.pathname === "/api/admin/wallet-challenge") return issueAdminWalletChallenge(db, env, request, payload, config);
  if (url.pathname === "/api/admin/wallet-verify") return verifyAdminWalletChallenge(db, env, request, payload, config);
  if (url.pathname === "/api/admin/wallet-logout") return endAdminWalletSession(db, request, payload);
  if (url.pathname === "/api/admin/wallet-revoke") return revokeAdminWallet(db, request, payload);
  if (url.pathname === "/api/admin/roles/grant") return grantAdminRole(db, request, payload);
  if (url.pathname === "/api/admin/roles/revoke") return revokeAdminRole(db, request, payload);
  if (url.pathname === "/api/account/administrator-notice/acknowledge") return acknowledgeAdminRevocationNotice(db, request, payload);
  if (url.pathname === "/api/account/logout") return logout(db, request, config);
  if (url.pathname === "/api/account/avatar") return avatar(db, request, payload);
  if (url.pathname === "/api/account/communications/page" || url.pathname === "/api/account/communications/state") return communications(db, request);
  if (url.pathname.startsWith("/api/admin/")) throw fail(403, "Administrator services require a server-assigned role and a fresh authorized administrator wallet session.");
  throw fail(404, "The requested account endpoint does not exist.");
}
async function staticAssets(request, env) {
  const url = new URL(request.url);
  const acceptsHtml = (request.headers.get("Accept") || "").toLowerCase().includes("text/html");
  const isDocumentMethod = request.method === "GET" || request.method === "HEAD";
  const isPagePath = url.pathname === "/" || url.pathname.endsWith("/") ||
    url.pathname.endsWith(".html") || !/\.[a-z0-9]{1,8}$/i.test(url.pathname);
  const isPageRequest = isDocumentMethod && acceptsHtml && isPagePath &&
    url.pathname !== "/coming-soon.html" && url.pathname !== "/coming-soon";
  const assetRedirectStatuses = new Set([301, 302, 303, 307, 308]);

  let asset = await env.ASSETS.fetch(request);

  // Cloudflare's HTML handling can return a same-origin redirect before a
  // missing document resolves to 404. Inspect only bounded, same-origin
  // redirects for HTML document requests; never follow asset/API redirects
  // or an external Location. This allows the branded fallback to handle the
  // final missing route instead of leaking an intermediate redirect.
  if (isPageRequest && assetRedirectStatuses.has(asset.status)) {
    const originalAsset = asset;
    let probeAsset = asset;
    let probeRequest = request;
    const visited = new Set([url.pathname + url.search]);
    let redirectCycle = false;

    for (let hop = 0; hop < 4 && assetRedirectStatuses.has(probeAsset.status); hop += 1) {
      const location = probeAsset.headers.get("Location");
      if (!location) break;

      let target;
      try {
        target = new URL(location, probeRequest.url);
      } catch {
        break;
      }
      if (target.origin !== url.origin || target.username || target.password) break;

      const targetKey = target.pathname + target.search;
      if (visited.has(targetKey)) {
        redirectCycle = true;
        break;
      }
      visited.add(targetKey);

      probeRequest = new Request(target, probeRequest);
      probeAsset = await env.ASSETS.fetch(probeRequest);
    }

    if (redirectCycle || probeAsset.status === 404) {
      asset = new Response(null, { status: 404, statusText: "Not Found" });
    } else {
      // Preserve canonical redirects when their destination is a real asset.
      // The browser can follow that redirect normally.
      asset = originalAsset;
    }
  }

  let missingDocumentFallback = false;
  if (asset.status === 404 && isPageRequest) {
    // With auto-trailing-slash, a .html request can itself redirect to the canonical extensionless path.
    // Fetch the extensionless asset route so the fallback receives the page response directly.
    const fallbackUrl = new URL("/coming-soon", url.origin);
    const fallbackRequest = new Request(fallbackUrl, request);
    const fallback = await env.ASSETS.fetch(fallbackRequest);
    if (fallback.ok) {
      asset = fallback;
      missingDocumentFallback = true;
    }
  }

  const headers = secureHeaders(asset.headers);
  let responseBody = asset.body;
  if (missingDocumentFallback) {
    headers.set("Cache-Control", "no-store, max-age=0");
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headers.set("X-AstroCrown-Page-Status", "coming-soon");
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.delete("Content-Length");
    headers.delete("Content-Encoding");
    headers.delete("ETag");
    if (request.method !== "HEAD") {
      const html = await asset.text();
      if (!/<head(\s[^>]*)?>/i.test(html)) {
        throw new Error("The Coming Soon fallback page has no document head.");
      }
      responseBody = html.replace(/<head(\s[^>]*)?>/i, function (match) {
        return match + "\n  " + '<base href="/">';
      });
    }
  } else if (url.pathname === "/" || url.pathname.endsWith(".html") || url.pathname === "/index.html") {
    headers.set("Cache-Control", "no-store, max-age=0");
  }

  return new Response(request.method === "HEAD" ? null : responseBody, {
    status: missingDocumentFallback ? 404 : asset.status,
    statusText: missingDocumentFallback ? "Not Found" : asset.statusText,
    headers
  });
}
export {
  b64u as base64url,
  unb64u as fromBase64url,
  equalConstantTime,
  accountId as validateAccountIdentifier,
  validateAdminReason,
  validateAdminPermissions,
  gate,
  createStagingAcknowledgement,
  hasStagingAcknowledgement,
  normalizeEvmAddress,
  validateEvmChainId,
  createAdminSiweMessage,
  createPrimaryWalletSignInMessage,
  createAdditionalWalletLinkMessage,
  verifyEvmPersonalSignature,
  primaryWalletAuthAdapter,
  verifyEvmPersonalSignature as verifyAdminSiweSignature,
  diagnostics,
  staticAssets,
};
export default {
  async fetch(request, env) {
    try {
      const restricted = gate(request, env);
      if (restricted) return restricted;
      const config = configuration(env, request);
      if (request.method === "OPTIONS") return json(405, { error: "Cross-origin requests are not enabled." });
      if (new URL(request.url).origin !== config.origin) return json(403, { error: "The request host could not be verified." });
      if (new URL(request.url).pathname.startsWith("/api/")) {
        const pathname = new URL(request.url).pathname;
        checkOrigin(request, config);
        if (
          env.ENVIRONMENT === "staging" &&
          pathname !== "/api/staging/acknowledge" &&
          pathname !== "/api/supporters/status" &&
          pathname !== "/api/genesis/status" &&
          pathname !== "/api/genesis/directory" &&
          !(await hasStagingAcknowledgement(request, env))
        ) {
          return json(428, { error: "Acknowledge the current AstroCrown public-staging safety notice before using account services." });
        }
        return await api(request, env, config);
      }
      return await staticAssets(request, env);
    } catch (error) {
      const code = Number(error?.status) || 500;
      return json(code, { error: code < 500 ? error.message : "The staging account service encountered an unexpected error." });
    }
  },
};
