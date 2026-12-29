import assert from "node:assert/strict";
import test from "node:test";
import {
  proxySolanaMainnetRpc,
  TOKEN_STUDIO_SOLANA_MAINNET_RPC_PATH,
} from "../src/solana-rpc-proxy.js";

const endpoint = "https://mainnet.helius-rpc.com/?api-key=server-secret";
const validRequest = (method = "getGenesisHash", params = []) => new Request(
  "https://astrocrown.test/w/abcdefghijklmnopqrstuv/api/token-studio/solana/mainnet-rpc",
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 17, method, params }),
  },
);
const jsonResponse = (body, headers = {}) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { "content-type": "application/json", ...headers },
});

test("the Mainnet RPC route is a single same-origin workspace API endpoint", () => {
  assert.equal(TOKEN_STUDIO_SOLANA_MAINNET_RPC_PATH, "/api/token-studio/solana/mainnet-rpc");
});

test("forwards only an approved provider request without leaking its secret URL", async () => {
  let forwarded;
  const result = await proxySolanaMainnetRpc(validRequest(), endpoint, {
    fetchImpl: async (url, options) => {
      forwarded = { url, options };
      return jsonResponse({ jsonrpc: "2.0", id: 17, result: "mainnet-genesis" });
    },
  });
  assert.equal(result.status, 200);
  assert.equal(result.rawBody, '{"jsonrpc":"2.0","id":17,"result":"mainnet-genesis"}');
  assert.equal(forwarded.url, endpoint);
  assert.equal(forwarded.options.method, "POST");
  assert.equal(forwarded.options.redirect, "error");
  assert.equal(forwarded.options.credentials, "omit");
  assert.deepEqual(JSON.parse(forwarded.options.body), {
    jsonrpc: "2.0", id: 17, method: "getGenesisHash", params: [],
  });
  assert.doesNotMatch(JSON.stringify(result), /server-secret|helius-rpc/);
});

test("preserves exact Solana u64 values instead of round-tripping through JavaScript Number", async (t) => {
  await t.test("getBalance keeps a full-width lamport value", async () => {
    const upstreamBody = '{"jsonrpc":"2.0","id":17,"result":{"context":{"slot":123},"value":18446744073709551615},"providerDebug":"must-not-forward"}';
    const result = await proxySolanaMainnetRpc(validRequest("getBalance", [
      "11111111111111111111111111111111",
      { commitment: "confirmed" },
    ]), endpoint, {
      fetchImpl: async () => new Response(upstreamBody, {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    });
    assert.equal(result.status, 200);
    assert.equal(
      result.rawBody,
      '{"jsonrpc":"2.0","id":17,"result":{"context":{"slot":123},"value":18446744073709551615}}'
    );
    assert.doesNotMatch(result.rawBody, /providerDebug|must-not-forward/);
  });

  await t.test("getMinimumBalanceForRentExemption preserves a full-width numeric result", async () => {
    const upstreamBody = '{"jsonrpc":"2.0","id":17,"result":18446744073709551615}';
    const result = await proxySolanaMainnetRpc(validRequest("getMinimumBalanceForRentExemption", [82]), endpoint, {
      fetchImpl: async () => new Response(upstreamBody, {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    });
    assert.equal(result.rawBody, '{"jsonrpc":"2.0","id":17,"result":18446744073709551615}');
  });
});

test("lossless result extraction handles nested objects, arrays, and delimiters inside strings", async () => {
  const upstreamBody = String.raw`{"jsonrpc":"2.0","id":17,"result":{"note":"braces } ] remain inside the string","nested":[{"value":18446744073709551615}]},"debug":"omit"}`;
  const result = await proxySolanaMainnetRpc(validRequest("getGenesisHash"), endpoint, {
    fetchImpl: async () => new Response(upstreamBody, {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  });
  assert.equal(
    result.rawBody,
    String.raw`{"jsonrpc":"2.0","id":17,"result":{"note":"braces } ] remain inside the string","nested":[{"value":18446744073709551615}]}}`
  );
});

test("rejects excessive upstream JSON nesting after envelope validation", async () => {
  const deeplyNestedResult = "[".repeat(130) + "0" + "]".repeat(130);
  const upstreamBody = '{"jsonrpc":"2.0","id":17,"result":' + deeplyNestedResult + '}';
  const result = await proxySolanaMainnetRpc(validRequest("getGenesisHash"), endpoint, {
    fetchImpl: async () => new Response(upstreamBody, {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  });
  assert.equal(result.status, 502);
  assert.match(result.payload.error.message, /invalid result value/i);
});

test("missing or unsafe provider configuration fails closed before network access", async (t) => {
  const invalid = [
    undefined,
    "http://mainnet.helius-rpc.com/?api-key=x",
    "https://api.mainnet.solana.com",
    "https://api.mainnet-beta.solana.com",
    "https://127.0.0.1/rpc",
    "https://attacker.example/rpc",
    "https://user:pass@mainnet.helius-rpc.com/rpc",
    "https://mainnet.helius-rpc.com:8443/rpc",
  ];
  for (const value of invalid) {
    await t.test(String(value), async () => {
      let called = false;
      const result = await proxySolanaMainnetRpc(validRequest(), value, {
        fetchImpl: async () => { called = true; throw new Error("must not call"); },
      });
      assert.equal(result.status, 503);
      assert.equal(called, false);
    });
  }
});

test("allows approved QuickNode and Alchemy endpoint families", async (t) => {
  for (const value of [
    "https://abc.solana-mainnet.quiknode.pro/server-secret/",
    "https://solana-mainnet.g.alchemy.com/v2/server-secret",
  ]) {
    await t.test(value.split("/")[2], async () => {
      const result = await proxySolanaMainnetRpc(validRequest(), value, {
        fetchImpl: async () => jsonResponse({ jsonrpc: "2.0", id: 17, result: "ok" }),
      });
      assert.equal(result.status, 200);
    });
  }
});

test("rejects unknown RPC methods and malformed or excessive parameters before forwarding", async (t) => {
  const cases = [
    ["requestAirdrop", []],
    ["getProgramAccounts", ["11111111111111111111111111111111"]],
    ["getGenesisHash", ["unexpected"]],
    ["getBalance", ["not-a-public-key"]],
    ["getAccountInfo", ["11111111111111111111111111111111", { encoding: "jsonParsed" }]],
    ["getTokenAccountsByOwner", ["2".repeat(32), { mint: "11111111111111111111111111111111" }, { encoding: "jsonParsed", commitment: "finalized" }]],
    ["getTokenAccountsByOwner", ["11111111111111111111111111111111", { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" }, { encoding: "jsonParsed", commitment: "finalized" }]],
    ["getTokenAccountsByOwner", ["11111111111111111111111111111111", { mint: "11111111111111111111111111111111", programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" }, { encoding: "jsonParsed", commitment: "finalized" }]],
    ["getTokenAccountsByOwner", ["11111111111111111111111111111111", { mint: "11111111111111111111111111111111" }, { encoding: "jsonParsed", commitment: "confirmed" }]],
    ["getTokenAccountsByOwner", ["11111111111111111111111111111111", { mint: "11111111111111111111111111111111" }, { encoding: "base64", commitment: "finalized" }]],
    ["getTokenAccountsByOwner", ["11111111111111111111111111111111", { mint: "11111111111111111111111111111111" }, { encoding: "jsonParsed", commitment: "finalized", minContextSlot: 100 }]],
    ["getSignatureStatuses", [["1".repeat(64)], { commitment: "processed" }]],
    ["getSignatureStatuses", [["1".repeat(64)], { searchTransactionHistory: "true" }]],
    ["getSignatureStatuses", [["1".repeat(64)], { commitment: "confirmed", includeTransactions: true }]],
    ["sendTransaction", ["%%%not-base64", { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 1 }]],
    ["sendTransaction", ["QUJD", { encoding: "base64", skipPreflight: true, preflightCommitment: "confirmed", maxRetries: 1 }]],
    ["sendTransaction", ["QUJD", { encoding: "base64", skipPreflight: false, preflightCommitment: "processed", maxRetries: 99 }]],
  ];
  for (const [method, params] of cases) {
    await t.test(method + " " + JSON.stringify(params), async () => {
      let called = false;
      const result = await proxySolanaMainnetRpc(validRequest(method, params), endpoint, {
        fetchImpl: async () => { called = true; throw new Error("must not call"); },
      });
      assert.equal(result.status, 400);
      assert.equal(called, false);
    });
  }
});

test("allows only the token issuer's read, fee, finality, account and send methods", async (t) => {
  const cases = [
    ["getGenesisHash", []],
    ["getLatestBlockhash", [{ commitment: "confirmed" }]],
    ["getMinimumBalanceForRentExemption", [82, { commitment: "confirmed" }]],
    ["getFeeForMessage", ["QUJD", { commitment: "confirmed" }]],
    ["getBlockHeight", [{ commitment: "confirmed" }]],
    ["getBalance", ["11111111111111111111111111111111", { commitment: "confirmed" }]],
    ["getAccountInfo", ["11111111111111111111111111111111", { encoding: "base64", commitment: "finalized" }]],
    ["getTokenAccountsByOwner", ["11111111111111111111111111111111", { mint: "11111111111111111111111111111112" }, { encoding: "jsonParsed", commitment: "finalized" }]],
    ["getSignatureStatuses", [["1".repeat(64)], { commitment: "confirmed", searchTransactionHistory: true }]],
  ];
  for (const [method, params] of cases) {
    await t.test(method, async () => {
      const result = await proxySolanaMainnetRpc(validRequest(method, params), endpoint, {
        fetchImpl: async (_url, options) => {
          const body = JSON.parse(options.body);
          const resultValue = method === "sendTransaction" ? "1".repeat(64) : "ok";
          return jsonResponse({ jsonrpc: "2.0", id: body.id, result: resultValue });
        },
      });
      assert.equal(result.status, 200);
    });
  }
});

test("validates request method, media type, JSON envelope and body size", async (t) => {
  await t.test("GET is rejected", async () => {
    const result = await proxySolanaMainnetRpc(new Request("https://astrocrown.test/rpc"), endpoint);
    assert.equal(result.status, 405);
  });
  await t.test("non-JSON is rejected", async () => {
    const result = await proxySolanaMainnetRpc(new Request("https://astrocrown.test/rpc", {
      method: "POST", headers: { "content-type": "text/plain" }, body: "{}",
    }), endpoint);
    assert.equal(result.status, 415);
  });
  await t.test("invalid JSON is rejected", async () => {
    const result = await proxySolanaMainnetRpc(new Request("https://astrocrown.test/rpc", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{",
    }), endpoint);
    assert.equal(result.status, 400);
  });
  await t.test("request size is bounded", async () => {
    const result = await proxySolanaMainnetRpc(new Request("https://astrocrown.test/rpc", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 17, method: "getGenesisHash", padding: "x".repeat(17_000) }),
    }), endpoint);
    assert.equal(result.status, 413);
  });
});

test("upstream status, response envelope, content type and body size are validated", async (t) => {
  await t.test("HTTP error", async () => {
    const result = await proxySolanaMainnetRpc(validRequest(), endpoint, {
      fetchImpl: async () => new Response("not available", { status: 429 }),
    });
    assert.equal(result.status, 502);
  });
  await t.test("wrong response ID", async () => {
    const result = await proxySolanaMainnetRpc(validRequest(), endpoint, {
      fetchImpl: async () => jsonResponse({ jsonrpc: "2.0", id: 18, result: "ok" }),
    });
    assert.equal(result.status, 502);
  });
  await t.test("invalid JSON", async () => {
    const result = await proxySolanaMainnetRpc(validRequest(), endpoint, {
      fetchImpl: async () => new Response("{", { headers: { "content-type": "application/json" } }),
    });
    assert.equal(result.status, 502);
  });
  await t.test("response size", async () => {
    const result = await proxySolanaMainnetRpc(validRequest(), endpoint, {
      fetchImpl: async () => new Response(new ReadableStream({
        start(controller) { controller.enqueue(new Uint8Array(1_048_577)); controller.close(); },
      }), { headers: { "content-type": "application/json" } }),
    });
    assert.equal(result.status, 502);
  });
  await t.test("RPC errors are passed back without upstream data fields or provider error text", async () => {
    const result = await proxySolanaMainnetRpc(validRequest(), endpoint, {
      fetchImpl: async () => jsonResponse({
        jsonrpc: "2.0", id: 17,
        error: { code: -32005, message: "Rate limit exceeded at https://mainnet.helius-rpc.com/?api-key=server-secret", data: { secret: "omit" } },
      }),
    });
    assert.equal(result.status, 200);
    assert.deepEqual(result.payload.error, { code: -32005, message: "The Mainnet RPC provider rejected the request." });
    assert.doesNotMatch(JSON.stringify(result), /omit/);
  });
});

test("generic Mainnet transaction submission is blocked until Token Studio validates an exact mint plan", async () => {
  const result = await proxySolanaMainnetRpc(validRequest("sendTransaction", [
    "QUJD",
    { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 1 },
  ]), endpoint, {
    fetchImpl: async () => { throw new Error("must not forward"); },
  });
  assert.equal(result.status, 400);
  assert.match(result.payload.error.message, /not enabled/);
});

test("the authorization hook runs only after the RPC request has passed validation", async () => {
  let seen = [];
  const good = await proxySolanaMainnetRpc(validRequest("getGenesisHash"), endpoint, {
    beforeForward: async (payload) => { seen.push(payload.method); },
    fetchImpl: async () => jsonResponse({ jsonrpc: "2.0", id: 17, result: "ok" }),
  });
  assert.equal(good.status, 200);
  assert.deepEqual(seen, ["getGenesisHash"]);
  const bad = await proxySolanaMainnetRpc(validRequest("requestAirdrop"), endpoint, {
    beforeForward: async () => { throw new Error("must not run"); },
    fetchImpl: async () => { throw new Error("must not fetch"); },
  });
  assert.equal(bad.status, 400);
});

test("provider timeouts fail without exposing endpoint details", async () => {
  const result = await proxySolanaMainnetRpc(validRequest(), endpoint, {
    timeoutMs: 100,
    fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
    }),
  });
  assert.equal(result.status, 504);
  assert.doesNotMatch(JSON.stringify(result), /server-secret|helius-rpc/);
});
