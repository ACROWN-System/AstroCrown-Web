import { createSolanaRpcFromTransport } from "@solana/kit";
import {
  parseJsonWithBigInts,
  stringifyJsonWithBigInts
} from "@solana/rpc-spec-types";
import {
  SOLANA_MAINNET_RPC_PATH,
  verifySolanaMainnetEndpoint
} from "./solana-mainnet-rpc.mjs";
import { isValidSolanaPublicKey } from "./solana-token-config.mjs";

const DEFAULT_TIMEOUT_MS = 12_000;
const MAX_TIMEOUT_MS = 30_000;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const WORKSPACE_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const BASE58_PATTERN = /^[1-9A-HJ-NP-Za-km-z]+$/;
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const CONFIRMATION_RANK = Object.freeze({
  processed: 0,
  confirmed: 1,
  finalized: 2
});
const ALLOWED_METHODS = new Set([
  "getLatestBlockhash",
  "getMinimumBalanceForRentExemption",
  "getFeeForMessage",
  "getBlockHeight",
  "getBalance",
  "getAccountInfo",
  "getSignatureStatuses",
  "getTokenAccountsByOwner"
]);

function requireCommitment(value = "confirmed") {
  if (value !== "confirmed" && value !== "finalized") {
    throw new TypeError("Mainnet read commitment must be confirmed or finalized.");
  }
  return value;
}

function requireAbortSignal(signal) {
  if (signal !== undefined && (
    !signal ||
    typeof signal.aborted !== "boolean" ||
    typeof signal.addEventListener !== "function" ||
    typeof signal.removeEventListener !== "function"
  )) {
    throw new TypeError("The abort signal is invalid.");
  }
  return signal;
}

function decodedBase58ByteLength(value) {
  if (typeof value !== "string" ||
      value.length < 64 ||
      value.length > 88 ||
      !BASE58_PATTERN.test(value)) return null;
  let decoded = 0n;
  for (const character of value) {
    const digit = BASE58_ALPHABET.indexOf(character);
    if (digit < 0) return null;
    decoded = decoded * 58n + BigInt(digit);
  }
  let decodedBytes = 0;
  while (decoded > 0n) {
    decoded >>= 8n;
    decodedBytes += 1;
  }
  let leadingZeroBytes = 0;
  while (leadingZeroBytes < value.length && value[leadingZeroBytes] === "1") {
    leadingZeroBytes += 1;
  }
  return leadingZeroBytes + decodedBytes;
}

function requirePublicAddress(address) {
  if (!isValidSolanaPublicKey(address)) {
    throw new TypeError("A valid 32-byte public Solana address is required.");
  }
  return address;
}

function requireSignature(signature) {
  if (decodedBase58ByteLength(signature) !== 64) {
    throw new TypeError("A valid 64-byte base58 Solana transaction signature is required.");
  }
  return signature;
}

function sameRpcId(responseId, requestId) {
  if (responseId === requestId) return true;
  return typeof requestId === "number" &&
    Number.isSafeInteger(requestId) &&
    typeof responseId === "bigint" &&
    responseId === BigInt(requestId);
}

async function readBoundedResponseBody(response, signal) {
  if (!response.body || typeof response.body.getReader !== "function") {
    throw new Error("The Mainnet RPC gateway response is not stream-readable.");
  }
  const declaredLength = Number(response.headers?.get("content-length") || 0);
  if (declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error("The Mainnet RPC response exceeded its permitted size.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const cancelOnAbort = () => { void reader.cancel().catch(() => {}); };
  let totalBytes = 0;
  let body = "";
  signal.addEventListener("abort", cancelOnAbort, { once: true });
  try {
    while (true) {
      const part = await reader.read();
      if (signal.aborted) throw new Error("The Mainnet RPC read was cancelled.");
      if (part.done) break;
      if (!(part.value instanceof Uint8Array)) {
        throw new Error("The Mainnet RPC gateway returned invalid response bytes.");
      }
      totalBytes += part.value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        void reader.cancel().catch(() => {});
        throw new Error("The Mainnet RPC response exceeded its permitted size.");
      }
      body += decoder.decode(part.value, { stream: true });
    }
    body += decoder.decode();
    return body;
  } finally {
    signal.removeEventListener("abort", cancelOnAbort);
    try { reader.releaseLock(); } catch { /* The stream may already be cancelled. */ }
  }
}

function validateSignatureStatusesResponse(response, commitment, expectedCount) {
  if (!response ||
      !Array.isArray(response.value) ||
      response.value.length !== expectedCount) {
    throw new Error("The Mainnet RPC provider returned an invalid signature-status list.");
  }
  const requiredRank = CONFIRMATION_RANK[commitment];
  for (const status of response.value) {
    if (status === null) continue;
    const returnedRank = CONFIRMATION_RANK[status?.confirmationStatus];
    if (returnedRank === undefined || returnedRank < requiredRank) {
      throw new Error(
        "The Mainnet RPC provider did not return a " + commitment +
        " confirmation status. The requested confirmation level has not been verified."
      );
    }
  }
  return response;
}

function validateResponseEnvelope(envelope, requestId) {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    throw new Error("The Mainnet RPC gateway returned an invalid response.");
  }
  if (Object.keys(envelope).some((key) =>
    !["jsonrpc", "id", "result", "error"].includes(key)
  )) {
    throw new Error("The Mainnet RPC gateway returned an unexpected response field.");
  }
  if (envelope.jsonrpc !== "2.0" || !sameRpcId(envelope.id, requestId)) {
    throw new Error("The Mainnet RPC gateway response did not match the request.");
  }

  const hasResult = Object.hasOwn(envelope, "result");
  const hasError = Object.hasOwn(envelope, "error");
  if (hasResult === hasError) {
    throw new Error("The Mainnet RPC gateway returned an invalid result envelope.");
  }
  if (hasError) {
    const error = envelope.error;
    if (!error || typeof error !== "object" ||
        typeof error.message !== "string" ||
        (typeof error.code !== "number" && typeof error.code !== "bigint")) {
      throw new Error("The Mainnet RPC gateway returned an invalid error response.");
    }
    if (typeof error.code === "bigint") {
      if (error.code < BigInt(Number.MIN_SAFE_INTEGER) ||
          error.code > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error("The Mainnet RPC gateway returned an invalid RPC error code.");
      }
      error.code = Number(error.code);
    }
  }
  return envelope;
}

function normalizeWirePayload(payload) {
  if (payload.method !== "getTokenAccountsByOwner") return payload;
  const params = payload.params;
  if (!Array.isArray(params) || params.length !== 3) {
    throw new Error("The Mainnet owner-token-account request has an invalid parameter shape.");
  }
  const options = params[2];
  if (!options || typeof options !== "object" || Array.isArray(options) ||
      options.encoding !== "jsonParsed" ||
      Object.keys(options).some((key) => !["encoding", "commitment"].includes(key)) ||
      (options.commitment !== undefined && options.commitment !== "finalized")) {
    throw new Error("The Mainnet owner-token-account request must use jsonParsed and finalized commitment.");
  }
  // Solana Kit deliberately removes an explicit "finalized" field because the
  // RPC protocol server default is finalized. Reinsert it at the authenticated
  // gateway boundary so the Worker validates and forwards an explicit guarantee
  // rather than relying on any private provider's implicit default.
  return {
    ...payload,
    params: [
      params[0],
      params[1],
      { encoding: "jsonParsed", commitment: "finalized" }
    ]
  };
}

function createGatewayTransport({
  workspaceId,
  fetchImpl,
  origin,
  timeoutMs
}) {
  const endpoint = new URL(
    `/w/${workspaceId}${SOLANA_MAINNET_RPC_PATH}`,
    origin
  );
  if (endpoint.origin !== origin || endpoint.protocol !== "https:") {
    throw new TypeError("The Mainnet RPC gateway must use the current HTTPS origin.");
  }
  const endpointUrl = endpoint.toString();

  return async ({ payload, signal }) => {
    if (!payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        payload.jsonrpc !== "2.0" ||
        !(typeof payload.id === "string" ||
          (typeof payload.id === "number" && Number.isSafeInteger(payload.id))) ||
        !ALLOWED_METHODS.has(payload.method) ||
        (payload.params !== undefined && !Array.isArray(payload.params))) {
      throw new Error("This Mainnet RPC operation is not enabled in the read-only client.");
    }

    const wirePayload = normalizeWirePayload(payload);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const upstreamSignal = requireAbortSignal(signal);
    const abortFromCaller = () => controller.abort();
    if (upstreamSignal?.aborted) controller.abort();
    else upstreamSignal?.addEventListener("abort", abortFromCaller, { once: true });

    try {
      const response = await fetchImpl(endpointUrl, {
        method: "POST",
        credentials: "same-origin",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: stringifyJsonWithBigInts(wirePayload),
        signal: controller.signal
      });

      if (!response ||
          response.redirected ||
          (response.url && new URL(response.url).origin !== origin)) {
        throw new Error("The Mainnet RPC gateway response violated the same-origin policy.");
      }
      if (!response.ok) {
        throw new Error(`The Mainnet RPC gateway returned HTTP ${response.status}.`);
      }
      if (!/^application\/json(?:\s*;|\s*$)/i.test(
        response.headers?.get("content-type") ?? ""
      )) {
        throw new Error("The Mainnet RPC gateway returned an unexpected content type.");
      }

      let envelope;
      try {
        const rawBody = await readBoundedResponseBody(response, controller.signal);
        envelope = parseJsonWithBigInts(rawBody);
      } catch (error) {
        if (controller.signal.aborted) {
          throw new Error("The Mainnet RPC gateway request timed out or was cancelled.");
        }
        if (error instanceof Error &&
            error.message.includes("exceeded its permitted size")) throw error;
        throw new Error("The Mainnet RPC gateway returned invalid JSON.");
      }
      return validateResponseEnvelope(envelope, payload.id);
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error("The Mainnet RPC gateway request timed out or was cancelled.");
      }
      if (error instanceof Error && (
        error.message.startsWith("The Mainnet RPC gateway") ||
        error.message.startsWith("This Mainnet RPC operation")
      )) throw error;
      throw new Error("The Mainnet RPC gateway could not be reached.");
    } finally {
      clearTimeout(timeout);
      upstreamSignal?.removeEventListener("abort", abortFromCaller);
    }
  };
}

/**
 * Internal Mainnet read foundation for Token Studio.
 *
 * The SDK RPC object is deliberately not returned. Callers receive only the
 * read operations listed below. Every read is preceded by a fresh Mainnet
 * identity check through the authenticated Account Worker gateway.
 */
export function createSolanaMainnetReadClient({
  workspaceId,
  fetchImpl = globalThis.fetch,
  origin = globalThis.location?.origin,
  timeoutMs = DEFAULT_TIMEOUT_MS
} = {}) {
  if (typeof workspaceId !== "string" ||
      !WORKSPACE_ID_PATTERN.test(workspaceId)) {
    throw new TypeError("A valid Token Studio workspace ID is required.");
  }
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A Fetch-compatible implementation is required.");
  }
  if (typeof origin !== "string") {
    throw new TypeError("The current application origin is required.");
  }
  const parsedOrigin = new URL(origin);
  if (parsedOrigin.protocol !== "https:" || parsedOrigin.origin !== origin) {
    throw new TypeError("The Mainnet read client requires an HTTPS origin.");
  }
  if (!Number.isSafeInteger(timeoutMs) ||
      timeoutMs < 1_000 ||
      timeoutMs > MAX_TIMEOUT_MS) {
    throw new RangeError("The Mainnet RPC timeout is outside its permitted range.");
  }

  const rpc = createSolanaRpcFromTransport(createGatewayTransport({
    workspaceId,
    fetchImpl,
    origin: parsedOrigin.origin,
    timeoutMs
  }));

  async function verifyIdentity(signal) {
    requireAbortSignal(signal);
    if (signal?.aborted) throw new Error("The Mainnet RPC read was cancelled.");
    const result = await verifySolanaMainnetEndpoint({
      workspaceId,
      fetchImpl,
      origin: parsedOrigin.origin,
      signal
    });
    if (signal?.aborted) throw new Error("The Mainnet RPC read was cancelled.");
    if (result?.verified !== true ||
        result?.network !== "solana-mainnet-beta" ||
        result?.genesisHash === undefined) {
      throw new Error("Solana Mainnet identity could not be verified.");
    }
    return result;
  }

  async function readAfterIdentity(makeRequest, signal) {
    await verifyIdentity(signal);
    requireAbortSignal(signal);
    if (signal?.aborted) throw new Error("The Mainnet RPC read was cancelled.");
    return makeRequest().send(signal ? { abortSignal: signal } : undefined);
  }

  return Object.freeze({
    verifyIdentity,

    getLatestBlockhash({ commitment = "confirmed", signal } = {}) {
      requireAbortSignal(signal);
      const safeCommitment = requireCommitment(commitment);
      return readAfterIdentity(
        () => rpc.getLatestBlockhash({
          commitment: safeCommitment
        }),
        signal
      );
    },

    getMinimumBalanceForRentExemption(space, {
      commitment = "confirmed",
      signal
    } = {}) {
      requireAbortSignal(signal);
      const size = typeof space === "bigint"
        ? space
        : Number.isSafeInteger(space) ? BigInt(space) : null;
      if (size === null || size < 0n || size > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new RangeError("Account size is outside the currently validated RPC range.");
      }
      const safeCommitment = requireCommitment(commitment);
      return readAfterIdentity(
        () => rpc.getMinimumBalanceForRentExemption(size, {
          commitment: safeCommitment
        }),
        signal
      );
    },

    getFeeForMessage(base64Message, { commitment = "confirmed", signal } = {}) {
      requireAbortSignal(signal);
      if (typeof base64Message !== "string" ||
          base64Message.length === 0 ||
          base64Message.length > 8192 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Message)) {
        throw new TypeError("A bounded base64 transaction message is required.");
      }
      const safeCommitment = requireCommitment(commitment);
      return readAfterIdentity(
        () => rpc.getFeeForMessage(base64Message, {
          commitment: safeCommitment
        }),
        signal
      );
    },

    getBlockHeight({ commitment = "confirmed", signal } = {}) {
      requireAbortSignal(signal);
      const safeCommitment = requireCommitment(commitment);
      return readAfterIdentity(
        () => rpc.getBlockHeight({
          commitment: safeCommitment
        }),
        signal
      );
    },

    getBalance(address, { commitment = "confirmed", signal } = {}) {
      requireAbortSignal(signal);
      const publicAddress = requirePublicAddress(address);
      const safeCommitment = requireCommitment(commitment);
      return readAfterIdentity(
        () => rpc.getBalance(publicAddress, {
          commitment: safeCommitment
        }),
        signal
      );
    },

    getAccountInfo(address, { commitment = "confirmed", signal } = {}) {
      requireAbortSignal(signal);
      const publicAddress = requirePublicAddress(address);
      const safeCommitment = requireCommitment(commitment);
      return readAfterIdentity(
        () => rpc.getAccountInfo(publicAddress, {
          encoding: "base64",
          commitment: safeCommitment
        }),
        signal
      );
    },

    getTokenAccountsByOwner(ownerAddress, mintAddress, { signal } = {}) {
      requireAbortSignal(signal);
      const owner = requirePublicAddress(ownerAddress);
      const mint = requirePublicAddress(mintAddress);
      return readAfterIdentity(
        () => rpc.getTokenAccountsByOwner(owner, { mint }, {
          encoding: "jsonParsed",
          commitment: "finalized"
        }),
        signal
      );
    },

    getSignatureStatuses(signatures, {
      commitment = "confirmed",
      searchTransactionHistory = false,
      signal
    } = {}) {
      requireAbortSignal(signal);
      const safeCommitment = requireCommitment(commitment);
      if (!Array.isArray(signatures) ||
          signatures.length < 1 ||
          signatures.length > 5) {
        throw new TypeError("Provide between one and five Solana transaction signatures.");
      }
      signatures.forEach(requireSignature);
      if (typeof searchTransactionHistory !== "boolean") {
        throw new TypeError("The history-search option must be boolean.");
      }
      return readAfterIdentity(
        () => rpc.getSignatureStatuses(signatures, {
          commitment: safeCommitment,
          searchTransactionHistory
        }),
        signal
      ).then((response) =>
        validateSignatureStatusesResponse(response, safeCommitment, signatures.length)
      );
    }
  });
}
