import assert from "node:assert/strict";
import test from "node:test";
import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import {
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_RPC_URL
} from "../solana-devnet-rpc.mjs";
import {
  formatSolanaTokenAmount,
  inspectSolanaDevnetMint
} from "../solana-devnet-asset-inspector.mjs";

const MINT = "11111111111111111111111111111111";
const METADATA = "11111111111111111111111111111112";
const CHECKED_AT = "2026-12-28T00:00:00.000Z";
const identity = {
  verified: true,
  network: "solana-devnet",
  endpoint: SOLANA_DEVNET_RPC_URL,
  genesisHash: SOLANA_DEVNET_GENESIS_HASH
};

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
    supply: 123456789n,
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
  metadataError = false,
  endpoint = identity
} = {}) {
  const requested = [];
  let disposed = false;
  const accounts = [mintAccount, metadataAccount];
  const client = {
    rpc: {
      getAccountInfo(address, options) {
        requested.push({ method: "getAccountInfo", address, options });
        const index = requested.filter((item) => item.method === "getAccountInfo").length - 1;
        return { async send() { return { context: { slot: 987654 }, value: accounts[index] ?? null }; } };
      }
    },
    [Symbol.dispose]() { disposed = true; }
  };
  const resultOptions = {
    verifyEndpoint: async () => endpoint,
    createClientImpl: () => client,
    fetchMintImpl: async (rpc, address, options) => {
      requested.push({ method: "fetchMint", address, options });
      return { data: mintData };
    },
    findMetadataPdaImpl: async ({ mint }) => {
      requested.push({ method: "findMetadataPda", mint });
      return [METADATA, 255];
    },
    fetchMetadataImpl: async (rpc, address, options) => {
      requested.push({ method: "fetchMetadata", address, options });
      if (metadataError) throw new Error("malformed metadata");
      return { data: metadataData };
    },
    now: () => new Date(CHECKED_AT)
  };
  return { client, requested, resultOptions, wasDisposed: () => disposed };
}

test("requires canonical mint address and checks DevNet identity before mint RPC", async () => {
  const fixture = createFixture();
  await assert.rejects(inspectSolanaDevnetMint("invalid", fixture.resultOptions), /valid 32-byte Solana mint address/);
  await assert.rejects(inspectSolanaDevnetMint(MINT, {
    ...fixture.resultOptions,
    verifyEndpoint: async () => ({ ...identity, genesisHash: "wrong-cluster" })
  }), /did not pass Solana DevNet identity verification/);
  assert.deepEqual(fixture.requested, []);
  assert.equal(fixture.wasDisposed(), false);
});

test("reports a missing mint without inventing asset details", async () => {
  const fixture = createFixture({ mintAccount: null });
  const result = await inspectSolanaDevnetMint(MINT, fixture.resultOptions);
  assert.equal(result.status, "not-found");
  assert.equal(result.mintAddress, MINT);
  assert.equal(result.slot, 987654);
  assert.equal(result.supplyBaseUnits, undefined);
  assert.equal(fixture.wasDisposed(), true);
});

test("rejects unsupported token programs rather than decoding them as Classic SPL", async () => {
  const fixture = createFixture({
    mintAccount: { owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", executable: false, data: ["AQID", "base64"] }
  });
  const result = await inspectSolanaDevnetMint(MINT, fixture.resultOptions);
  assert.equal(result.status, "unsupported-program");
  assert.equal(result.programAddress, "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
  assert.equal(fixture.requested.some((item) => item.method === "fetchMint"), false);
  assert.equal(fixture.wasDisposed(), true);
});

test("reads Classic SPL mint state and verifies Metaplex metadata at finalized commitment", async () => {
  const fixture = createFixture();
  const result = await inspectSolanaDevnetMint(MINT, fixture.resultOptions);
  assert.equal(result.status, "verified");
  assert.equal(result.network, "solana-devnet");
  assert.equal(result.supplyBaseUnits, "123456789");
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
  assert.equal(result.checkedAt, CHECKED_AT);
  assert.equal(result.slot, 987654);
  assert.match(result.explorerUrl, /cluster=devnet$/);
  assert.deepEqual(fixture.requested.filter((item) => item.method === "getAccountInfo").map((item) => item.options.commitment), ["finalized", "finalized"]);
  assert.equal(fixture.requested.some((item) => /sendTransaction|sendRawTransaction|requestAirdrop/.test(item.method)), false);
  assert.equal(fixture.wasDisposed(), true);
});

test("keeps verified mint state distinct from missing or unreadable metadata", async () => {
  const missing = createFixture({ metadataAccount: null });
  const missingResult = await inspectSolanaDevnetMint(MINT, missing.resultOptions);
  assert.equal(missingResult.status, "verified");
  assert.equal(missingResult.metadata.status, "missing");

  const unreadable = createFixture({ metadataError: true });
  const unreadableResult = await inspectSolanaDevnetMint(MINT, unreadable.resultOptions);
  assert.equal(unreadableResult.status, "verified");
  assert.equal(unreadableResult.metadata.status, "unreadable");

  const mismatch = createFixture({ metadataData: { mint: METADATA } });
  const mismatchResult = await inspectSolanaDevnetMint(MINT, mismatch.resultOptions);
  assert.equal(mismatchResult.status, "verified");
  assert.equal(mismatchResult.metadata.status, "mismatch");
});

test("exact token-unit formatting never uses floating-point arithmetic", () => {
  assert.equal(formatSolanaTokenAmount("123456789", 6), "123.456789");
  assert.equal(formatSolanaTokenAmount("100000000", 6), "100");
  assert.equal(formatSolanaTokenAmount("7", 4), "0.0007");
  assert.equal(formatSolanaTokenAmount("42", 0), "42");
  assert.throws(() => formatSolanaTokenAmount("1e6", 6), /base-unit amount/);
  assert.equal(formatSolanaTokenAmount("1", 255), "0." + "0".repeat(254) + "1");
  assert.throws(() => formatSolanaTokenAmount("1", 256), /decimal count/);
});
