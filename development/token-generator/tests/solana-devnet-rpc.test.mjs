import assert from "node:assert/strict";
import test from "node:test";
import {
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_RPC_METHOD,
  SOLANA_DEVNET_RPC_URL,
  verifySolanaDevnetEndpoint
} from "../solana-devnet-rpc.mjs";

const REQUEST_ID = "astro-token-studio-devnet-identity-check";

function response(payload, { status = 200 } = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function validPayload(overrides = {}) {
  return {
    jsonrpc: "2.0",
    id: REQUEST_ID,
    result: SOLANA_DEVNET_GENESIS_HASH,
    ...overrides
  };
}

test("DevNet identity check uses only the fixed read-only getGenesisHash request", async () => {
  let request;
  const result = await verifySolanaDevnetEndpoint({
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response(validPayload());
    }
  });

  assert.equal(request.url, SOLANA_DEVNET_RPC_URL);
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.credentials, "omit");
  assert.equal(request.options.cache, "no-store");
  assert.equal(request.options.redirect, "error");
  assert.equal(request.options.headers["content-type"], "application/json");
  assert.deepEqual(JSON.parse(request.options.body), {
    jsonrpc: "2.0",
    id: REQUEST_ID,
    method: SOLANA_DEVNET_RPC_METHOD
  });
  assert.equal(result.network, "solana-devnet");
  assert.equal(result.genesisHash, SOLANA_DEVNET_GENESIS_HASH);
  assert.equal(result.verified, true);
  assert.equal(result.readOnly, true);
  assert.equal(Number.isNaN(Date.parse(result.checkedAt)), false);
});

test("a Mainnet or other-cluster genesis hash is rejected", async () => {
  await assert.rejects(
    verifySolanaDevnetEndpoint({
      fetchImpl: async () => response(validPayload({ result: "not-the-devnet-genesis-hash" }))
    }),
    /did not identify as the expected Solana DevNet/
  );
});

test("malformed JSON-RPC envelopes and RPC errors are rejected", async (t) => {
  const cases = [
    ["wrong request id", validPayload({ id: "unexpected" })],
    ["wrong protocol version", validPayload({ jsonrpc: "1.0" })],
    ["RPC error", { jsonrpc: "2.0", id: REQUEST_ID, error: { code: -32000 } }],
    ["missing result", { jsonrpc: "2.0", id: REQUEST_ID }]
  ];
  for (const [label, payload] of cases) {
    await t.test(label, async () => {
      await assert.rejects(
        verifySolanaDevnetEndpoint({ fetchImpl: async () => response(payload) }),
        /invalid identity response/
      );
    });
  }
});

test("HTTP failures and response-body limits fail closed", async (t) => {
  await t.test("HTTP 429", async () => {
    await assert.rejects(
      verifySolanaDevnetEndpoint({ fetchImpl: async () => response({}, { status: 429 }) }),
      /unsuccessful HTTP response \(429\)/
    );
  });
  await t.test("oversized streamed body", async () => {
    await assert.rejects(
      verifySolanaDevnetEndpoint({
        fetchImpl: async () => new Response(new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(4097));
            controller.close();
          }
        }))
      }),
      /exceeded the permitted size/
    );
  });
  await t.test("invalid JSON", async () => {
    await assert.rejects(
      verifySolanaDevnetEndpoint({ fetchImpl: async () => new Response("{") }),
      /invalid JSON/
    );
  });
  await t.test("invalid UTF-8", async () => {
    await assert.rejects(
      verifySolanaDevnetEndpoint({
        fetchImpl: async () => new Response(new Uint8Array([0xff, 0xfe]))
      }),
      /not valid UTF-8/
    );
  });
});

test("network failures and timeouts never fall back to another network", async (t) => {
  await t.test("unreachable endpoint", async () => {
    await assert.rejects(
      verifySolanaDevnetEndpoint({ fetchImpl: async () => { throw new Error("offline"); } }),
      /RPC could not be reached/
    );
  });
  await t.test("timeout while waiting for headers", async () => {
    await assert.rejects(
      verifySolanaDevnetEndpoint({
        timeoutMs: 100,
        fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        })
      }),
      /timed out/
    );
  });
  await t.test("timeout while reading the response body", async () => {
    await assert.rejects(
      verifySolanaDevnetEndpoint({
        timeoutMs: 100,
        fetchImpl: async () => new Response(new ReadableStream({ start() {} }))
      }),
      /timed out/
    );
  });
});

test("invalid dependencies and timeout values are rejected before a request", async () => {
  await assert.rejects(verifySolanaDevnetEndpoint({ fetchImpl: null }), /Fetch-compatible/);
  await assert.rejects(verifySolanaDevnetEndpoint({ timeoutMs: 99 }), /between 100 and 30000/);
  await assert.rejects(verifySolanaDevnetEndpoint({ timeoutMs: 30001 }), /between 100 and 30000/);
});
