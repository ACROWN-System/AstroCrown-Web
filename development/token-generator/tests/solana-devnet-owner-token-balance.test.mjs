import assert from "node:assert/strict";
import test from "node:test";
import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import {
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_RPC_URL
} from "../solana-devnet-rpc.mjs";
import { inspectSolanaDevnetOwnerTokenBalance } from "../solana-devnet-owner-token-balance.mjs";

const OWNER = "11111111111111111111111111111112";
const MINT = "11111111111111111111111111111111";
const ACCOUNT_A = "11111111111111111111111111111113";
const ACCOUNT_B = "11111111111111111111111111111114";
const CHECKED_AT = "2026-12-28T02:00:00.000Z";
const mintInspection = Object.freeze({
  status: "verified",
  network: "solana-devnet",
  mintAddress: MINT,
  programAddress: TOKEN_PROGRAM_ADDRESS,
  initialized: true,
  supplyBaseUnits: "1", // Deliberately stale lower snapshot: owner balance must not be bounded by prior supply.
  decimals: 6
});
const identity = {
  verified: true,
  network: "solana-devnet",
  endpoint: SOLANA_DEVNET_RPC_URL,
  genesisHash: SOLANA_DEVNET_GENESIS_HASH
};

function tokenAccount(pubkey, {
  owner = OWNER,
  mint = MINT,
  amount = "0",
  decimals = 6,
  state = "initialized",
  program = "spl-token",
  programOwner = TOKEN_PROGRAM_ADDRESS,
  parsedType = "account"
} = {}) {
  return {
    pubkey,
    account: {
      owner: programOwner,
      executable: false,
      data: {
        program,
        parsed: {
          type: parsedType,
          info: {
            mint,
            owner,
            state,
            tokenAmount: {
              amount,
              decimals,
              uiAmount: 999999999.99,
              uiAmountString: "untrusted float fixture"
            }
          }
        },
        space: 165
      }
    }
  };
}

function createFixture({ value = [], contextSlot = 123456, endpoint = identity, error = null } = {}) {
  const calls = [];
  let disposed = false;
  const client = {
    rpc: {
      getTokenAccountsByOwner(owner, filter, config) {
        calls.push({ method: "getTokenAccountsByOwner", owner, filter, config });
        return {
          async send() {
            if (error) throw error;
            return { context: { slot: contextSlot }, value };
          }
        };
      }
    },
    [Symbol.dispose]() { disposed = true; }
  };
  return {
    calls,
    wasDisposed: () => disposed,
    options: {
      verifyEndpoint: async () => endpoint,
      createClientImpl: () => client,
      now: () => new Date(CHECKED_AT)
    }
  };
}

test("aggregates multiple Classic SPL token accounts using exact raw integer amounts", async () => {
  const fixture = createFixture({
    value: [
      tokenAccount(ACCOUNT_A, { amount: "12345678" }),
      tokenAccount(ACCOUNT_B, { amount: "23456789", state: "frozen" })
    ]
  });
  const result = await inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options);
  assert.equal(result.status, "verified");
  assert.equal(result.ownerAddress, OWNER);
  assert.equal(result.mintAddress, MINT);
  assert.equal(result.balanceBaseUnits, "35802467");
  assert.equal(result.balance, "35.802467");
  assert.equal(result.decimals, 6);
  assert.equal(result.tokenAccountCount, 2);
  assert.equal(result.frozenAccountCount, 1);
  assert.deepEqual(result.tokenAccounts, [
    { address: ACCOUNT_A, amountBaseUnits: "12345678", amount: "12.345678", state: "initialized" },
    { address: ACCOUNT_B, amountBaseUnits: "23456789", amount: "23.456789", state: "frozen" }
  ]);
  assert.equal(result.slot, "123456");
  assert.equal(result.checkedAt, CHECKED_AT);
  assert.match(result.explorerUrl, /cluster=devnet$/);
  assert.deepEqual(fixture.calls, [{
    method: "getTokenAccountsByOwner",
    owner: OWNER,
    filter: { mint: MINT },
    config: { encoding: "jsonParsed", commitment: "finalized" }
  }]);
  assert.equal(fixture.wasDisposed(), true);
});

test("reports zero accounts as a verified zero balance", async () => {
  const fixture = createFixture({ value: [] });
  const result = await inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options);
  assert.equal(result.status, "zero-balance");
  assert.equal(result.balanceBaseUnits, "0");
  assert.equal(result.balance, "0");
  assert.equal(result.tokenAccountCount, 0);
  assert.deepEqual(result.tokenAccounts, []);
  assert.equal(fixture.wasDisposed(), true);
});

test("distinguishes an existing zero-amount token account from no token account", async () => {
  const fixture = createFixture({ value: [tokenAccount(ACCOUNT_A, { amount: "0" })] });
  const result = await inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options);
  assert.equal(result.status, "zero-balance");
  assert.equal(result.balance, "0");
  assert.equal(result.tokenAccountCount, 1);
});

test("validates owner and requires a previously verified DevNet mint before any RPC", async () => {
  const fixture = createFixture();
  await assert.rejects(
    inspectSolanaDevnetOwnerTokenBalance("not-an-owner", mintInspection, fixture.options),
    /valid 32-byte Solana owner address/
  );
  await assert.rejects(
    inspectSolanaDevnetOwnerTokenBalance(OWNER, { ...mintInspection, status: "not-found" }, fixture.options),
    /Inspect and verify a Classic SPL mint/
  );
  await assert.rejects(
    inspectSolanaDevnetOwnerTokenBalance(OWNER, { ...mintInspection, decimals: 256 }, fixture.options),
    /Inspect and verify a Classic SPL mint/
  );
  await assert.rejects(
    inspectSolanaDevnetOwnerTokenBalance(OWNER, { ...mintInspection, programAddress: ACCOUNT_B }, fixture.options),
    /Inspect and verify a Classic SPL mint/
  );
  await assert.rejects(
    inspectSolanaDevnetOwnerTokenBalance(OWNER, { ...mintInspection, initialized: false }, fixture.options),
    /Inspect and verify a Classic SPL mint/
  );
  assert.equal(
    await inspectSolanaDevnetOwnerTokenBalance(OWNER, { ...mintInspection, supplyBaseUnits: "18446744073709551616" }, fixture.options).then(result => result.status),
    "zero-balance",
    "the balance lookup does not rely on a stale or unused cached mint-supply value"
  );
  assert.deepEqual(fixture.calls, []);
  assert.equal(fixture.wasDisposed(), false);
});

test("checks fixed DevNet identity before creating a client or querying balances", async () => {
  const fixture = createFixture({ endpoint: { ...identity, genesisHash: "wrong-cluster" } });
  await assert.rejects(
    inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options),
    /did not pass Solana DevNet identity verification/
  );
  assert.deepEqual(fixture.calls, []);
  assert.equal(fixture.wasDisposed(), false);
});

test("rejects owner or mint mismatches instead of silently omitting an account", async (t) => {
  for (const [name, account, expected] of [
    ["wrong owner", tokenAccount(ACCOUNT_A, { owner: ACCOUNT_B }), /owner or mint did not match/],
    ["wrong mint", tokenAccount(ACCOUNT_A, { mint: ACCOUNT_B }), /owner or mint did not match/]
  ]) {
    await t.test(name, async () => {
      const fixture = createFixture({ value: [account] });
      await assert.rejects(
        inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options),
        expected
      );
      assert.equal(fixture.wasDisposed(), true);
    });
  }
});

test("rejects malformed or unsupported parsed token-account responses", async (t) => {
  const cases = [
    ["base64 fallback", { ...tokenAccount(ACCOUNT_A), account: { ...tokenAccount(ACCOUNT_A).account, data: ["AQID", "base64"] } }, /did not return a parsed Classic SPL token account/],
    ["wrong token program parser", tokenAccount(ACCOUNT_A, { program: "spl-token-2022" }), /did not return a parsed Classic SPL token account/],
    ["wrong token program owner", tokenAccount(ACCOUNT_A, { programOwner: ACCOUNT_B }), /not owned by the Classic SPL Token Program/],
    ["wrong parsed type", tokenAccount(ACCOUNT_A, { parsedType: "mint" }), /did not return a parsed Classic SPL token account/],
    ["invalid amount characters", tokenAccount(ACCOUNT_A, { amount: "1.2" }), /invalid token amount or decimals/],
    ["invalid amount width", tokenAccount(ACCOUNT_A, { amount: "1".repeat(21) }), /invalid token amount or decimals/],
    ["wrong decimals", tokenAccount(ACCOUNT_A, { amount: "1", decimals: 9 }), /invalid token amount or decimals/],
    ["unsupported account state", tokenAccount(ACCOUNT_A, { state: "uninitialized" }), /unsupported state/],
    ["invalid token account address", tokenAccount("not-an-account"), /invalid public key/]
  ];
  for (const [name, account, expected] of cases) {
    await t.test(name, async () => {
      const fixture = createFixture({ value: [account] });
      await assert.rejects(
        inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options),
        expected
      );
      assert.equal(fixture.wasDisposed(), true);
    });
  }
});

test("rejects duplicate account records and balances greater than verified mint supply", async (t) => {
  await t.test("duplicate public key", async () => {
    const duplicate = tokenAccount(ACCOUNT_A, { amount: "1" });
    const fixture = createFixture({ value: [duplicate, duplicate] });
    await assert.rejects(
      inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options),
      /duplicate token-account address/
    );
  });
  await t.test("balance exceeds mint supply", async () => {
    const fixture = createFixture({ value: [tokenAccount(ACCOUNT_A, { amount: "1000000001" })] });
    await assert.rejects(
      inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options),
      /exceeds the verified mint supply/
    );
  });
});

test("does not display a partial balance when RPC fails or the response is malformed", async (t) => {
  await t.test("RPC rejection", async () => {
    const fixture = createFixture({ error: new Error("RPC unavailable") });
    await assert.rejects(
      inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options),
      /RPC unavailable/
    );
    assert.equal(fixture.wasDisposed(), true);
  });
  await t.test("non-array response", async () => {
    const fixture = createFixture({ value: null });
    await assert.rejects(
      inspectSolanaDevnetOwnerTokenBalance(OWNER, mintInspection, fixture.options),
      /invalid token-account response/
    );
    assert.equal(fixture.wasDisposed(), true);
  });
});
