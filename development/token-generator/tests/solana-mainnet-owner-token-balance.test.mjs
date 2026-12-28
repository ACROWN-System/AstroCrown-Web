import assert from "node:assert/strict";
import test from "node:test";
import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import {
  inspectSolanaMainnetOwnerTokenBalance
} from "../solana-mainnet-owner-token-balance.mjs";

const WORKSPACE_ID = "abcdefghijklmnopqrstuv";
const OWNER = "11111111111111111111111111111111";
const MINT = "11111111111111111111111111111112";
const ACCOUNT_A = "11111111111111111111111111111113";
const ACCOUNT_B = "11111111111111111111111111111114";
const CHECKED_AT = "2026-12-28T00:00:00.000Z";
const mintInspection = Object.freeze({
  status: "verified",
  network: "solana-mainnet-beta",
  mintAddress: MINT,
  programAddress: TOKEN_PROGRAM_ADDRESS,
  initialized: true,
  decimals: 6
});

function parsedAccount({ address, owner = OWNER, mint = MINT, amount = "0", decimals = 6, state = "initialized", tokenProgram = TOKEN_PROGRAM_ADDRESS, parsedProgram = "spl-token", type = "account", executable = false } = {}) {
  return {
    pubkey: address,
    account: {
      lamports: 2039280n,
      owner: tokenProgram,
      executable,
      data: {
        program: parsedProgram,
        parsed: {
          type,
          info: {
            owner,
            mint,
            tokenAmount: {
              amount,
              decimals,
              uiAmount: 0,
              uiAmountString: "0"
            },
            state
          }
        },
        space: 165n
      },
      rentEpoch: 18446744073709551615n
    }
  };
}

function createFixture({
  value = [
    parsedAccount({ address: ACCOUNT_A, amount: "12345678", state: "initialized" }),
    parsedAccount({ address: ACCOUNT_B, amount: "23456789", state: "frozen" })
  ],
  context = { slot: 987654321n },
  error = null
} = {}) {
  const requested = [];
  let disposed = false;
  const client = {
    async getTokenAccountsByOwner(owner, mint, options) {
      requested.push({ owner, mint, options });
      if (error) throw error;
      return { context, value };
    },
    [Symbol.dispose]() { disposed = true; }
  };
  const resultOptions = {
    workspaceId: WORKSPACE_ID,
    createReadClientImpl: (options) => {
      requested.push({ method: "createReadClient", options });
      return client;
    },
    now: () => new Date(CHECKED_AT)
  };
  return { client, requested, resultOptions, wasDisposed: () => disposed };
}

test("aggregates Mainnet Classic SPL accounts using exact raw integer amounts", async () => {
  const fixture = createFixture();
  const result = await inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions);

  assert.equal(result.status, "verified");
  assert.equal(result.network, "solana-mainnet-beta");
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
  assert.equal(result.slot, "987654321");
  assert.equal(result.checkedAt, CHECKED_AT);
  assert.equal(result.explorerUrl, "https://explorer.solana.com/address/" + OWNER);
  assert.deepEqual(fixture.requested[0], {
    method: "createReadClient",
    options: { workspaceId: WORKSPACE_ID }
  });
  assert.deepEqual(fixture.requested[1], {
    owner: OWNER,
    mint: MINT,
    options: { signal: undefined }
  });
  assert.equal(fixture.wasDisposed(), true);
});

test("reports zero accounts as a verified zero Mainnet balance", async () => {
  const fixture = createFixture({ value: [] });
  const result = await inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions);
  assert.equal(result.status, "zero-balance");
  assert.equal(result.balanceBaseUnits, "0");
  assert.equal(result.balance, "0");
  assert.equal(result.tokenAccountCount, 0);
  assert.equal(result.frozenAccountCount, 0);
  assert.equal(result.tokenAccounts.length, 0);
  assert.equal(fixture.wasDisposed(), true);
});

test("distinguishes an existing zero-amount token account from no token account", async () => {
  const fixture = createFixture({
    value: [parsedAccount({ address: ACCOUNT_A, amount: "0" })]
  });
  const result = await inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions);
  assert.equal(result.status, "zero-balance");
  assert.equal(result.tokenAccountCount, 1);
  assert.equal(result.tokenAccounts[0].amountBaseUnits, "0");
});

test("validates public owner, verified Mainnet mint and Account workspace before any read", async (t) => {
  await t.test("rejects invalid owner address", async () => {
    const fixture = createFixture();
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance("2".repeat(32), mintInspection, fixture.resultOptions),
      /valid 32-byte Solana owner address/
    );
    assert.deepEqual(fixture.requested, []);
  });
  await t.test("rejects an unverified or different-network mint", async () => {
    const fixture = createFixture();
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, { ...mintInspection, network: "solana-devnet" }, fixture.resultOptions),
      /verify a Classic SPL mint on Solana Mainnet Beta/
    );
    assert.deepEqual(fixture.requested, []);
  });
  await t.test("rejects non-Classic program", async () => {
    const fixture = createFixture();
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, { ...mintInspection, programAddress: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" }, fixture.resultOptions),
      /verify a Classic SPL mint on Solana Mainnet Beta/
    );
    assert.deepEqual(fixture.requested, []);
  });
  await t.test("requires current Account workspace", async () => {
    const fixture = createFixture();
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, { ...fixture.resultOptions, workspaceId: undefined }),
      /Account workspace is required/
    );
    assert.deepEqual(fixture.requested, []);
  });
});

test("rejects owner or mint mismatches instead of silently omitting an account", async (t) => {
  for (const overrides of [
    { owner: ACCOUNT_A },
    { mint: ACCOUNT_A }
  ]) {
    await t.test(JSON.stringify(overrides), async () => {
      const fixture = createFixture({
        value: [parsedAccount({ address: ACCOUNT_A, ...overrides })]
      });
      await assert.rejects(
        inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
        /owner or mint did not match/
      );
      assert.equal(fixture.wasDisposed(), true);
    });
  }
});

test("rejects malformed, unparsed or non-Classic returned token accounts", async (t) => {
  const cases = [
    [null, /invalid public key/],
    [{ address: ACCOUNT_A, tokenProgram: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" }, /not owned by the Classic SPL Token Program/],
    [{ address: ACCOUNT_A, parsedProgram: "spl-token-2022" }, /did not return a parsed Classic SPL token account/],
    [{ address: ACCOUNT_A, type: "mint" }, /did not return a parsed Classic SPL token account/],
    [{ address: ACCOUNT_A, executable: true }, /not owned by the Classic SPL Token Program/],
    [{ address: ACCOUNT_A, decimals: 5 }, /invalid token amount or decimals/],
    [{ address: ACCOUNT_A, amount: "1e6" }, /invalid token amount or decimals/],
    [{ address: ACCOUNT_A, state: "uninitialized" }, /unsupported state/]
  ];
  for (const [record, expected] of cases) {
    await t.test(String(expected), async () => {
      const fixture = createFixture({
        value: [record === null ? null : parsedAccount(record)]
      });
      await assert.rejects(
        inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
        expected
      );
      assert.equal(fixture.wasDisposed(), true);
    });
  }
});

test("rejects duplicate token-account records and individual amounts beyond SPL u64", async (t) => {
  await t.test("duplicate account address", async () => {
    const record = parsedAccount({ address: ACCOUNT_A, amount: "1" });
    const fixture = createFixture({ value: [record, record] });
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
      /duplicate token-account address/
    );
  });
  await t.test("amount above u64", async () => {
    const fixture = createFixture({
      value: [parsedAccount({ address: ACCOUNT_A, amount: "18446744073709551616" })]
    });
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
      /exceeds the SPL u64 limit/
    );
  });
  await t.test("aggregate above u64 across individually valid accounts", async () => {
    const fixture = createFixture({
      value: [
        parsedAccount({ address: ACCOUNT_A, amount: "10000000000000000000" }),
        parsedAccount({ address: ACCOUNT_B, amount: "10000000000000000000" })
      ]
    });
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
      /aggregated Mainnet token balance exceeds the SPL u64 supply limit/
    );
  });
});

test("withholds over-limit or invalid RPC result sets instead of returning partial totals", async (t) => {
  await t.test("more than 1,024 accounts", async () => {
    const value = Array.from({ length: 1025 }, (_, index) =>
      parsedAccount({ address: ACCOUNT_A, amount: "1" })
    );
    const fixture = createFixture({ value });
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
      /more than 1,024 Mainnet token accounts/
    );
  });
  await t.test("invalid result shape", async () => {
    const fixture = createFixture({ value: null });
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
      /invalid token-account response/
    );
  });
  await t.test("missing/invalid context slot", async () => {
    const fixture = createFixture({ value: [], context: { slot: -1 } });
    await assert.rejects(
      inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
      /invalid context slot/
    );
  });
});

test("does not display a partial balance when the Mainnet RPC read fails", async () => {
  const fixture = createFixture({ error: new Error("provider unavailable") });
  await assert.rejects(
    inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, fixture.resultOptions),
    /provider unavailable/
  );
  assert.equal(fixture.wasDisposed(), true);
});

test("propagates caller cancellation to the read and disposes the client", async () => {
  const controller = new AbortController();
  const fixture = createFixture();
  fixture.client.getTokenAccountsByOwner = async (owner, mint, options) => {
    assert.equal(options.signal, controller.signal);
    controller.abort();
    throw new Error("cancelled");
  };
  await assert.rejects(
    inspectSolanaMainnetOwnerTokenBalance(OWNER, mintInspection, {
      ...fixture.resultOptions,
      signal: controller.signal
    }),
    /cancelled/
  );
  assert.equal(fixture.wasDisposed(), true);
});
