/**
 * Adds a bounded deadline and AbortSignal to the read-only Account status
 * precheck used before Token Studio's Mainnet identity gateway request.
 *
 * The underlying Account status helper deliberately converts fetch errors to
 * an unauthenticated result. Racing an explicit deadline keeps a stalled
 * status response from leaving the Mainnet verification UI locked forever.
 */
import { readAccountSessionContext } from "./solana-wallet-session.mjs";

const DEFAULT_TIMEOUT_MS = 8000;

function sessionStorageSafely() {
  try { return globalThis.sessionStorage || null; } catch { return null; }
}

export async function readAccountSessionContextWithDeadline({
  fetchImpl = globalThis.fetch,
  origin = globalThis.location?.origin,
  sessionStorage = sessionStorageSafely(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A Fetch-compatible implementation is required for Account session verification.");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    throw new RangeError("The Account session check timeout must be between 100 and 30000 milliseconds.");
  }

  const controller = new AbortController();
  let timeoutId;
  const contextPromise = readAccountSessionContext({
    fetchImpl: (url, options = {}) => fetchImpl(url, { ...options, signal: controller.signal }),
    origin,
    sessionStorage,
  });
  const deadlinePromise = new Promise((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error("AstroCrown Account session verification timed out. Retry the Mainnet identity check."));
      controller.abort();
    }, timeoutMs);
  });

  try {
    return await Promise.race([contextPromise, deadlinePromise]);
  } finally {
    clearTimeout(timeoutId);
  }
}
