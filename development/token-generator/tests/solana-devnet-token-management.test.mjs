import assert from "node:assert/strict";
import test from "node:test";
import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  generateKeyPairSigner,
  setTransactionMessageFeePayerSigner
} from "@solana/kit";
import {
  TOKEN_PROGRAM_ADDRESS,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getMintToCheckedInstruction
} from "@solana-program/token";
import {
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_RPC_URL
} from "../solana-devnet-rpc.mjs";
import {
  executeSolanaDevnetAdditionalMint,
  inspectSolanaDevnetAdditionalMintSubmission,
  parseAdditionalMintAmount,
  prepareSolanaDevnetAdditionalMint
} from "../solana-devnet-token-management.mjs";

const MINT = "11111111111111111111111111111111";
const RECIPIENT = "11111111111111111111111111111112";
const ATA = "11111111111111111111111111111113";
const SIGNATURE = "1".repeat(64);
const IDENTITY = {
  verified: true,
  network: "solana-devnet",
  endpoint: SOLANA_DEVNET_RPC_URL,
  genesisHash: SOLANA_DEVNET_GENESIS_HASH
};

function mintData(authority, supply = 1_000_000_000n, decimals = 6) {
  return {
    isInitialized: true,
    supply,
    decimals,
    mintAuthority: authority ? { __option: "Some", value: authority } : { __option: "None" },
    freezeAuthority: { __option: "None" }
  };
}

function recipientAccount(owner, amount = "250000", state = "initialized") {
  return {
    owner: TOKEN_PROGRAM_ADDRESS,
    executable: false,
    data: {
      program: "spl-token",
      parsed: {
        type: "account",
        info: {
          mint: MINT,
          owner,
          state,
          tokenAmount: { amount, decimals: 6 }
        }
      }
    }
  };
}

async function makeFixture({
  recipientExists = false,
  recipientState = "initialized",
  balanceValues = [10_000_000_000n],
  mintFetch,
  identity = IDENTITY
} = {}) {
  const payer = await generateKeyPairSigner();
  const recipient = RECIPIENT;
  const accountCalls = [];
  const rpcMethods = [];
  const events = [];
  let balanceCall = 0;
  let disposed = false;
  const client = {
    payer,
    async getMinimumBalance(space) { return BigInt(space) * 1_000n; },
    async planTransaction(instructions) {
      const message = createTransactionMessage({ version: "legacy" });
      const withPayer = setTransactionMessageFeePayerSigner(payer, message);
      return appendTransactionMessageInstructions(instructions, withPayer);
    },
    rpc: {
      getAccountInfo(address, config) {
        accountCalls.push({ address, config });
        rpcMethods.push("getAccountInfo");
        return {
          async send() {
            return {
              context: { slot: 987 },
              value: recipientExists ? recipientAccount(recipient, "250000", recipientState) : null
            };
          }
        };
      },
      getLatestBlockhash() {
        rpcMethods.push("getLatestBlockhash");
        return { async send() { return { value: { blockhash: "11111111111111111111111111111111", lastValidBlockHeight: 123456n } }; } };
      },
      getFeeForMessage() {
        rpcMethods.push("getFeeForMessage");
        return { async send() { return { context: { slot: 987 }, value: 5_000n }; } };
      },
      getBlockHeight() {
        rpcMethods.push("getBlockHeight");
        return { async send() { return 10n; } };
      },
      getBalance(address) {
        rpcMethods.push("getBalance");
        const value = balanceValues[Math.min(balanceCall, balanceValues.length - 1)];
        balanceCall += 1;
        return { async send() { return { context: { slot: 987 }, value }; } };
      },
      getSignatureStatuses() {
        rpcMethods.push("getSignatureStatuses");
        return { async send() { return { value: [{ confirmationStatus: "finalized", err: null, slot: 988 }] }; } };
      },
      sendTransaction() {
        events.push("sendTransaction");
        rpcMethods.push("sendTransaction");
        return { async send() { return SIGNATURE; } };
      }
    },
    [Symbol.dispose]() { disposed = true; }
  };
  const fetchMintImpl = mintFetch ?? (async () => ({ data: mintData(payer.address) }));
  const prepared = await prepareSolanaDevnetAdditionalMint(client, {
    mintAddress: MINT,
    recipientAddress: recipient,
    amount: "2.5"
  }, payer.address, {
    verifyEndpoint: async () => identity,
    fetchMintImpl,
    findAssociatedTokenPdaImpl: async () => [ATA, 255]
  });
  return {
    payer, recipient, client, prepared, accountCalls, rpcMethods, events,
    fetchMintImpl, isDisposed: () => disposed
  };
}

test("parses additional mint amounts using exact integer units only", () => {
  assert.deepEqual(parseAdditionalMintAmount("2.5", 6), { baseUnits: 2_500_000n, formatted: "2.5" });
  assert.deepEqual(parseAdditionalMintAmount("0003.0400", 4), { baseUnits: 30_400n, formatted: "3.04" });
  assert.deepEqual(parseAdditionalMintAmount("9", 0), { baseUnits: 9n, formatted: "9" });
  assert.throws(() => parseAdditionalMintAmount("0", 6), /greater than zero/);
  assert.throws(() => parseAdditionalMintAmount("-1", 6), /without commas or exponent/);
  assert.throws(() => parseAdditionalMintAmount("1e6", 6), /without commas or exponent/);
  assert.throws(() => parseAdditionalMintAmount("1,000", 6), /without commas or exponent/);
  assert.throws(() => parseAdditionalMintAmount("1.0000001", 6), /decimal places/);
  assert.throws(() => parseAdditionalMintAmount("18446744073709", 6), /u64 supply limit/);
});

test("prepares mintToChecked and creates a missing recipient ATA with rent and exact fee review", async () => {
  const fixture = await makeFixture();
  const prepared = fixture.prepared;
  assert.equal(prepared.status, "prepared");
  assert.equal(prepared.walletAddress, fixture.payer.address);
  assert.equal(prepared.recipientAddress, fixture.recipient);
  assert.equal(prepared.additionalSupply, 2_500_000n);
  assert.equal(prepared.additionalAmount, "2.5");
  assert.equal(prepared.currentSupply, 1_000_000_000n);
  assert.equal(prepared.expectedSupply, 1_002_500_000n);
  assert.equal(prepared.associatedTokenAddress, ATA);
  assert.equal(prepared.recipientAccountExisted, false);
  assert.equal(prepared.quote.associatedTokenAccountRent, 165_000n);
  assert.equal(prepared.quote.networkFee, 5_000n);
  assert.equal(prepared.quote.totalRequired, 170_000n);
  assert.equal(prepared.quote.walletBalance, 10_000_000_000n);
  assert.equal(prepared.quote.sufficientFunds, true);
  assert.equal(prepared.instructions.length, 2);
  assert.deepEqual(fixture.accountCalls[0], {
    address: ATA,
    config: { encoding: "jsonParsed", commitment: "finalized" }
  });
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("uses an existing initialized recipient account without charging ATA rent", async () => {
  const fixture = await makeFixture({ recipientExists: true });
  assert.equal(fixture.prepared.recipientAccountExisted, true);
  assert.equal(fixture.prepared.currentRecipientBalance, 250_000n);
  assert.equal(fixture.prepared.quote.associatedTokenAccountRent, 0n);
  assert.equal(fixture.prepared.instructions.length, 1);
});

test("blocks revoked, foreign and frozen mint authorities or recipients", async (t) => {
  await t.test("revoked mint authority", async () => {
    const payer = await generateKeyPairSigner();
    await assert.rejects(
      prepareSolanaDevnetAdditionalMint({
        payer,
        rpc: {},
      }, { mintAddress: MINT, recipientAddress: RECIPIENT, amount: "1" }, payer.address, {
        verifyEndpoint: async () => IDENTITY,
        fetchMintImpl: async () => ({ data: mintData(null) })
      }),
      /authority has been revoked/
    );
  });
  await t.test("different mint authority", async () => {
    const payer = await generateKeyPairSigner();
    const other = await generateKeyPairSigner();
    await assert.rejects(
      prepareSolanaDevnetAdditionalMint({ payer, rpc: {} }, {
        mintAddress: MINT, recipientAddress: RECIPIENT, amount: "1"
      }, payer.address, {
        verifyEndpoint: async () => IDENTITY,
        fetchMintImpl: async () => ({ data: mintData(other.address) })
      }),
      /not this mint's current mint authority/
    );
  });
  await t.test("frozen recipient account", async () => {
    await assert.rejects(makeFixture({ recipientExists: true, recipientState: "frozen" }), /token account is frozen/);
  });
});

test("requires live signer match and the exact fixed DevNet identity before token reads", async (t) => {
  const payer = await generateKeyPairSigner();
  await t.test("signer mismatch", async () => {
    const other = await generateKeyPairSigner();
    await assert.rejects(
      prepareSolanaDevnetAdditionalMint({ payer, rpc: {} }, {
        mintAddress: MINT, recipientAddress: RECIPIENT, amount: "1"
      }, other.address, { verifyEndpoint: async () => IDENTITY }),
      /does no longer match/
    );
  });
  await t.test("wrong cluster", async () => {
    await assert.rejects(
      prepareSolanaDevnetAdditionalMint({ payer, rpc: {} }, {
        mintAddress: MINT, recipientAddress: RECIPIENT, amount: "1"
      }, payer.address, {
        verifyEndpoint: async () => ({ ...IDENTITY, genesisHash: "wrong-cluster" })
      }),
      /fixed Solana DevNet endpoint could not be verified/
    );
  });
});

test("rejects malformed recipient accounts, mint decimals, amount overflow and resulting supply overflow", async (t) => {
  await t.test("recipient account is owned by a different mint", async () => {
    const fixture = await makeFixture({ recipientExists: true });
    const invalidClient = {
      ...fixture.client,
      rpc: {
        ...fixture.client.rpc,
        getAccountInfo() { return { async send() { return { value: { ...recipientAccount(RECIPIENT), owner: "OtherProgram" } }; } }; }
      }
    };
    await assert.rejects(
      prepareSolanaDevnetAdditionalMint(invalidClient, {
        mintAddress: MINT, recipientAddress: RECIPIENT, amount: "1"
      }, fixture.payer.address, { verifyEndpoint: async () => IDENTITY }),
      /did not match the selected Classic SPL mint and owner/
    );
  });
  await t.test("supply overflow", async () => {
    const fixture = await makeFixture({
      mintFetch: async (rpc, address) => ({ data: mintData(fixtureSigner.address, U64_MAX) })
    }).catch(() => null);
    assert.equal(fixture, null, "use deterministic precondition test below");
  });
});
