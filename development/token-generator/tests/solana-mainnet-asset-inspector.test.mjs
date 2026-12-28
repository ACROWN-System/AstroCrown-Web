import assert from "node:assert/strict";
import test from "node:test";
import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import {
  inspectSolanaMainnetMint
} from "../solana-mainnet-asset-inspector.mjs";

const WORKSPACE_ID = "abcdefghijklmnopqrstuv";
const MINT = "11111111111111111111111111111111";
const METADATA = "11111111111111111111111111111112";
const CHECKED_AT = "2026-12-28T00:00:00.000Z";

function createFixture({
  mintAccount = {
    owner: TOKEN_PROGRAM_ADDRESS,
    executable: false,
    data: ["AQID", "base64"]
  },
  metadataAccount = {
    owner: "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
    executable: false,
    data: ["AQID", "base64"]
  },
  mintData = {
    isInitialized: true,
    supply: 12345678901234567890n,
    decimals: 6,
    mintAuthority: { __option: "Some", value: "11111111111111111111111111111112" },
    freezeAuthority: { __option: "None" }
  },
  metadataData = {
    mint: MINT,
    name: "Example Token" + "\0".repeat(10),
    symbol: "EXAMPLE" + "\0".repeat(4),
    uri: "https://example.com/token.json" + "\0".repeat(12),
    updateAuthority: "11111111111111111111111111111112",
    isMutable: true
  },
  metadataError = false
} = {}) {
  const requested = [];
  let disposed = false;
  const accounts = new Map([
    [MINT, mintAccount],
    [METADATA, metadataAccount]
  ]);
  const readClient = {
    async getAccountInfo(address, options) {
      requested.push({ method: "getAccountInfo", address, options });
      return {
        context: { slot: 987654321n },
        value: accounts.get(address) ?? null
      };
    },
    [Symbol.dispose]() { disposed = true; }
  };
  const resultOptions = {
    workspaceId: WORKSPACE_ID,
    createReadClientImpl: (options) => {
      requested.push({ method: "createReadClient", options });
      return readClient;
    },
    fetchMintImpl: async (rpc, address, options) => {
      requested.push({ method: "fetchMint", address, options, rpcMethods: Object.keys(rpc) });
      const response = await rpc.getAccountInfo(address, {
        encoding: "base64",
        commitment: options.commitment
      }).send();
      assert.equal(response.value, mintAccount);
      return { data: mintData };
    },
    findMetadataPdaImpl: async ({ mint }) => {
      requested.push({ method: "findMetadataPda", mint });
      return [METADATA, 255];
    },
    fetchMetadataImpl: async (rpc, address, options) => {
      requested.push({ method: "fetchMetadata", address, options });
      const response = await rpc.getAccountInfo(address, {
        encoding: "base64",
        commitment: options.commitment
      }).send();
      assert.equal(response.value, metadataAccount);
      if (metadataError) throw new Error("malformed metadata");
      return { data: metadataData };
    },
    now: () => new Date(CHECKED_AT)
  };
  return { readClient, requested, resultOptions, wasDisposed: () => disposed };
}

test("requires canonical mint address and an Account workspace before any Mainnet request", async () => {
  const fixture = createFixture();
  await assert.rejects(
    inspectSolanaMainnetMint("not-a-mint", fixture.resultOptions),
    /valid 32-byte Solana mint address/
  );
  await assert.rejects(
    inspectSolanaMainnetMint(MINT, { ...fixture.resultOptions, workspaceId: undefined }),
    /Account workspace is required/
  );
  assert.deepEqual(fixture.requested, []);
  assert.equal(fixture.wasDisposed(), false);
});

test("reads Classic SPL mint and Metaplex metadata at finalized commitment through account reads only", async () => {
  const fixture = createFixture();
  const result = await inspectSolanaMainnetMint(MINT, fixture.resultOptions);

  assert.equal(result.status, "verified");
  assert.equal(result.network, "solana-mainnet-beta");
  assert.equal(result.mintAddress, MINT);
  assert.equal(result.programAddress, TOKEN_PROGRAM_ADDRESS);
  assert.equal(result.supplyBaseUnits, "12345678901234567890");
  assert.equal(result.decimals, 6);
  assert.equal(result.mintAuthority, "11111111111111111111111111111112");
  assert.equal(result.freezeAuthority, null);
  assert.deepEqual(result.metadata, {
    status: "verified",
    address: METADATA,
    name: "Example Token",
    symbol: "EXAMPLE",
    uri: "https://example.com/token.json",
    updateAuthority: "11111111111111111111111111111112",
    mutable: true
  });
  assert.equal(result.slot, 987654321n);
  assert.equal(result.checkedAt, CHECKED_AT);
  assert.equal(result.explorerUrl, "https://explorer.solana.com/address/" + MINT + "?cluster=mainnet-beta");

  const reads = fixture.requested.filter((item) => item.method === "getAccountInfo");
  assert.ok(reads.length >= 3);
  assert.ok(reads.every((item) => item.options.commitment === "finalized"));
  assert.ok(fixture.requested.every((item) =>
    !["sendTransaction", "simulateTransaction", "signMessage"].includes(item.method)
  ));
  const mintFetcher = fixture.requested.find((item) => item.method === "fetchMint");
  assert.deepEqual(mintFetcher.rpcMethods, ["getAccountInfo"]);
  assert.equal(mintFetcher.options.commitment, "finalized");
  assert.equal(fixture.wasDisposed(), true);
});

test("reports a missing Mainnet mint without inventing asset details", async () => {
  const fixture = createFixture({ mintAccount: null });
  const result = await inspectSolanaMainnetMint(MINT, fixture.resultOptions);
  assert.equal(result.status, "not-found");
  assert.equal(result.network, "solana-mainnet-beta");
  assert.equal(result.supplyBaseUnits, undefined);
  assert.equal(result.slot, 987654321n);
  assert.equal(fixture.wasDisposed(), true);
});

test("rejects Token-2022 and other token programs without decoding as Classic SPL", async () => {
  const fixture = createFixture({
    mintAccount: {
      owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
      executable: false,
      data: ["AQID", "base64"]
    }
  });
  const result = await inspectSolanaMainnetMint(MINT, fixture.resultOptions);
  assert.equal(result.status, "unsupported-program");
  assert.equal(result.programAddress, "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
  assert.equal(fixture.requested.some((item) => item.method === "fetchMint"), false);
  assert.equal(fixture.wasDisposed(), true);
});

test("rejects invalid mint-account data and uninitialized mint state", async () => {
  const invalid = createFixture({
    mintAccount: { owner: TOKEN_PROGRAM_ADDRESS, executable: true, data: ["AQID", "base64"] }
  });
  const invalidResult = await inspectSolanaMainnetMint(MINT, invalid.resultOptions);
  assert.equal(invalidResult.status, "invalid-mint-account");
  assert.equal(invalid.requested.some((item) => item.method === "fetchMint"), false);

  const uninitialized = createFixture({ mintData: { isInitialized: false } });
  const uninitializedResult = await inspectSolanaMainnetMint(MINT, uninitialized.resultOptions);
  assert.equal(uninitializedResult.status, "not-initialized");
});

test("does not decode a derived metadata account owned by another program", async () => {
  const fixture = createFixture({
    metadataAccount: {
      owner: TOKEN_PROGRAM_ADDRESS,
      executable: false,
      data: ["AQID", "base64"]
    }
  });
  const result = await inspectSolanaMainnetMint(MINT, fixture.resultOptions);
  assert.equal(result.status, "verified");
  assert.equal(result.metadata.status, "unreadable");
  assert.equal(fixture.requested.some((item) => item.method === "fetchMetadata"), false);
});

test("keeps verified mint facts separate from missing, mismatched or unreadable metadata", async () => {
  const missing = createFixture({ metadataAccount: null });
  const missingResult = await inspectSolanaMainnetMint(MINT, missing.resultOptions);
  assert.equal(missingResult.status, "verified");
  assert.equal(missingResult.metadata.status, "missing");

  const unreadable = createFixture({ metadataError: true });
  const unreadableResult = await inspectSolanaMainnetMint(MINT, unreadable.resultOptions);
  assert.equal(unreadableResult.status, "verified");
  assert.equal(unreadableResult.metadata.status, "unreadable");

  const mismatch = createFixture({ metadataData: { mint: METADATA } });
  const mismatchResult = await inspectSolanaMainnetMint(MINT, mismatch.resultOptions);
  assert.equal(mismatchResult.status, "verified");
  assert.equal(mismatchResult.metadata.status, "mismatch");
});

test("passes caller cancellation to every read and does not show partial data", async () => {
  const controller = new AbortController();
  const fixture = createFixture();
  const original = fixture.readClient.getAccountInfo;
  fixture.readClient.getAccountInfo = async (address, options) => {
    assert.equal(options.signal, controller.signal);
    controller.abort();
    throw new Error("cancelled");
  };
  await assert.rejects(
    inspectSolanaMainnetMint(MINT, {
      ...fixture.resultOptions,
      signal: controller.signal
    }),
    /cancelled/
  );
  assert.equal(fixture.wasDisposed(), true);
  fixture.readClient.getAccountInfo = original;
});
