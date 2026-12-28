/**
 * Read-only Solana Mainnet Beta identity check through AstroCrown's
 * authenticated same-origin Worker gateway.
 *
 * The browser never receives or selects the upstream provider URL. There is
 * deliberately no direct/public-RPC fallback. This module exposes one method:
 * getGenesisHash. It cannot build, sign, simulate or submit a transaction.
 */
export const SOLANA_MAINNET_GENESIS_HASH = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
export const SOLANA_MAINNET_RPC_PATH = "/api/token-studio/solana/mainnet-rpc";
export const SOLANA_MAINNET_RPC_METHOD = "getGenesisHash";

const REQUEST_ID = "astro-token-studio-mainnet-identity-check";
const WORKSPACE_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const MAX_RESPONSE_BYTES = 4096;

async function readBoundedResponseBody(response, signal) {
  if (!response.body || typeof response.body.getReader !== "function") {
    throw new Error("AstroCrown Mainnet gateway response is not stream-readable.");
  }
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error("AstroCrown Mainnet gateway response exceeded its permitted size.");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  const cancelOnAbort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancelOnAbort, { once: true });
  try {
    while (true) {
      const part = await reader.read();
      if (signal.aborted) throw new Error("AstroCrown Mainnet identity check aborted.");
      if (part.done) break;
      if (!(part.value instanceof Uint8Array)) {
        throw new Error("AstroCrown Mainnet gateway response contained invalid bytes.");
      }
      totalBytes += part.value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        void reader.cancel().catch(() => {});
        throw new Error("AstroCrown Mainnet gateway response exceeded its permitted size.");
      }
      chunks.push(part.value);
    }
  } finally {
    signal.removeEventListener("abort", cancelOnAbort);
    try { reader.releaseLock(); } catch { /* A cancelled stream may already be released. */ }
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("AstroCrown Mainnet gateway response was not valid UTF-8.");
  }
}

/**
 * Verify the authenticated Worker provider connection against Solana's fixed
 * Mainnet Beta genesis hash. The caller must obtain workspaceId from the
 * current Account tab session; browser storage values are not authentication.
 */
export async function verifySolanaMainnetEndpoint({
  workspaceId,
  fetchImpl = globalThis.fetch,
  origin = globalThis.location?.origin,
  timeoutMs = 10000,
  signal,
} = {}) {
  if (typeof workspaceId !== "string" || !WORKSPACE_ID_PATTERN.test(workspaceId)) {
    throw new TypeError("An active AstroCrown Account workspace is required for the Mainnet identity check.");
  }
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A Fetch-compatible implementation is required.");
  }
  if (typeof origin !== "string" || !origin) {
    throw new TypeError("The current AstroCrown site origin is required.");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    throw new RangeError("The Mainnet identity-check timeout must be between 100 and 30000 milliseconds.");
  }
  if (signal !== undefined && (
    !signal ||
    typeof signal.aborted !== "boolean" ||
    typeof signal.addEventListener !== "function" ||
    typeof signal.removeEventListener !== "function"
  )) {
    throw new TypeError("The Mainnet identity-check abort signal is invalid.");
  }
  if (signal?.aborted) {
    throw new Error("Mainnet identity check cancelled.");
  }

  let gatewayUrl;
  try {
    const siteOrigin = new URL(origin);
    if (!["https:", "http:"].includes(siteOrigin.protocol)) throw new Error("unsupported scheme");
    gatewayUrl = new URL("/w/" + workspaceId + SOLANA_MAINNET_RPC_PATH, siteOrigin.origin);
    if (gatewayUrl.origin !== siteOrigin.origin) throw new Error("origin mismatch");
  } catch {
    throw new TypeError("The AstroCrown Mainnet gateway URL could not be constructed safely.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  let response;
  let raw;
  try {
    response = await fetchImpl(gatewayUrl.toString(), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "accept": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: REQUEST_ID,
        method: SOLANA_MAINNET_RPC_METHOD,
        params: [],
      }),
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });

    if (!response || response.ok !== true) {
      try { await response?.body?.cancel(); } catch { /* best-effort cancellation */ }
      if (response?.status === 401) {
        throw new Error("Sign in to AstroCrown through Account before checking Mainnet identity.");
      }
      if (response?.status === 429) {
        throw new Error("AstroCrown's Mainnet gateway is busy. Retry after a short pause.");
      }
      if (response?.status === 503) {
        throw new Error("The secure Mainnet RPC provider is not configured or available. No public RPC fallback was attempted.");
      }
      const status = Number.isInteger(response?.status) ? response.status : 0;
      throw new Error("AstroCrown's Mainnet gateway returned an unsuccessful response" + (status ? " (" + status + ")." : "."));
    }
    if (!(response.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
      throw new Error("AstroCrown's Mainnet gateway returned an unexpected content type.");
    }
    raw = await readBoundedResponseBody(response, controller.signal);
  } catch (error) {
    if (signal?.aborted) {
      throw new Error("Mainnet identity check cancelled. No wallet or transaction action was attempted.");
    }
    if (controller.signal.aborted) {
      throw new Error("Mainnet identity check timed out. No wallet or transaction action was attempted.");
    }
    if (error instanceof Error && (
      error.message.startsWith("Sign in to AstroCrown") ||
      error.message.startsWith("AstroCrown's Mainnet gateway") ||
      error.message.startsWith("The secure Mainnet RPC provider") ||
      error.message.startsWith("AstroCrown Mainnet gateway")
    )) throw error;
    if (!response) {
      throw new Error("AstroCrown's Mainnet gateway could not be reached. No public RPC fallback was attempted.");
    }
    throw new Error("AstroCrown's Mainnet gateway response could not be read.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error("AstroCrown's Mainnet gateway returned invalid JSON.");
  }

  if (
    !payload ||
    payload.jsonrpc !== "2.0" ||
    payload.id !== REQUEST_ID ||
    Object.hasOwn(payload, "error") ||
    typeof payload.result !== "string"
  ) {
    throw new Error("AstroCrown's Mainnet gateway returned an invalid identity response.");
  }

  if (payload.result !== SOLANA_MAINNET_GENESIS_HASH) {
    throw new Error("The authenticated RPC gateway did not identify as the expected Solana Mainnet Beta cluster. No wallet or transaction action was attempted.");
  }

  return Object.freeze({
    network: "solana-mainnet-beta",
    endpoint: "AstroCrown authenticated Mainnet RPC gateway",
    method: SOLANA_MAINNET_RPC_METHOD,
    genesisHash: payload.result,
    verified: true,
    readOnly: true,
    checkedAt: new Date().toISOString(),
  });
}
