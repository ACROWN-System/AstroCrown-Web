import assert from "node:assert/strict";
import test from "node:test";
import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  getBase64Encoder,
  generateKeyPairSigner,
  setTransactionMessageFeePayerSigner
} from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";

import {
  SOLANA_DEVNET_TRANSACTION_OPTIONS,
  SOLANA_ACCOUNT_HEADER_SIZE,
  getMetadataAccountDataSpace,
  supportsLegacySolanaTransactions,
  normalizeMetaplexPuffedString,
  classifySolanaSignatureStatus,
  getMetaplexFungibleTokenStandard,
  hasSufficientDevnetBalance,
  attachSolanaDevnetBlockhash,
  isDevnetIssuanceRecoveryAuthorized,
  prepareSolanaDevnetTokenCreation,
  executeSolanaDevnetTokenCreation,
  inspectSolanaDevnetSubmission
} from "../solana-devnet-token-creation.mjs";

const validConfig = (network = "solana-devnet", overrides = {}) => ({
  network,
  name: "Example Token",
  symbol: "EXAMPLE",
  decimals: 6,
  initialSupply: "1000",
  mintAuthorityPolicy: "retain",
  freezeAuthority: "none",
  metadataUri: "",
  initialRecipientAddress: "",
  ...overrides
});

async function prepareWithMockRpc(config) {
  const payer = await generateKeyPairSigner();
  let plannedInstructions = null;
  let quotedMessage = null;
  const client = {
    payer,
    wallet: {
      getState() {
        return {
          connected: {
            account: {
              address: payer.address,
              features: ["solana:signTransaction"]
            },
            wallet: { name: "Local Test Wallet" },
            supportedTransactionVersions: new Set(["legacy"])
          }
        };
      }
    },
    async getMinimumBalance(space) {
      return BigInt(space) * 10_000n;
    },
    async planTransaction(instructions) {
      plannedInstructions = instructions;
      const message = createTransactionMessage({ version: "legacy" });
      const withPayer = setTransactionMessageFeePayerSigner(payer, message);
      return appendTransactionMessageInstructions(instructions, withPayer);
    },
    rpc: {
      getLatestBlockhash() {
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
      getFeeForMessage(message) {
        quotedMessage = message;
        return { async send() { return { value: 5_000n }; } };
      },
      getBlockHeight() {
        return { async send() { return 10n; } };
      },
      getBalance() {
        return { async send() { return { value: 10_000_000_000n }; } };
      }
    }
  };
  const prepared = await prepareSolanaDevnetTokenCreation(client, config, payer.address);
  return { prepared, plannedInstructions, quotedMessage, payer };
}

test("wallet balance gate compares exact lamports without floating-point arithmetic", () => {
  assert.equal(hasSufficientDevnetBalance(1_000_000_000n, 1_000_000_000n), true);
  assert.equal(hasSufficientDevnetBalance(1_000_000_001n, 1_000_000_000n), true);
  assert.equal(hasSufficientDevnetBalance(999_999_999n, 1_000_000_000n), false);
  assert.equal(hasSufficientDevnetBalance("0", "1"), false);
  assert.equal(hasSufficientDevnetBalance("not-a-number", "1"), false);
});

test("transaction client options are pinned to the official Solana DevNet RPC", () => {
  assert.deepEqual(SOLANA_DEVNET_TRANSACTION_OPTIONS, {
    chain: "solana:devnet",
    rpcUrl: "https://api.devnet.solana.com",
    transactionVersion: "legacy",
    estimateResourceLimits: false,
    skipPreflight: false
  });
});

test("wallet capability gate uses the explicitly selected Wallet Standard wallet and account", () => {
  const legacyWallet = {
    chains: ["solana:devnet"],
    features: {
      "solana:signTransaction": {
        signTransaction() {},
        supportedTransactionVersions: ["legacy"]
      }
    }
  };
  const legacyAccount = {
    address: "11111111111111111111111111111111",
    chains: ["solana:devnet"],
    features: ["solana:signTransaction"]
  };
  const versionedOnlyWallet = {
    ...legacyWallet,
    features: {
      "solana:signTransaction": {
        signTransaction() {},
        supportedTransactionVersions: [0]
      }
    }
  };
  assert.equal(supportsLegacySolanaTransactions(legacyWallet, legacyAccount, "solana:devnet"), true);
  assert.equal(supportsLegacySolanaTransactions(legacyWallet, legacyAccount, "solana:mainnet"), false);
  assert.equal(supportsLegacySolanaTransactions(versionedOnlyWallet, legacyAccount, "solana:devnet"), false);
  assert.equal(supportsLegacySolanaTransactions(legacyWallet, { ...legacyAccount, chains: ["solana:testnet"] }, "solana:devnet"), false);
  assert.equal(supportsLegacySolanaTransactions(legacyWallet, null, "solana:devnet"), false);
});

test("transaction status is terminal only after finalized success or failure", () => {
  assert.equal(classifySolanaSignatureStatus(null), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "processed", err: null }), "pending");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "confirmed", err: { InstructionError: [0, "Custom"] } }), "pending");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: { InstructionError: [0, "Custom"] } }), "failed");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: "BlockhashNotFound" }), "failed");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: null }), "finalized");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized" }), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: undefined }), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: "" }), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: false }), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: [] }), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: {} }), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: "finalized", err: { one: "error", two: "unexpected" } }), "unknown");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: null, confirmations: null, err: null }), "finalized");
  assert.equal(classifySolanaSignatureStatus({ confirmationStatus: null, confirmations: 0, err: null }), "unknown");
});

test("Metaplex selects FungibleAsset for zero decimals and Fungible for fractional tokens", () => {
  assert.equal(getMetaplexFungibleTokenStandard(0), 1);
  assert.equal(getMetaplexFungibleTokenStandard(1), 2);
  assert.equal(getMetaplexFungibleTokenStandard(6), 2);
  assert.equal(getMetaplexFungibleTokenStandard(9), 2);
  assert.throws(() => getMetaplexFungibleTokenStandard(-1), /decimals from 0 to 9/);
  assert.throws(() => getMetaplexFungibleTokenStandard(10), /decimals from 0 to 9/);
});

test("Metaplex fixed-width string padding is normalized only at the end", () => {
  assert.equal(normalizeMetaplexPuffedString("Example Token" + "\0".repeat(19)), "Example Token");
  assert.equal(normalizeMetaplexPuffedString("EXAMPLE" + "\0".repeat(3)), "EXAMPLE");
  assert.equal(normalizeMetaplexPuffedString("https://example.com/token.json" + "\0".repeat(170)), "https://example.com/token.json");
  assert.equal(normalizeMetaplexPuffedString(" Example "), " Example ");
  assert.equal(normalizeMetaplexPuffedString("A\0B\0"), "A\0B");
  assert.throws(() => normalizeMetaplexPuffedString(null), /metadata string is invalid/);
});

test("metadata account data space is derived from the Metaplex CreateV1 allocation delta", () => {
  assert.equal(SOLANA_ACCOUNT_HEADER_SIZE, 128);
  // Metaplex CreateV1's fungible-token delta is mint(82) + metadata(607)
  // + two 128-byte account headers = 945 bytes.
  assert.equal(getMetadataAccountDataSpace(945, 82), 607);
});

test("rejects malformed or unsafe Metaplex allocation sizes", () => {
  assert.throws(() => getMetadataAccountDataSpace(NaN), /invalid CreateV1 account-size estimate/);
  assert.throws(() => getMetadataAccountDataSpace(945.5), /invalid CreateV1 account-size estimate/);
  assert.throws(() => getMetadataAccountDataSpace(0), /invalid CreateV1 account-size estimate/);
  assert.throws(() => getMetadataAccountDataSpace(200, 82), /could not be derived safely/);
});

test("refuses to prepare a Mainnet or Testnet token with the DevNet adapter", async () => {
  await assert.rejects(
    prepareSolanaDevnetTokenCreation({}, validConfig("solana-mainnet-beta"), "11111111111111111111111111111111"),
    /only for the verified Solana DevNet/
  );
  await assert.rejects(
    prepareSolanaDevnetTokenCreation({}, validConfig("solana-testnet"), "11111111111111111111111111111111"),
    /only for the verified Solana DevNet/
  );
});

test("rejects invalid token configuration before contacting a wallet or RPC", async () => {
  await assert.rejects(
    prepareSolanaDevnetTokenCreation({}, validConfig("solana-devnet", { name: "" }), "11111111111111111111111111111111"),
    /Token name is required/
  );
});

test("derives the recipient associated token account separately from the transaction signer", async () => {
  const recipientSigner = await generateKeyPairSigner();
  const { prepared, payer, plannedInstructions } = await prepareWithMockRpc(validConfig("solana-devnet", {
    initialRecipientAddress: recipientSigner.address
  }));
  assert.equal(prepared.walletAddress, payer.address);
  assert.equal(prepared.recipientAddress, recipientSigner.address);
  assert.notEqual(prepared.recipientAddress, prepared.walletAddress);
  const [expectedRecipientAta] = await findAssociatedTokenPda({
    owner: recipientSigner.address,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: prepared.mintAddress
  });
  assert.equal(prepared.associatedTokenAddress, expectedRecipientAta);
  assert.equal(plannedInstructions.length, 5);
  assert.equal(prepared.quote.walletBalance, 10_000_000_000n, "the transaction signer remains the fee payer");
});

test("builds a bounded classic SPL plus Metaplex transaction and quotes rent and fee without signing", async () => {
  const { prepared, plannedInstructions, quotedMessage, payer } = await prepareWithMockRpc(validConfig());
  assert.equal(prepared.status, "prepared");
  assert.equal(prepared.walletAddress, payer.address);
  assert.equal(prepared.recipientAddress, payer.address, "the signer remains the default initial recipient");
  assert.equal(prepared.transactionMessage.lifetimeConstraint.lastValidBlockHeight, 123456n);
  assert.equal(prepared.lastValidBlockHeight, 123456n);
  assert.equal(typeof quotedMessage, "string");
  assert.match(quotedMessage, /^[A-Za-z0-9+/]+=*$/);
  assert.ok(getBase64Encoder().encode(quotedMessage).length > 0, "fee RPC input must be a decodable Base64 message");
  assert.equal(plannedInstructions.length, 5);
  assert.deepEqual(plannedInstructions.map((instruction) => instruction.programAddress), [
    "11111111111111111111111111111111",
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
  ]);
  assert.equal(prepared.supply, 1_000_000_000n);
  assert.equal(prepared.quote.mintAccountRent, 820_000n);
  assert.equal(prepared.quote.metadataAccountRent, 6_070_000n);
  assert.equal(prepared.quote.associatedTokenAccountRent, 1_650_000n);
  assert.equal(prepared.quote.networkFee, 5_000n);
  assert.equal(prepared.quote.totalRequired, 8_545_000n);
  assert.equal(prepared.quote.sufficientFunds, true);
});

test("builds zero-supply and authority-revocation variants without an unnecessary recipient account", async () => {
  const { prepared, plannedInstructions } = await prepareWithMockRpc(validConfig("solana-devnet", {
    initialSupply: "0",
    mintAuthorityPolicy: "revoke-after-initial-mint",
    freezeAuthority: "creator"
  }));
  assert.equal(prepared.supply, 0n);
  assert.equal(prepared.associatedTokenAddress, null);
  assert.equal(prepared.quote.associatedTokenAccountRent, 0n);
  assert.equal(plannedInstructions.length, 4);
  assert.equal(plannedInstructions[0].programAddress, "11111111111111111111111111111111");
  assert.equal(plannedInstructions[1].programAddress, "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  assert.equal(plannedInstructions[2].programAddress, "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
  assert.equal(plannedInstructions[3].programAddress, "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
});

test("rejects an invalid initial recipient before wallet or RPC preparation", async () => {
  await assert.rejects(
    prepareSolanaDevnetTokenCreation({}, validConfig("solana-devnet", {
      initialRecipientAddress: "not-a-solana-key"
    }), "11111111111111111111111111111111"),
    /valid 32-byte Solana public address/
  );
});

test("execution cannot proceed without a fresh prepared transaction", async () => {
  await assert.rejects(
    executeSolanaDevnetTokenCreation({ status: "submitted" }),
    /No fresh prepared transaction is available/
  );
  await assert.rejects(
    executeSolanaDevnetTokenCreation(null),
    /No fresh prepared transaction is available/
  );
});

test("execution requires recovery persistence and a live authorization callback before signing", async () => {
  await assert.rejects(
    executeSolanaDevnetTokenCreation({ status: "prepared" }, { onSigned() { return true; } }),
    /recovery-record callback and a live authorization guard/
  );
  await assert.rejects(
    executeSolanaDevnetTokenCreation({ status: "prepared" }, { isAuthorized() { return true; } }),
    /recovery-record callback and a live authorization guard/
  );
});

test("read-only creation recovery keeps a malformed finalized status unknown", async () => {
  let fetchMintCalled = false;
  const record = {
    version: 1,
    network: "solana-devnet",
    signature: "1".repeat(64),
    mintAddress: "11111111111111111111111111111111",
    lastValidBlockHeight: "123456",
    expected: {
      walletAddress: "11111111111111111111111111111111",
      config: validConfig()
    }
  };
  const result = await inspectSolanaDevnetSubmission(record, {
    verifyEndpoint: async () => ({ verified: true, genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG" }),
    createClientImpl: () => ({ rpc: {
      getSignatureStatuses() {
        return { async send() { return { value: [{ confirmationStatus: "finalized" }] }; } };
      }
    } }),
    fetchMintImpl: async () => {
      fetchMintCalled = true;
      throw new Error("malformed status must not reach successful readback");
    }
  });
  assert.equal(result.status, "unknown");
  assert.equal(fetchMintCalled, false);
});

test("read-only creation recovery rejects malformed signature-status response envelopes", async () => {
  const record = {
    version: 1,
    network: "solana-devnet",
    signature: "1".repeat(64),
    mintAddress: "11111111111111111111111111111111",
    lastValidBlockHeight: "123456",
    expected: {
      walletAddress: "11111111111111111111111111111111",
      config: validConfig()
    }
  };
  for (const malformedResponse of [{}, { value: [] }, { value: [undefined] }]) {
    let blockHeightCalled = false;
    const result = await inspectSolanaDevnetSubmission(record, {
      verifyEndpoint: async () => ({ verified: true, genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG" }),
      createClientImpl: () => ({ rpc: {
        getSignatureStatuses() { return { async send() { return malformedResponse; } }; },
        getBlockHeight() {
          blockHeightCalled = true;
          throw new Error("malformed status data must not be treated as a missing signature");
        }
      } })
    });
    assert.equal(result.status, "unknown");
    assert.equal(blockHeightCalled, false);
  }
});

test("read-only recovery rejects malformed signatures, mint addresses and expiry before network access", async () => {
  const base = {
    version: 1,
    network: "solana-devnet",
    signature: "invalid",
    mintAddress: "11111111111111111111111111111111",
    lastValidBlockHeight: "123456",
    expected: {
      walletAddress: "11111111111111111111111111111111",
      config: validConfig()
    }
  };
  await assert.rejects(inspectSolanaDevnetSubmission(base), /transaction signature is invalid/);
  await assert.rejects(
    inspectSolanaDevnetSubmission({ ...base, signature: "1".repeat(64), mintAddress: "invalid" }),
    /mint address is invalid/
  );
  await assert.rejects(
    inspectSolanaDevnetSubmission({ ...base, signature: "1".repeat(64), lastValidBlockHeight: 123456 }),
    /blockhash expiry is invalid/
  );
  await assert.rejects(
    inspectSolanaDevnetSubmission({ ...base, signature: "1".repeat(64), lastValidBlockHeight: "1e6" }),
    /blockhash expiry is invalid/
  );
});

test("recovery rejects an initial recipient that differs from the saved token configuration", async () => {
  const base = {
    version: 1,
    network: "solana-devnet",
    signature: "1".repeat(64),
    mintAddress: "11111111111111111111111111111111",
    lastValidBlockHeight: "123456",
    expected: {
      walletAddress: "11111111111111111111111111111111",
      recipientAddress: "11111111111111111111111111111112",
      config: validConfig()
    }
  };
  await assert.rejects(
    inspectSolanaDevnetSubmission(base),
    /does not match the token configuration/
  );
});

test("finalized recovery independently verifies a separately chosen recipient and tagged authorities", async () => {
  const mintAddress = "11111111111111111111111111111111";
  const walletAddress = "11111111111111111111111111111113";
  const recipientAddress = "11111111111111111111111111111112";
  const metadataAddress = "11111111111111111111111111111114";
  const config = validConfig("solana-devnet", { initialRecipientAddress: recipientAddress });
  const record = {
    version: 1,
    network: "solana-devnet",
    signature: "1".repeat(64),
    mintAddress,
    lastValidBlockHeight: "123456",
    expected: { walletAddress, recipientAddress, config }
  };
  let disposed = false;
  const client = {
    rpc: {
      getSignatureStatuses() {
        return { async send() { return { value: [{ confirmationStatus: "finalized", err: null, slot: 456 }] }; } };
      }
    },
    [Symbol.dispose]() { disposed = true; }
  };
  const result = await inspectSolanaDevnetSubmission(record, {
    verifyEndpoint: async () => ({
      verified: true,
      network: "solana-devnet",
      endpoint: SOLANA_DEVNET_TRANSACTION_OPTIONS.rpcUrl,
      genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
    }),
    createClientImpl: () => client,
    fetchMintImpl: async () => ({
      data: {
        isInitialized: true,
        decimals: 6,
        supply: 1_000_000_000n,
        mintAuthority: { __option: "Some", value: walletAddress },
        freezeAuthority: { __option: "None" }
      }
    }),
    findMetadataPdaImpl: async () => [metadataAddress, 255],
    fetchMetadataImpl: async () => ({
      data: {
        mint: mintAddress,
        name: config.name,
        symbol: config.symbol,
        uri: config.metadataUri,
        updateAuthority: walletAddress,
        isMutable: true
      }
    }),
    fetchTokenImpl: async () => ({
      data: { mint: mintAddress, owner: recipientAddress, amount: 1_000_000_000n }
    })
  });
  assert.equal(result.status, "verified");
  assert.equal(result.recipientAddress, recipientAddress);
  assert.equal(result.mintSupply, "1000000000");
  assert.equal(result.checks.mintAuthority, true);
  assert.equal(result.checks.freezeAuthority, true);
  assert.equal(result.checks.recipientOwner, true);
  assert.equal(result.checks.recipientSupply, true);
  assert.equal(disposed, true);
});

test("first issuance is authorized only while no recovery record exists before signing", () => {
  const base = {
    storageValue: null,
    pendingRecord: null,
    signature: "2".repeat(64),
    mintAddress: "1".repeat(32)
  };
  assert.equal(isDevnetIssuanceRecoveryAuthorized(base), true);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...base, storageValue: "null" }), false);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...base, storageValue: "{}" }), false);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...base, pendingRecord: { version: 1 } }), false);
});

test("post-sign authorization requires the exact persisted recovery record", () => {
  const record = {
    version: 1,
    network: "solana-devnet",
    signature: "2".repeat(64),
    mintAddress: "1".repeat(32),
    lastValidBlockHeight: "123456",
    expected: {
      walletAddress: "3".repeat(32),
      config: validConfig()
    }
  };
  const raw = JSON.stringify(record);
  const input = {
    requireRecoveryRecord: true,
    storageValue: raw,
    pendingRecord: record,
    signature: record.signature,
    mintAddress: record.mintAddress
  };
  assert.equal(isDevnetIssuanceRecoveryAuthorized(input), true);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...input, storageValue: null }), false);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...input, storageValue: "null" }), false);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...input, signature: "4".repeat(64) }), false);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...input, mintAddress: "5".repeat(32) }), false);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...input, pendingRecord: null }), false);
  assert.equal(isDevnetIssuanceRecoveryAuthorized({ ...input, pendingRecord: { ...record, version: 2 } }), false);
});

test("DevNet transaction planning attaches a real blockhash and expiry before fee review", () => {
  const plannedMessage = createTransactionMessage({ version: "legacy" });
  const latestBlockhash = {
    blockhash: "11111111111111111111111111111111",
    lastValidBlockHeight: 123456n
  };
  const preparedMessage = attachSolanaDevnetBlockhash(plannedMessage, latestBlockhash);
  assert.equal(preparedMessage.lifetimeConstraint.blockhash, latestBlockhash.blockhash);
  assert.equal(preparedMessage.lifetimeConstraint.lastValidBlockHeight, latestBlockhash.lastValidBlockHeight);
  assert.throws(() => attachSolanaDevnetBlockhash(plannedMessage, null), /valid recent DevNet blockhash/);
  assert.throws(() => attachSolanaDevnetBlockhash(plannedMessage, { blockhash: latestBlockhash.blockhash }), /valid recent DevNet blockhash/);
});
