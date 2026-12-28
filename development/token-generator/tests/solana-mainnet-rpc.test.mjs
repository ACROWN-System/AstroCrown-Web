import assert from "node:assert/strict";
import test from "node:test";
import {
  SOLANA_MAINNET_GENESIS_HASH,
  SOLANA_MAINNET_RPC_METHOD,
  SOLANA_MAINNET_RPC_PATH,
  verifySolanaMainnetEndpoint,
} from "../solana-mainnet-rpc.mjs";

const WORKSPACE_ID = "abcdefghijklmnopqrstuv";
const REQUEST_ID = "astro-token-studio-mainnet-identity-check";
const ORIGIN = "https://astrocrown.test";

function response(payload, { status = 200, contentType = "application/json" } = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": contentType },
  });
}

function validPayload(overrides = {}) {
  return {
    jsonrpc: "2.0",
    id: REQUEST_ID,
    result: SOLANA_MAINNET_GENESIS_HASH,
    ...overrides,
  };
}

test("Mainnet identity check calls only the same-origin workspace gateway with getGenesisHash", async () => {
  let request;
  const result = await verifySolanaMainnetEndpoint({
    workspaceId: WORKSPACE_ID,
    origin: ORIGIN,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response(validPayload());
    },
  });

  assert.equal(request.url, ORIGIN + "/w/" + WORKSPACE_ID + SOLANA_MAINNET_RPC_PATH);
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.credentials, "same-origin");
  assert.equal(request.options.cache, "no-store");
  assert.equal(request.options.redirect, "error");
  assert.equal(request.options.referrerPolicy, "no-referrer");
  assert.equal(request.options.headers["content-type"], "application/json");
  assert.deepEqual(JSON.parse(request.options.body), {
    jsonrpc: "2.0",
    id: REQUEST_ID,
    method: SOLANA_MAINNET_RPC_METHOD,
    params: [],
  });
  assert.equal(result.network, "solana-mainnet-beta");
  assert.equal(result.genesisHash, SOLANA_MAINNET_GENESIS_HASH);
  assert.equal(result.verified, true);
  assert.equal(result.readOnly, true);
  assert.equal(result.endpoint, "AstroCrown authenticated Mainnet RPC gateway");
  assert.equal(Number.isNaN(Date.parse(result.checkedAt)), false);
});

test("no direct public or user-selected RPC endpoint is used, including after a gateway failure", async () => {
  const requestedUrls = [];
  await assert.rejects(
    verifySolanaMainnetEndpoint({
      workspaceId: WORKSPACE_ID,
      origin: ORIGIN,
      fetchImpl: async (url) => {
        requestedUrls.push(url);
        throw new Error("gateway offline");
      },
    }),
    /No public RPC fallback was attempted/,
  );
  assert.deepEqual(requestedUrls, [ORIGIN + "/w/" + WORKSPACE_ID + SOLANA_MAINNET_RPC_PATH]);
  assert.ok(requestedUrls.every((url) => new URL(url).origin === ORIGIN));
});

test("a wrong cluster genesis hash is rejected", async () => {
  await assert.rejects(
    verifySolanaMainnetEndpoint({
      workspaceId: WORKSPACE_ID,
      origin: ORIGIN,
      fetchImpl: async () => response(validPayload({ result: "not-the-mainnet-genesis-hash" })),
    }),
    /did not identify as the expected Solana Mainnet Beta cluster/,
  );
});

test("malformed JSON-RPC envelopes and provider errors are rejected", async (t) => {
  const cases = [
    ["wrong request ID", validPayload({ id: "unexpected" })],
    ["wrong protocol version", validPayload({ jsonrpc: "1.0" })],
    ["RPC error", { jsonrpc: "2.0", id: REQUEST_ID, error: { code: -32000, message: "upstream detail" } }],
    ["missing result", { jsonrpc: "2.0", id: REQUEST_ID }],
  ];
  for (const [label, payload] of cases) {
    await t.test(label, async () => {
      await assert.rejects(
        verifySolanaMainnetEndpoint({
          workspaceId: WORKSPACE_ID,
          origin: ORIGIN,
          fetchImpl: async () => response(payload),
        }),
        /invalid identity response/,
      );
    });
  }
});

test("authentication, rate limiting and missing provider configuration fail closed", async (t) => {
  const cases = [
    [401, /Sign in to AstroCrown/],
    [429, /gateway is busy/],
    [503, /secure Mainnet RPC provider is not configured or available/],
  ];
  for (const [status, expected] of cases) {
    await t.test("HTTP " + status, async () => {
      await assert.rejects(
        verifySolanaMainnetEndpoint({
          workspaceId: WORKSPACE_ID,
          origin: ORIGIN,
          fetchImpl: async () => response({ error: "untrusted upstream text" }, { status }),
        }),
        expected,
      );
    });
  }
});

test("unexpected content types, invalid JSON and oversized bodies fail closed", async (t) => {
  await t.test("unexpected content type", async () => {
    await assert.rejects(
      verifySolanaMainnetEndpoint({
        workspaceId: WORKSPACE_ID,
        origin: ORIGIN,
        fetchImpl: async () => response(validPayload(), { contentType: "text/html" }),
      }),
      /unexpected content type/,
    );
  });
  await t.test("invalid JSON", async () => {
    await assert.rejects(
      verifySolanaMainnetEndpoint({
        workspaceId: WORKSPACE_ID,
        origin: ORIGIN,
        fetchImpl: async () => new Response("{", { headers: { "content-type": "application/json" } }),
      }),
      /invalid JSON/,
    );
  });
  await t.test("oversized streamed body", async () => {
    await assert.rejects(
      verifySolanaMainnetEndpoint({
        workspaceId: WORKSPACE_ID,
        origin: ORIGIN,
        fetchImpl: async () => new Response(new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(4097));
            controller.close();
          },
        }), { headers: { "content-type": "application/json" } }),
      }),
      /exceeded its permitted size/,
    );
  });
});

test("caller cancellation aborts the Mainnet identity request", async (t) => {
  await t.test("already-aborted signal prevents the request", async () => {
    const controller = new AbortController();
    controller.abort();
    let called = false;
    await assert.rejects(
      verifySolanaMainnetEndpoint({
        workspaceId: WORKSPACE_ID,
        origin: ORIGIN,
        signal: controller.signal,
        fetchImpl: async () => { called = true; }
      }),
      /identity check cancelled/i
    );
    assert.equal(called, false);
  });

  await t.test("cancellation during the request aborts the in-flight fetch", async () => {
    const controller = new AbortController();
    let requestSignal;
    const pending = verifySolanaMainnetEndpoint({
      workspaceId: WORKSPACE_ID,
      origin: ORIGIN,
      signal: controller.signal,
      fetchImpl: (_url, options) => {
        requestSignal = options.signal;
        return new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        });
      }
    });
    controller.abort();
    await assert.rejects(pending, /identity check cancelled/i);
    assert.equal(requestSignal.aborted, true);
  });
});

test("timeouts before response headers and during response body reads fail closed", async (t) => {
  await t.test("waiting for headers", async () => {
    await assert.rejects(
      verifySolanaMainnetEndpoint({
        workspaceId: WORKSPACE_ID,
        origin: ORIGIN,
        timeoutMs: 100,
        fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        }),
      }),
      /timed out/,
    );
  });
  await t.test("reading the response body", async () => {
    await assert.rejects(
      verifySolanaMainnetEndpoint({
        workspaceId: WORKSPACE_ID,
        origin: ORIGIN,
        timeoutMs: 100,
        fetchImpl: async () => new Response(new ReadableStream({ start() {} }), {
          headers: { "content-type": "application/json" },
        }),
      }),
      /timed out/,
    );
  });
});

test("invalid workspace identifiers and timeout values are rejected before a request", async () => {
  let called = false;
  await assert.rejects(
    verifySolanaMainnetEndpoint({
      workspaceId: "../api/account/status",
      origin: ORIGIN,
      fetchImpl: async () => { called = true; },
    }),
    /workspace is required/,
  );
  await assert.rejects(
    verifySolanaMainnetEndpoint({
      workspaceId: WORKSPACE_ID,
      origin: ORIGIN,
      timeoutMs: 99,
      fetchImpl: async () => { called = true; },
    }),
    /between 100 and 30000/,
  );
  assert.equal(called, false);
});
