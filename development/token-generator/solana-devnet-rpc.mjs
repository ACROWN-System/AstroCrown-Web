/**
 * Read-only Solana DevNet endpoint identity verification.
 *
 * This module intentionally exposes one fixed endpoint and one RPC method.
 * It cannot request an airdrop, construct a transaction, sign, or broadcast.
 */
export const SOLANA_DEVNET_RPC_URL = "https://api.devnet.solana.com";
export const SOLANA_DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const SOLANA_DEVNET_RPC_METHOD = "getGenesisHash";
const REQUEST_ID = "astro-token-studio-devnet-identity-check";
const MAX_RESPONSE_BYTES = 4096;

async function readBoundedResponseBody(response, signal) {
  if (!response.body || typeof response.body.getReader !== "function") {
    throw new Error("Solana DevNet RPC response body is not stream-readable.");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  const cancelOnAbort = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancelOnAbort, { once: true });

  try {
    while (true) {
      const part = await reader.read();
      if (signal.aborted) throw new Error("Solana DevNet identity check aborted.");
      if (part.done) break;
      if (!(part.value instanceof Uint8Array)) {
        throw new Error("Solana DevNet RPC response contained an invalid byte stream.");
      }
      totalBytes += part.value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        void reader.cancel().catch(() => {});
        throw new Error("Solana DevNet RPC response exceeded the permitted size.");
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
    throw new Error("Solana DevNet RPC response was not valid UTF-8.");
  }
}

/**
 * Verify that the fixed public RPC endpoint identifies as Solana DevNet.
 *
 * fetchImpl is injectable only for deterministic tests. Production callers
 * should omit it. A successful result is identity verification, not a promise
 * of RPC availability, transaction inclusion, or DevNet persistence.
 */
export async function verifySolanaDevnetEndpoint({
  fetchImpl = globalThis.fetch,
  timeoutMs = 8000
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A Fetch-compatible implementation is required.");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    throw new RangeError("The DevNet identity-check timeout must be between 100 and 30000 milliseconds.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  let raw;

  try {
    response = await fetchImpl(SOLANA_DEVNET_RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: REQUEST_ID,
        method: SOLANA_DEVNET_RPC_METHOD
      }),
      cache: "no-store",
      credentials: "omit",
      mode: "cors",
      redirect: "error",
      signal: controller.signal
    });
    if (!response || response.ok !== true) {
      const status = Number.isInteger(response?.status) ? response.status : 0;
      throw new Error("Solana DevNet RPC returned an unsuccessful HTTP response" + (status ? " (" + status + ")." : "."));
    }
    raw = await readBoundedResponseBody(response, controller.signal);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("Solana DevNet identity check timed out. No transaction was created or sent.");
    }
    if (error instanceof Error && error.message.startsWith("Solana DevNet RPC")) throw error;
    if (!response) {
      throw new Error("Solana DevNet RPC could not be reached. No transaction was created or sent.");
    }
    throw new Error("Solana DevNet RPC response could not be read.");
  } finally {
    clearTimeout(timeout);
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error("Solana DevNet RPC returned invalid JSON.");
  }

  if (
    !payload ||
    payload.jsonrpc !== "2.0" ||
    payload.id !== REQUEST_ID ||
    Object.hasOwn(payload, "error") ||
    typeof payload.result !== "string"
  ) {
    throw new Error("Solana DevNet RPC returned an invalid identity response.");
  }

  if (payload.result !== SOLANA_DEVNET_GENESIS_HASH) {
    throw new Error("The RPC endpoint did not identify as the expected Solana DevNet cluster. No wallet or transaction action was attempted.");
  }

  return Object.freeze({
    network: "solana-devnet",
    endpoint: SOLANA_DEVNET_RPC_URL,
    method: SOLANA_DEVNET_RPC_METHOD,
    genesisHash: payload.result,
    verified: true,
    readOnly: true,
    checkedAt: new Date().toISOString()
  });
}
