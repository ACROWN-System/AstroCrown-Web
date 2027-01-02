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
  matchesFinalizedAdditionalMintInstruction,
  parseAdditionalMintAmount,
  prepareSolanaDevnetAdditionalMint,
  validateAdditionalMintRecoveryRecord
} from "../solana-devnet-token-management.mjs";

const MINT = "11111111111111111111111111111111";
const RECIPIENT = "11111111111111111111111111111112";
const ATA = "11111111111111111111111111111113";
const SIGNATURE = "1".repeat(64);
const U64_MAX = (1n << 64n) - 1n;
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

function recipientAccount(owner, {
  amount = "250000",
  state = "initialized",
  mint = MINT,
  programOwner = TOKEN_PROGRAM_ADDRESS,
  program = "spl-token",
  parsedType = "account",
  decimals = 6
} = {}) {
  return {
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
          tokenAmount: { amount, decimals }
        }
      }
    }
  };
}

async function makeFixture(options = {}) {
  const payer = await generateKeyPairSigner();
  const recipient = options.recipientAddress ?? RECIPIENT;
  const accountCalls = [];
  const rpcMethods = [];
  const events = [];
  let balanceCall = 0;
  let signatureStatus = { confirmationStatus: "finalized", err: null, slot: 988 };
  const balanceValues = options.balanceValues ?? [10_000_000_000n, 10_000_000_000n];
  let accountValue = options.accountValue === undefined
    ? (options.recipientExists ? recipientAccount(recipient, { state: options.recipientState ?? "initialized" }) : null)
    : options.accountValue;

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
            return { context: { slot: 987 }, value: accountValue };
          }
        };
      },
      getLatestBlockhash() {
        rpcMethods.push("getLatestBlockhash");
        return {
          async send() {
            return {
              value: {
                blockhash: "11111111111111111111111111111111",
                lastValidBlockHeight: 123456n
              }
            };
          }
        };
      },
      getFeeForMessage() {
        rpcMethods.push("getFeeForMessage");
        return { async send() { return { context: { slot: 987 }, value: 5_000n }; } };
      },
      getBlockHeight() {
        rpcMethods.push("getBlockHeight");
        return { async send() { return 10n; } };
      },
      getBalance() {
        rpcMethods.push("getBalance");
        const value = balanceValues[Math.min(balanceCall, balanceValues.length - 1)];
        balanceCall += 1;
        return { async send() { return { context: { slot: 987 }, value }; } };
      },
      getSignatureStatuses() {
        rpcMethods.push("getSignatureStatuses");
        return { async send() { return { value: [signatureStatus] }; } };
      },
      sendTransaction() {
        events.push("sendTransaction");
        rpcMethods.push("sendTransaction");
        return { async send() { return SIGNATURE; } };
      }
    }
  };

  const defaultMintData = mintData(
    options.mintAuthority === undefined ? payer.address : options.mintAuthority,
    options.mintSupply ?? 1_000_000_000n,
    options.decimals ?? 6
  );
  const fetchMintImpl = options.fetchMintImpl ?? (async () => ({ data: defaultMintData }));
  const prepared = await prepareSolanaDevnetAdditionalMint(client, {
    mintAddress: MINT,
    recipientAddress: recipient,
    amount: options.amount ?? "2.5"
  }, payer.address, {
    verifyEndpoint: async () => options.identity ?? IDENTITY,
    fetchMintImpl,
    findAssociatedTokenPdaImpl: async () => [ATA, 255]
  });

  return {
    payer,
    recipient,
    client,
    prepared,
    accountCalls,
    rpcMethods,
    events,
    fetchMintImpl,
    getAccountValue: () => accountValue,
    setAccountValue: (value) => { accountValue = value; },
    setSignatureStatus: (value) => { signatureStatus = value; }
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
  assert.throws(() => parseAdditionalMintAmount("18446744073710", 6), /u64 supply limit/);
});

test("matches the real Solana jsonParsed MintToChecked mintAuthority field", () => {
  const expected = {
    mintAddress: MINT,
    associatedTokenAddress: ATA,
    walletAddress: RECIPIENT,
    additionalSupply: 2_500_000n,
    decimals: 6
  };
  const instruction = {
    program: "spl-token",
    parsed: {
      type: "mintToChecked",
      info: {
        mint: MINT,
        account: ATA,
        mintAuthority: RECIPIENT,
        amount: "2500000",
        decimals: 6
      }
    }
  };
  assert.equal(matchesFinalizedAdditionalMintInstruction([instruction], expected), true);
  assert.equal(matchesFinalizedAdditionalMintInstruction([
    { ...instruction, parsed: { ...instruction.parsed, info: { ...instruction.parsed.info, mintAuthority: ATA } } }
  ], expected), false);
  assert.equal(matchesFinalizedAdditionalMintInstruction([
    { ...instruction, parsed: { ...instruction.parsed, info: { ...instruction.parsed.info, mint: RECIPIENT } } }
  ], expected), false);
  assert.equal(matchesFinalizedAdditionalMintInstruction([
    { ...instruction, parsed: { ...instruction.parsed, info: { ...instruction.parsed.info, amount: "2500001" } } }
  ], expected), false);
  assert.equal(matchesFinalizedAdditionalMintInstruction([
    { ...instruction, parsed: { ...instruction.parsed, info: { ...instruction.parsed.info, decimals: 9 } } }
  ], expected), false);
});

test("prepares MintToChecked and creates a missing recipient ATA with rent and exact fee review", async () => {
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
    await assert.rejects(makeFixture({ mintAuthority: null }), /authority has been revoked/);
  });
  await t.test("different mint authority", async () => {
    const other = await generateKeyPairSigner();
    await assert.rejects(makeFixture({ mintAuthority: other.address }), /not this mint's current mint authority/);
  });
  await t.test("frozen recipient account", async () => {
    await assert.rejects(makeFixture({ recipientExists: true, recipientState: "frozen" }), /token account is frozen/);
  });
});

test("requires live signer match and exact fixed DevNet identity before token reads", async (t) => {
  await t.test("signer mismatch", async () => {
    const payer = await generateKeyPairSigner();
    const other = await generateKeyPairSigner();
    await assert.rejects(
      prepareSolanaDevnetAdditionalMint({ payer, rpc: {} }, {
        mintAddress: MINT, recipientAddress: RECIPIENT, amount: "1"
      }, other.address, { verifyEndpoint: async () => IDENTITY }),
      /no longer matches the live Wallet Standard account/
    );
  });
  await t.test("wrong cluster", async () => {
    await assert.rejects(
      makeFixture({ identity: { ...IDENTITY, genesisHash: "wrong-cluster" } }),
      /fixed Solana DevNet endpoint could not be verified/
    );
  });
});

test("rejects malformed recipient accounts and amount or supply overflow", async (t) => {
  await t.test("wrong SPL program owner", async () => {
    await assert.rejects(
      makeFixture({
        recipientExists: true,
        accountValue: {
          ...recipientAccount(RECIPIENT),
          owner: "OtherProgram"
        }
      }),
      /did not match the selected Classic SPL mint and owner/
    );
  });
  await t.test("wrong mint in recipient ATA", async () => {
    await assert.rejects(
      makeFixture({
        recipientExists: true,
        accountValue: recipientAccount(RECIPIENT, { mint: RECIPIENT })
      }),
      /did not match the selected Classic SPL mint and owner/
    );
  });
  await t.test("resulting supply exceeds u64", async () => {
    await assert.rejects(
      makeFixture({ mintSupply: U64_MAX }),
      /resulting mint supply would exceed the SPL u64 limit/
    );
  });
  await t.test("mint supply outside u64", async () => {
    await assert.rejects(
      makeFixture({ mintSupply: U64_MAX + 1n, amount: "1" }),
      /current mint supply is outside the SPL u64 range/
    );
  });
  await t.test("more decimal places than the mint supports", async () => {
    await assert.rejects(makeFixture({ amount: "1.0000001" }), /decimal places/);
  });
});

test("prepares without signing and exposes insufficient balance as a disabled quote", async () => {
  const fixture = await makeFixture({ balanceValues: [1n] });
  assert.equal(fixture.prepared.status, "prepared");
  assert.equal(fixture.prepared.quote.sufficientFunds, false);
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
  assert.equal(fixture.events.length, 0);
});

test("final minting requires a persisted recovery record before the RPC submission", async () => {
  const fixture = await makeFixture();
  const events = fixture.events;
  let savedRecord = null;
  let signCalls = 0;
  const fetchMints = [
    { data: mintData(fixture.payer.address, fixture.prepared.currentSupply) },
    { data: mintData(fixture.payer.address, fixture.prepared.expectedSupply) }
  ];
  let fetchIndex = 0;
  const result = await executeSolanaDevnetAdditionalMint(fixture.prepared, {
    verifyEndpoint: async () => IDENTITY,
    fetchMintImpl: async () => fetchMints[Math.min(fetchIndex++, 1)],
    getFinalizedMintInstructionImpl: async () => ({ verified: true }),
    fetchTokenImpl: async () => ({ data: { mint: MINT, owner: RECIPIENT, amount: 2_500_000n } }),
    signTransactionMessageWithSignersImpl: async () => {
      signCalls += 1;
      return { syntheticSignedTransaction: true };
    },
    getSignatureFromTransactionImpl: () => SIGNATURE,
    getBase64EncodedWireTransactionImpl: () => "synthetic-base64-transaction",
    onSigned(record) {
      events.push("persistRecovery");
      savedRecord = record;
      return true;
    },
    isAuthorized({ requireRecoveryRecord = false, record } = {}) {
      if (!requireRecoveryRecord) return true;
      return Boolean(savedRecord && JSON.stringify(savedRecord) === JSON.stringify(record));
    }
  });
  assert.equal(result.status, "verified");
  assert.equal(result.signature, SIGNATURE);
  assert.equal(result.additionalSupply, "2500000");
  assert.equal(result.finalSupply, "1002500000");
  assert.equal(signCalls, 1);
  assert.ok(events.indexOf("persistRecovery") >= 0);
  assert.ok(events.indexOf("persistRecovery") < events.indexOf("sendTransaction"));
  assert.equal(savedRecord.action, "mint-additional-supply");
  assert.equal(savedRecord.mintAddress, MINT);
  assert.equal(savedRecord.recipientAddress, RECIPIENT);
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), true);
});

test("does not broadcast if the recovery record cannot be saved", async () => {
  const fixture = await makeFixture();
  let signCalls = 0;
  const result = await executeSolanaDevnetAdditionalMint(fixture.prepared, {
    verifyEndpoint: async () => IDENTITY,
    fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply) }),
    signTransactionMessageWithSignersImpl: async () => {
      signCalls += 1;
      return { syntheticSignedTransaction: true };
    },
    getSignatureFromTransactionImpl: () => SIGNATURE,
    onSigned() { return false; },
    isAuthorized() { return true; }
  });
  assert.equal(result.status, "signed-not-submitted");
  assert.equal(result.reason, "recovery-record-not-saved");
  assert.equal(signCalls, 1);
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("marks a signed transaction as not-submitted when the initial recovery write fails before broadcast", async () => {
  const fixture = await makeFixture();
  let marker = null;
  const result = await executeSolanaDevnetAdditionalMint(fixture.prepared, {
    verifyEndpoint: async () => IDENTITY,
    fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply) }),
    signTransactionMessageWithSignersImpl: async () => ({ syntheticSignedTransaction: true }),
    getSignatureFromTransactionImpl: () => SIGNATURE,
    onSigned() { return false; },
    onNotSubmitted(record) { marker = record; return true; },
    isAuthorized() { return true; }
  });
  assert.equal(result.status, "not-submitted");
  assert.equal(marker.submissionDisposition, "not-submitted");
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("marks a signed transaction as known-not-submitted when the live session changes before broadcast", async () => {
  const fixture = await makeFixture();
  let savedRecord = null;
  const result = await executeSolanaDevnetAdditionalMint(fixture.prepared, {
    verifyEndpoint: async () => IDENTITY,
    fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply) }),
    signTransactionMessageWithSignersImpl: async () => ({ syntheticSignedTransaction: true }),
    getSignatureFromTransactionImpl: () => SIGNATURE,
    onSigned(record) { savedRecord = record; return true; },
    onNotSubmitted(record) { savedRecord = record; return true; },
    isAuthorized({ requireRecoveryRecord = false } = {}) {
      return requireRecoveryRecord ? false : true;
    }
  });
  assert.equal(result.status, "not-submitted");
  assert.equal(savedRecord.submissionDisposition, "not-submitted");
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);

  let rpcCalls = 0;
  const recovered = await inspectSolanaDevnetAdditionalMintSubmission(savedRecord, {
    createClientImpl: () => ({
      rpc: {
        getSignatureStatuses() { rpcCalls += 1; throw new Error("must not query RPC for a locally confirmed non-submission"); }
      }
    })
  });
  assert.equal(recovered.status, "not-submitted");
  assert.equal(rpcCalls, 0);
});

test("keeps a session-changed signed transaction locked if its not-submitted disposition cannot be saved", async () => {
  const fixture = await makeFixture();
  const result = await executeSolanaDevnetAdditionalMint(fixture.prepared, {
    verifyEndpoint: async () => IDENTITY,
    fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply) }),
    signTransactionMessageWithSignersImpl: async () => ({ syntheticSignedTransaction: true }),
    getSignatureFromTransactionImpl: () => SIGNATURE,
    onSigned() { return true; },
    onNotSubmitted() { return false; },
    isAuthorized({ requireRecoveryRecord = false } = {}) {
      return requireRecoveryRecord ? false : true;
    }
  });
  assert.equal(result.status, "signed-not-submitted");
  assert.equal(result.reason, "session-changed-recovery-not-marked");
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("does not sign after mint authority or supply changes following quote", async (t) => {
  await t.test("authority changed", async () => {
    const fixture = await makeFixture();
    let signCalls = 0;
    await assert.rejects(
      executeSolanaDevnetAdditionalMint(fixture.prepared, {
        verifyEndpoint: async () => IDENTITY,
        fetchMintImpl: async () => ({ data: mintData(null, fixture.prepared.currentSupply) }),
        signTransactionMessageWithSignersImpl: async () => { signCalls += 1; return {}; },
        isAuthorized() { return true; },
        onSigned() { return true; }
      }),
      /mint authority, decimals or total supply changed/
    );
    assert.equal(signCalls, 0);
    assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
  });
  await t.test("supply changed", async () => {
    const fixture = await makeFixture();
    let signCalls = 0;
    await assert.rejects(
      executeSolanaDevnetAdditionalMint(fixture.prepared, {
        verifyEndpoint: async () => IDENTITY,
        fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply + 1n) }),
        signTransactionMessageWithSignersImpl: async () => { signCalls += 1; return {}; },
        isAuthorized() { return true; },
        onSigned() { return true; }
      }),
      /mint authority, decimals or total supply changed/
    );
    assert.equal(signCalls, 0);
    assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
  });
});

test("does not sign when the existing recipient balance changes after the quote", async () => {
  const fixture = await makeFixture({ recipientExists: true });
  fixture.setAccountValue(recipientAccount(fixture.recipient, { amount: "250001" }));
  let signCalls = 0;
  await assert.rejects(
    executeSolanaDevnetAdditionalMint(fixture.prepared, {
      verifyEndpoint: async () => IDENTITY,
      fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply) }),
      signTransactionMessageWithSignersImpl: async () => { signCalls += 1; return {}; },
      isAuthorized() { return true; },
      onSigned() { return true; }
    }),
    /recipient token account identity, state or balance changed after review/
  );
  assert.equal(signCalls, 0);
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("does not sign when the wallet balance falls after the quote", async () => {
  const fixture = await makeFixture({ balanceValues: [10_000_000_000n, 0n] });
  let signCalls = 0;
  await assert.rejects(
    executeSolanaDevnetAdditionalMint(fixture.prepared, {
      verifyEndpoint: async () => IDENTITY,
      fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply) }),
      signTransactionMessageWithSignersImpl: async () => { signCalls += 1; return {}; },
      isAuthorized() { return true; },
      onSigned() { return true; }
    }),
    (error) => error.code === "INSUFFICIENT_DEVNET_BALANCE"
  );
  assert.equal(signCalls, 0);
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("wallet rejection is retryable and produces no recovery record or broadcast", async () => {
  const fixture = await makeFixture();
  let persisted = false;
  await assert.rejects(
    executeSolanaDevnetAdditionalMint(fixture.prepared, {
      verifyEndpoint: async () => IDENTITY,
      fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, fixture.prepared.currentSupply) }),
      signTransactionMessageWithSignersImpl: async () => { throw new Error("User rejected the request"); },
      isAuthorized() { return true; },
      onSigned() { persisted = true; return true; }
    }),
    /User rejected the request/
  );
  assert.equal(fixture.prepared.status, "prepared");
  assert.equal(persisted, false);
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("reconciles a finalized saved mint instruction without creating or signing a transaction", async () => {
  const fixture = await makeFixture();
  const record = {
    version: 1,
    action: "mint-additional-supply",
    network: "solana-devnet",
    signature: SIGNATURE,
    mintAddress: MINT,
    recipientAddress: RECIPIENT,
    associatedTokenAddress: ATA,
    signerAddress: fixture.payer.address,
    decimals: 6,
    currentSupply: "1000000000",
    additionalSupply: "2500000",
    expectedSupply: "1002500000",
    lastValidBlockHeight: "123456"
  };
  const result = await inspectSolanaDevnetAdditionalMintSubmission(record, {
    verifyEndpoint: async () => IDENTITY,
    createClientImpl: () => fixture.client,
    getFinalizedMintInstructionImpl: async () => ({ verified: true }),
    fetchMintImpl: async () => ({ data: mintData(fixture.payer.address, 1_050_000_000n) }),
    fetchTokenImpl: async () => ({ data: { mint: MINT, owner: RECIPIENT, amount: 2_500_000n } })
  });
  assert.equal(result.status, "verified");
  assert.equal(result.additionalSupply, "2500000");
  assert.equal(result.finalSupply, "1050000000");
  assert.equal(fixture.rpcMethods.includes("sendTransaction"), false);
});

test("keeps additional-mint recovery locked when expired signature history is unavailable", async () => {
  const record = {
    version: 1,
    action: "mint-additional-supply",
    network: "solana-devnet",
    signature: SIGNATURE,
    mintAddress: MINT,
    recipientAddress: RECIPIENT,
    associatedTokenAddress: ATA,
    signerAddress: "11111111111111111111111111111114",
    decimals: 6,
    currentSupply: "1000000000",
    additionalSupply: "2500000",
    expectedSupply: "1002500000",
    lastValidBlockHeight: "123456"
  };
  const rpcCalls = [];
  const client = {
    rpc: {
      getSignatureStatuses(_signatures, config) {
        rpcCalls.push("getSignatureStatuses");
        assert.equal(config.searchTransactionHistory, true);
        return { async send() { return { value: [null] }; } };
      },
      getBlockHeight() {
        rpcCalls.push("getBlockHeight");
        return { async send() { return 123457n; } };
      },
      getTransaction(_signature, config) {
        rpcCalls.push("getTransaction");
        assert.equal(config.commitment, "finalized");
        return { async send() { return null; } };
      }
    }
  };
  const result = await inspectSolanaDevnetAdditionalMintSubmission(record, {
    verifyEndpoint: async () => IDENTITY,
    createClientImpl: () => client
  });
  assert.equal(result.status, "unknown");
  assert.ok(rpcCalls.includes("getTransaction"));
  assert.equal(rpcCalls.includes("getBlockHeight"), false);
  assert.equal(rpcCalls.includes("sendTransaction"), false);
});

test("validates public additional-mint recovery records and rejects malformed arithmetic", () => {
  const valid = {
    version: 1,
    action: "mint-additional-supply",
    network: "solana-devnet",
    signature: SIGNATURE,
    mintAddress: MINT,
    recipientAddress: RECIPIENT,
    associatedTokenAddress: ATA,
    signerAddress: "11111111111111111111111111111114",
    decimals: 6,
    currentSupply: "1000000000",
    additionalSupply: "2500000",
    expectedSupply: "1002500000",
    lastValidBlockHeight: "123456"
  };
  assert.deepEqual(validateAdditionalMintRecoveryRecord(valid), valid);
  assert.equal(
    validateAdditionalMintRecoveryRecord({ ...valid, submissionDisposition: "not-submitted" }).submissionDisposition,
    "not-submitted"
  );
  assert.throws(() => validateAdditionalMintRecoveryRecord({
    ...valid,
    submissionDisposition: "maybe-submitted"
  }), /recovery disposition is invalid/);
  assert.throws(() => validateAdditionalMintRecoveryRecord({
    ...valid,
    expectedSupply: "1000000001"
  }), /inconsistent supply values/);
  assert.throws(() => validateAdditionalMintRecoveryRecord({
    ...valid,
    additionalSupply: "0"
  }), /recovery record is invalid/);
  assert.throws(() => validateAdditionalMintRecoveryRecord({
    ...valid,
    lastValidBlockHeight: "12x"
  }), /recovery record is invalid/);
  assert.throws(() => validateAdditionalMintRecoveryRecord({
    ...valid,
    privateKey: "must-never-be-accepted"
  }), /recovery record is invalid/);
});

test("additional-mint recovery does not accept a malformed finalized RPC status", async () => {
  const record = {
    version: 1,
    action: "mint-additional-supply",
    network: "solana-devnet",
    signature: SIGNATURE,
    mintAddress: MINT,
    recipientAddress: RECIPIENT,
    associatedTokenAddress: ATA,
    signerAddress: "11111111111111111111111111111114",
    decimals: 6,
    currentSupply: "1000000000",
    additionalSupply: "2500000",
    expectedSupply: "1002500000",
    lastValidBlockHeight: "123456"
  };
  let finalizedInstructionRead = false;
  const result = await inspectSolanaDevnetAdditionalMintSubmission(record, {
    verifyEndpoint: async () => IDENTITY,
    createClientImpl: () => ({ rpc: {
      getSignatureStatuses() {
        return { async send() { return { value: [{ confirmationStatus: "finalized" }] }; } };
      },
      getTransaction() {
        throw new Error("a present but malformed status must not be treated as a missing status");
      }
    } }),
    getFinalizedMintInstructionImpl: async () => {
      finalizedInstructionRead = true;
      throw new Error("malformed status must not proceed to successful verification");
    }
  });
  assert.equal(result.status, "unknown");
  assert.equal(finalizedInstructionRead, false);
});

test("additional-mint recovery rejects malformed signature-status response envelopes", async () => {
  const record = {
    version: 1,
    action: "mint-additional-supply",
    network: "solana-devnet",
    signature: SIGNATURE,
    mintAddress: MINT,
    recipientAddress: RECIPIENT,
    associatedTokenAddress: ATA,
    signerAddress: "11111111111111111111111111111114",
    decimals: 6,
    currentSupply: "1000000000",
    additionalSupply: "2500000",
    expectedSupply: "1002500000",
    lastValidBlockHeight: "123456"
  };
  for (const malformedResponse of [{}, { value: [] }, { value: [undefined] }]) {
    let historyRead = false;
    const result = await inspectSolanaDevnetAdditionalMintSubmission(record, {
      verifyEndpoint: async () => IDENTITY,
      createClientImpl: () => ({ rpc: {
        getSignatureStatuses() { return { async send() { return malformedResponse; } }; },
        getTransaction() {
          historyRead = true;
          throw new Error("malformed status data must not be treated as missing history");
        }
      } })
    });
    assert.equal(result.status, "unknown");
    assert.equal(historyRead, false);
  }
});

test("rejects malformed additional-mint recovery records before network access", async () => {
  await assert.rejects(
    inspectSolanaDevnetAdditionalMintSubmission({ action: "mint-additional-supply" }),
    /recovery record is invalid/
  );
});
