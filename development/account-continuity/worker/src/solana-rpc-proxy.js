/**
 * Authenticated, server-side Solana Mainnet RPC proxy for Token Studio.
 *
 * The provider endpoint (including any API key) is a Worker secret and is
 * never sent to the browser. Only the bounded RPC surface used by the token
 * issuer is forwarded. This is not a general-purpose RPC or URL proxy.
 */

const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_JSON_NESTING = 128;
const REQUEST_TIMEOUT_MS = 12_000;
const ALLOWED_PROVIDER_SUFFIXES = Object.freeze([
  "helius-rpc.com",
  "quiknode.pro",
  "alchemy.com",
]);
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function errorResponse(status, message, id = null, code = -32000) {
  return {
    status,
    payload: {
      jsonrpc: "2.0",
      id,
      error: { code, message },
    },
  };
}

function parseProviderEndpoint(value) {
  if (typeof value !== "string" || value.length < 12 || value.length > 2048) return null;
  let endpoint;
  try {
    endpoint = new URL(value);
  } catch {
    return null;
  }
  const hostname = endpoint.hostname.toLowerCase();
  const allowedHost = ALLOWED_PROVIDER_SUFFIXES.some((suffix) =>
    hostname === suffix || hostname.endsWith("." + suffix)
  );
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.hash ||
    (endpoint.port && endpoint.port !== "443") ||
    !allowedHost ||
    hostname === "api.mainnet.solana.com" ||
    hostname === "api.mainnet-beta.solana.com"
  ) return null;
  return endpoint;
}

async function readBoundedText(response, maximumBytes, signal = null) {
  if (!response.body || typeof response.body.getReader !== "function") {
    throw new Error("The upstream RPC response body is not stream-readable.");
  }
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > maximumBytes) throw new Error("The upstream RPC response exceeded its size limit.");

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  const cancelOnAbort = () => { void reader.cancel().catch(() => {}); };
  if (signal) signal.addEventListener("abort", cancelOnAbort, { once: true });
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (!(part.value instanceof Uint8Array)) throw new Error("The upstream RPC response contained invalid bytes.");
      total += part.value.byteLength;
      if (total > maximumBytes) {
        void reader.cancel().catch(() => {});
        throw new Error("The upstream RPC response exceeded its size limit.");
      }
      chunks.push(part.value);
    }
  } finally {
    if (signal) signal.removeEventListener("abort", cancelOnAbort);
    try { reader.releaseLock(); } catch { /* cancelled stream */ }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("The upstream RPC response was not valid UTF-8.");
  }
}

function decodedBase58ByteLength(value) {
  if (typeof value !== "string" || !BASE58.test(value)) return null;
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

function validCommitmentOptions(value) {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  if (keys.some((key) => !["commitment", "minContextSlot"].includes(key))) return false;
  if (value.commitment !== undefined && !["confirmed", "finalized"].includes(value.commitment)) return false;
  if (value.minContextSlot !== undefined &&
      (!Number.isSafeInteger(value.minContextSlot) || value.minContextSlot < 0)) return false;
  return true;
}

function validRpcMethodParams(method, params) {
  if (!Array.isArray(params)) return false;
  switch (method) {
    case "getGenesisHash":
      return params.length === 0;
    case "getLatestBlockhash":
    case "getBlockHeight":
      return params.length <= 1 && validCommitmentOptions(params[0]);
    case "getMinimumBalanceForRentExemption":
      return params.length >= 1 && params.length <= 2 &&
        Number.isSafeInteger(params[0]) && params[0] >= 0 &&
        validCommitmentOptions(params[1]);
    case "getFeeForMessage":
      return params.length >= 1 && params.length <= 2 &&
        typeof params[0] === "string" && params[0].length <= 8192 && BASE64.test(params[0]) &&
        validCommitmentOptions(params[1]);
    case "getBalance":
      return params.length >= 1 && params.length <= 2 &&
        typeof params[0] === "string" && BASE58.test(params[0]) &&
        validCommitmentOptions(params[1]);
    case "getAccountInfo": {
      if (params.length < 1 || params.length > 2 ||
          typeof params[0] !== "string" || !BASE58.test(params[0])) return false;
      const options = params[1];
      if (!options || typeof options !== "object" || Array.isArray(options)) return false;
      const keys = Object.keys(options);
      return keys.every((key) => ["encoding", "commitment", "minContextSlot"].includes(key)) &&
        options.encoding === "base64" && validCommitmentOptions({
          ...(options.commitment === undefined ? {} : { commitment: options.commitment }),
          ...(options.minContextSlot === undefined ? {} : { minContextSlot: options.minContextSlot }),
        });
    }
    case "getTokenAccountsByOwner": {
      if (params.length !== 3 ||
          decodedBase58ByteLength(params[0]) !== 32) return false;
      const filter = params[1];
      if (!filter || typeof filter !== "object" || Array.isArray(filter) ||
          Object.keys(filter).length !== 1 ||
          Object.keys(filter)[0] !== "mint" ||
          decodedBase58ByteLength(filter.mint) !== 32) return false;
      const options = params[2];
      if (!options || typeof options !== "object" || Array.isArray(options) ||
          Object.keys(options).length !== 2 ||
          !Object.keys(options).every((key) => ["encoding", "commitment"].includes(key))) return false;
      return options.encoding === "jsonParsed" && options.commitment === "finalized";
    }
    case "getSignatureStatuses": {
      if (params.length < 1 || params.length > 2 ||
          !Array.isArray(params[0]) || params[0].length < 1 || params[0].length > 5 ||
          !params[0].every((signature) =>
            typeof signature === "string" && BASE58_SIGNATURE.test(signature)
          )) return false;
      const options = params[1];
      if (options === undefined) return true;
      if (!options || typeof options !== "object" || Array.isArray(options) ||
          Object.keys(options).some((key) =>
            !["commitment", "searchTransactionHistory"].includes(key)
          )) return false;
      return validCommitmentOptions(
        options.commitment === undefined ? undefined : { commitment: options.commitment }
      ) &&
        (options.searchTransactionHistory === undefined ||
          typeof options.searchTransactionHistory === "boolean");
    }

    default:
      return false;
  }
}

function skipJsonWhitespace(source, index) {
  while (index < source.length && /\s/.test(source[index])) index += 1;
  return index;
}

function scanJsonStringEnd(source, start) {
  if (source[start] !== '"') throw new Error("Expected a JSON string.");
  let escaped = false;
  for (let index = start + 1; index < source.length; index += 1) {
    const character = source[index];
    if (escaped) {
      escaped = false;
    } else if (character === "\\") {
      escaped = true;
    } else if (character === '"') {
      return index + 1;
    }
  }
  throw new Error("The JSON string is incomplete.");
}

function scanJsonValueEnd(source, start) {
  const first = source[start];
  if (first === '"') return scanJsonStringEnd(source, start);
  if (first !== "{" && first !== "[") {
    let end = start;
    while (end < source.length && !/[\s,}\]]/.test(source[end])) end += 1;
    if (end === start) throw new Error("The JSON value is empty.");
    return end;
  }

  const expectedClosers = [first === "{" ? "}" : "]"];
  for (let index = start + 1; index < source.length; index += 1) {
    const character = source[index];
    if (character === '"') {
      index = scanJsonStringEnd(source, index) - 1;
      continue;
    }
    if (character === "{" || character === "[") {
      if (expectedClosers.length >= MAX_JSON_NESTING) {
        throw new Error("The JSON value exceeds its permitted nesting depth.");
      }
      expectedClosers.push(character === "{" ? "}" : "]");
    } else if (character === "}" || character === "]") {
      if (expectedClosers.pop() !== character) {
        throw new Error("The JSON value has mismatched delimiters.");
      }
      if (expectedClosers.length === 0) return index + 1;
    }
  }
  throw new Error("The JSON value is incomplete.");
}

/**
 * Return one top-level property's original JSON token without parsing and
 * reserializing it. This keeps Solana u64 values exact across the Worker.
 * The complete document is JSON.parse-validated before this scanner is used.
 */
function extractTopLevelJsonValue(source, propertyName) {
  let index = skipJsonWhitespace(source, 0);
  if (source[index] !== "{") throw new Error("The JSON-RPC response is not an object.");
  index += 1;

  let found = null;
  while (index < source.length) {
    index = skipJsonWhitespace(source, index);
    if (source[index] === "}") return found;

    const keyEnd = scanJsonStringEnd(source, index);
    const key = JSON.parse(source.slice(index, keyEnd));
    index = skipJsonWhitespace(source, keyEnd);
    if (source[index] !== ":") throw new Error("The JSON object property is malformed.");
    const valueStart = skipJsonWhitespace(source, index + 1);
    const valueEnd = scanJsonValueEnd(source, valueStart);
    if (key === propertyName) found = source.slice(valueStart, valueEnd);

    index = skipJsonWhitespace(source, valueEnd);
    if (source[index] === ",") {
      index += 1;
      continue;
    }
    if (source[index] === "}") return found;
    throw new Error("The JSON object separator is malformed.");
  }
  throw new Error("The JSON object is incomplete.");
}

function validateRpcRequest(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return "The RPC request must be a JSON object.";
  if (payload.jsonrpc !== "2.0" ||
      !(typeof payload.id === "string" && payload.id.length > 0 && payload.id.length <= 64) &&
      !(Number.isSafeInteger(payload.id) && payload.id >= 0)) {
    return "The RPC request envelope is invalid.";
  }
  if (Object.keys(payload).some((key) => !["jsonrpc", "id", "method", "params"].includes(key))) {
    return "The RPC request contains unsupported fields.";
  }
  if (typeof payload.method !== "string" ||
      !["getGenesisHash", "getLatestBlockhash", "getMinimumBalanceForRentExemption",
        "getFeeForMessage", "getBlockHeight", "getBalance", "getAccountInfo",
        "getSignatureStatuses", "getTokenAccountsByOwner"].includes(payload.method)) {
    return "This Solana RPC method is not enabled for Token Studio.";
  }
  if (!validRpcMethodParams(payload.method, payload.params === undefined ? [] : payload.params)) {
    return "The RPC method parameters are invalid or exceed the permitted scope.";
  }
  return null;
}

/**
 * Proxy one authenticated caller's already-authorized JSON-RPC request.
 * Successful results return a validated raw JSON envelope to preserve exact integers;
 * errors return sanitized payloads. The provider URL is never returned or logged.
 */
export async function proxySolanaMainnetRpc(request, endpointValue, {
  fetchImpl = globalThis.fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
  beforeForward = null,
} = {}) {
  if (request.method !== "POST") return errorResponse(405, "The Token Studio RPC gateway requires POST.");
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return errorResponse(415, "The Token Studio RPC gateway accepts JSON only.");
  }
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_REQUEST_BYTES) return errorResponse(413, "The RPC request exceeded its permitted size.");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30_000) {
    return errorResponse(500, "The RPC gateway timeout configuration is invalid.");
  }
  if (typeof fetchImpl !== "function") return errorResponse(503, "The Mainnet RPC gateway is unavailable.");
  const endpoint = parseProviderEndpoint(endpointValue);
  if (!endpoint) return errorResponse(503, "The secure Mainnet RPC provider is not configured or is not an approved provider endpoint.");

  let raw;
  try {
    raw = await readBoundedText(request, MAX_REQUEST_BYTES);
  } catch {
    return errorResponse(413, "The RPC request could not be read within its size limit.");
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return errorResponse(400, "The RPC request is not valid JSON.");
  }
  const validationError = validateRpcRequest(payload);
  if (validationError) return errorResponse(400, validationError, payload?.id ?? null, -32600);
  if (beforeForward !== null) {
    if (typeof beforeForward !== "function") {
      return errorResponse(500, "The RPC gateway authorization hook is invalid.", payload.id);
    }
    await beforeForward(payload);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(endpoint.toString(), {
      method: "POST",
      headers: { "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response || response.ok !== true ||
        !(response.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
      return errorResponse(502, "The Mainnet RPC provider did not return a valid JSON response.", payload.id);
    }
    const upstreamText = await readBoundedText(response, MAX_RESPONSE_BYTES, controller.signal);
    let upstream;
    try {
      upstream = JSON.parse(upstreamText);
    } catch {
      return errorResponse(502, "The Mainnet RPC provider returned invalid JSON.", payload.id);
    }
    if (!upstream || upstream.jsonrpc !== "2.0" ||
        upstream.id !== payload.id ||
        (Object.hasOwn(upstream, "result") === Object.hasOwn(upstream, "error"))) {
      return errorResponse(502, "The Mainnet RPC provider returned an invalid response envelope.", payload.id);
    }
    if (Object.hasOwn(upstream, "error")) {
      const rpcError = upstream.error;
      if (!rpcError || !Number.isInteger(rpcError.code) || typeof rpcError.message !== "string") {
        return errorResponse(502, "The Mainnet RPC provider returned an invalid error response.", payload.id);
      }
      return {
        status: 200,
        payload: {
          jsonrpc: "2.0",
          id: payload.id,
          error: {
            code: rpcError.code,
            message: "The Mainnet RPC provider rejected the request.",
          },
        },
      };
    }
    let rawResult;
    try {
      rawResult = extractTopLevelJsonValue(upstreamText, "result");
    } catch {
      return errorResponse(502, "The Mainnet RPC provider returned an invalid result value.", payload.id);
    }
    if (rawResult === null) {
      return errorResponse(502, "The Mainnet RPC provider omitted its result value.", payload.id);
    }
    return {
      status: 200,
      rawBody: `{"jsonrpc":"2.0","id":${JSON.stringify(payload.id)},"result":${rawResult}}`,
    };
  } catch {
    return errorResponse(
      controller.signal.aborted ? 504 : 502,
      controller.signal.aborted ? "The Mainnet RPC provider timed out." : "The Mainnet RPC provider could not be reached.",
      payload.id,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export const TOKEN_STUDIO_SOLANA_MAINNET_RPC_PATH = "/api/token-studio/solana/mainnet-rpc";
