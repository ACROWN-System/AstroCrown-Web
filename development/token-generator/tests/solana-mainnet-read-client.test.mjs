import assert from "node:assert/strict";
import test from "node:test";
import { createSolanaMainnetReadClient } from "../solana-mainnet-read-client.mjs";
import {
  parseJsonWithBigInts,
  stringifyJsonWithBigInts
} from "@solana/rpc-spec-types";

const WORKSPACE_ID = "abcdefghijklmnopqrstuv";
const ORIGIN = "https://astrocrown.test";
const MAINNET_GENESIS_HASH = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const MAX_U64 = "18446744073709551615";

function jsonResponse(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

function mockMainnetFetch({
  genesisHash = MAINNET_GENESIS_HASH,
  onRead = () => ({ result: null }),
  identityStatus = 200
} = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const payload = parseJsonWithBigInts(options.body);
    calls.push({ url, options, payload });
    if (payload.method === "getGenesisHash") {
      if (identityStatus !== 200) {
        return jsonResponse(stringifyJsonWithBigInts({
          jsonrpc: "2.0",
          id: payload.id,
          error: { code: -32000, message: "Provider is not configured." }
        }), identityStatus);
      }
      return jsonResponse(stringifyJsonWithBigInts({
        jsonrpc: "2.0",
        id: payload.id,
        result: genesisHash
      }));
    }
    const value = onRead(payload);
    const response = { jsonrpc: "2.0", id: payload.id, ...value };
    return jsonResponse(stringifyJsonWithBigInts(response));
  };
  return { fetchImpl, calls };
}

function createClient(fetchImpl) {
  return createSolanaMainnetReadClient({
    workspaceId: WORKSPACE_ID,
    fetchImpl,
    origin: ORIGIN,
    timeoutMs: 3000
  });
}

test("Mainnet read client verifies network identity before every read", async () => {
  const mock = mockMainnetFetch({
    onRead: () => ({ result: { context: { slot: 9 }, value: 1234 } })
  });
  const client = createClient(mock.fetchImpl);
  const result = await client.getBalance("11111111111111111111111111111111");

  assert.equal(result.value, 1234n);
  assert.deepEqual(mock.calls.map((call) => call.payload.method), [
    "getGenesisHash",
    "getBalance"
  ]);
  assert.ok(mock.calls.every((call) => call.url ===
    `${ORIGIN}/w/${WORKSPACE_ID}/api/token-studio/solana/mainnet-rpc`));
});

test("Mainnet balance and rent reads preserve u64 values as BigInt", async () => {
  const mock = mockMainnetFetch({
    onRead: (payload) => payload.method === "getBalance"
      ? { result: { context: { slot: 123n }, value: BigInt(MAX_U64) } }
      : { result: BigInt(MAX_U64) }
  });
  const client = createClient(mock.fetchImpl);
  const balance = await client.getBalance("11111111111111111111111111111111");
  const rent = await client.getMinimumBalanceForRentExemption(82);

  assert.equal(balance.value, BigInt(MAX_U64));
  assert.equal(balance.context.slot, 123n);
  assert.equal(rent, BigInt(MAX_U64));
});

test("read transport is same-origin, credentialed, non-redirecting and no-store", async () => {
  const mock = mockMainnetFetch({
    onRead: () => ({ result: { context: { slot: 1 }, value: 7 } })
  });
  const client = createClient(mock.fetchImpl);
  await client.getBalance("11111111111111111111111111111111");

  const readCall = mock.calls.find((call) => call.payload.method === "getBalance");
  assert.equal(readCall.options.method, "POST");
  assert.equal(readCall.options.credentials, "same-origin");
  assert.equal(readCall.options.redirect, "error");
  assert.equal(readCall.options.cache, "no-store");
  assert.equal(readCall.options.headers["Content-Type"], "application/json");
});

test("read-only facade does not expose transaction or generic RPC methods", () => {
  const mock = mockMainnetFetch();
  const client = createClient(mock.fetchImpl);
  assert.equal("sendTransaction" in client, false);
  assert.equal("simulateTransaction" in client, false);
  assert.equal("request" in client, false);
  assert.equal(Object.isFrozen(client), true);
});

test("wrong network identity fails closed before the requested read", async () => {
  const mock = mockMainnetFetch({ genesisHash: "not-mainnet" });
  const client = createClient(mock.fetchImpl);
  await assert.rejects(
    client.getBalance("11111111111111111111111111111111"),
    /authenticated RPC gateway|Mainnet Beta cluster/i
  );
  assert.deepEqual(mock.calls.map((call) => call.payload.method), ["getGenesisHash"]);
});

test("an unconfigured provider does not fall back to a public RPC", async () => {
  const mock = mockMainnetFetch({ identityStatus: 503 });
  const client = createClient(mock.fetchImpl);
  await assert.rejects(
    client.getBalance("11111111111111111111111111111111"),
    /Mainnet identity|gateway|provider|503/i
  );
  assert.equal(mock.calls.length, 1);
  assert.match(mock.calls[0].url, /astrocrown\.test/);
});

test("Mainnet read facade validates commitments, account sizes and method inputs", async () => {
  const mock = mockMainnetFetch();
  const client = createClient(mock.fetchImpl);
  assert.throws(() => client.getBlockHeight({ commitment: "processed" }), /commitment/i);
  assert.throws(() => client.getMinimumBalanceForRentExemption(Number.MAX_SAFE_INTEGER + 1), /range/i);
  assert.throws(() => client.getFeeForMessage("not base64"), /base64/i);
  assert.throws(() => client.getSignatureStatuses([], {}), /signatures/i);
  assert.throws(() => client.getTokenAccountsByOwner("2".repeat(32), "11111111111111111111111111111111"), /32-byte public Solana address/i);
  assert.throws(() => client.getTokenAccountsByOwner("11111111111111111111111111111111", "2".repeat(32)), /32-byte public Solana address/i);
  assert.throws(() => client.getBalance("2".repeat(32)), /32-byte public Solana address/i);
  assert.throws(() => client.getSignatureStatuses(["1".repeat(88)]), /64-byte base58/i);
  assert.equal(mock.calls.length, 0);
});

test("signature-status reads fail closed when an older RPC returns a weaker commitment", async () => {
  const mock = mockMainnetFetch({
    onRead: () => ({
      result: {
        context: { slot: 15n },
        value: [{
          slot: 14n,
          confirmations: 0n,
          err: null,
          status: { Ok: null },
          confirmationStatus: "processed"
        }]
      }
    })
  });
  const client = createClient(mock.fetchImpl);
  await assert.rejects(
    client.getSignatureStatuses(["1".repeat(64)], { commitment: "finalized" }),
    /did not return a finalized confirmation status/i
  );
  assert.deepEqual(mock.calls.map((call) => call.payload.method), [
    "getGenesisHash",
    "getSignatureStatuses"
  ]);
});

test("a returned finalized status satisfies a confirmed signature-status request", async () => {
  const mock = mockMainnetFetch({
    onRead: () => ({
      result: {
        context: { slot: 15n },
        value: [{
          slot: 14n,
          confirmations: null,
          err: null,
          status: { Ok: null },
          confirmationStatus: "finalized"
        }]
      }
    })
  });
  const client = createClient(mock.fetchImpl);
  const result = await client.getSignatureStatuses(["1".repeat(64)], {
    commitment: "confirmed"
  });
  assert.equal(result.value[0].confirmationStatus, "finalized");
});

test("Mainnet token-account reads are identity-gated, mint-filtered, parsed and finalized", async () => {
  const owner = "11111111111111111111111111111111";
  const mint = "11111111111111111111111111111112";
  const mock = mockMainnetFetch({
    onRead: () => ({
      result: {
        context: { slot: 321n },
        value: [{
          pubkey: "11111111111111111111111111111113",
          account: {
            lamports: 2039280n,
            owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
            data: {
              program: "spl-token",
              parsed: {
                type: "account",
                info: {
                  owner,
                  mint,
                  tokenAmount: { amount: "12345", decimals: 6, uiAmount: 0.012345, uiAmountString: "0.012345" },
                  state: "initialized"
                }
              },
              space: 165n
            },
            executable: false,
            rentEpoch: 18446744073709551615n
          }
        }]
      }
    })
  });
  const client = createClient(mock.fetchImpl);
  const result = await client.getTokenAccountsByOwner(owner, mint);

  assert.equal(result.context.slot, 321n);
  assert.equal(result.value.length, 1);
  assert.equal(result.value[0].account.lamports, 2039280n);
  assert.deepEqual(mock.calls.map((call) => call.payload.method), [
    "getGenesisHash",
    "getTokenAccountsByOwner"
  ]);
  assert.deepEqual(mock.calls[1].payload.params, [
    owner,
    { mint },
    { encoding: "jsonParsed", commitment: "finalized" }
  ]);
  assert.ok(mock.calls.every((call) =>
    call.url === `${ORIGIN}/w/${WORKSPACE_ID}/api/token-studio/solana/mainnet-rpc`
  ));
});

test("Mainnet account, fee, block and signature reads use only the gateway allowlist", async () => {
  const mock = mockMainnetFetch({
    onRead: (payload) => {
      if (payload.method === "getLatestBlockhash") {
        return { result: { context: { slot: 12 }, value: {
          blockhash: "11111111111111111111111111111111",
          lastValidBlockHeight: 400n
        } } };
      }
      if (payload.method === "getFeeForMessage") return {
        result: { context: { slot: 13n }, value: 500n }
      };
      if (payload.method === "getBlockHeight") return { result: 401n };
      if (payload.method === "getAccountInfo") return {
        result: { context: { slot: 14n }, value: null }
      };
      if (payload.method === "getSignatureStatuses") return {
        result: { context: { slot: 15n }, value: [null] }
      };
      return { result: null };
    }
  });
  const client = createClient(mock.fetchImpl);

  const blockhash = await client.getLatestBlockhash();
  const fee = await client.getFeeForMessage("AQID");
  const height = await client.getBlockHeight();
  const account = await client.getAccountInfo("11111111111111111111111111111111");
  const statuses = await client.getSignatureStatuses(["1".repeat(64)]);

  assert.equal(blockhash.value.lastValidBlockHeight, 400n);
  assert.equal(fee.value, 500n);
  assert.equal(fee.context.slot, 13n);
  assert.equal(height, 401n);
  assert.equal(account.value, null);
  assert.equal(account.context.slot, 14n);
  assert.deepEqual(statuses.value, [null]);
  assert.equal(statuses.context.slot, 15n);
  assert.ok(mock.calls.filter((call) => call.payload.method !== "getGenesisHash")
    .every((call) => [
      "getLatestBlockhash",
      "getFeeForMessage",
      "getBlockHeight",
      "getAccountInfo",
      "getSignatureStatuses"
    ].includes(call.payload.method)));
  const accountRequest = mock.calls.find((call) => call.payload.method === "getAccountInfo");
  assert.equal(accountRequest.payload.params[1].encoding, "base64");
  const signatureRequest = mock.calls.find((call) => call.payload.method === "getSignatureStatuses");
  assert.deepEqual(signatureRequest.payload.params[1], {
    commitment: "confirmed",
    searchTransactionHistory: false
  });
});
