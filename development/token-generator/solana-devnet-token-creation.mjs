import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import {
  generateKeyPairSigner,
  compileTransactionMessage,
  assertIsTransactionMessageWithinSizeLimit,
  getBase64Decoder,
  getCompiledTransactionMessageEncoder,
  setTransactionMessageLifetimeUsingBlockhash,
  some,
  getSignatureFromTransaction,
  getBase64EncodedWireTransaction,
  signTransactionMessageWithSigners
} from "@solana/kit";
import { isValidSolanaPublicKey } from "./solana-token-config.mjs";
import { unwrapSolanaOption } from "./solana-token-state.mjs";
import {
  getCreateAccountInstruction
} from "@solana-program/system";
import {
  AuthorityType,
  TOKEN_PROGRAM_ADDRESS,
  fetchMint,
  fetchToken,
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getInitializeMint2Instruction,
  getMintSize,
  getMintToCheckedInstruction,
  getSetAuthorityInstruction,
  getTokenSize
} from "@solana-program/token";
import {
  TokenStandard,
  fetchMetadata,
  findMetadataPda,
  getCreateV1InstructionAsync
} from "@metaplex-foundation/mpl-token-metadata-kit";
import { validateTokenConfiguration } from "./solana-token-config.mjs";
import { accountSupportsLegacySolanaTransactions } from "./solana-wallet-session.mjs";
import { verifySolanaDevnetEndpoint } from "./solana-devnet-rpc.mjs";

export { SOLANA_DEVNET_TRANSACTION_OPTIONS } from "./solana-devnet-wallet.mjs";

export const SOLANA_ACCOUNT_HEADER_SIZE = 128;
export const MAX_FINALIZATION_POLLS = 40;
export const FINALIZATION_POLL_INTERVAL_MS = 1500;

export function normalizeMetaplexPuffedString(value) {
  if (typeof value !== "string") throw new TypeError("Metaplex metadata string is invalid.");
  return value.replace(/\u0000+$/u, "");
}

export function getMetaplexFungibleTokenStandard(decimals) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 9) {
    throw new RangeError("Solana DevNet issuance supports integer decimals from 0 to 9.");
  }
  return decimals === 0 ? TokenStandard.FungibleAsset : TokenStandard.Fungible;
}

export function attachSolanaDevnetBlockhash(plannedMessage, latestBlockhash) {
  if (!plannedMessage || !latestBlockhash
    || typeof latestBlockhash.blockhash !== "string"
    || latestBlockhash.blockhash.length < 32
    || latestBlockhash.lastValidBlockHeight === undefined
    || latestBlockhash.lastValidBlockHeight === null) {
    throw new TypeError("A valid recent DevNet blockhash and expiry height are required before fee estimation or signing.");
  }
  const message = setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, plannedMessage);
  if (!message.lifetimeConstraint
    || message.lifetimeConstraint.lastValidBlockHeight !== latestBlockhash.lastValidBlockHeight) {
    throw new Error("The prepared transaction did not retain its blockhash lifetime constraint.");
  }
  return message;
}

export function hasSufficientDevnetBalance(balanceLamports, requiredLamports) {
  try {
    return BigInt(balanceLamports) >= BigInt(requiredLamports);
  } catch {
    return false;
  }
}

export function classifySolanaSignatureStatus(status) {
  if (!status || typeof status !== "object" || Array.isArray(status)) return "unknown";
  if (status.confirmationStatus === "processed" || status.confirmationStatus === "confirmed") return "pending";
  const legacyFinalized = (status.confirmationStatus === null || status.confirmationStatus === undefined)
    && status.confirmations === null;
  if (status.confirmationStatus !== "finalized" && !legacyFinalized) return "unknown";
  if (status.err === null) return "finalized";
  if (typeof status.err === "string" && status.err.length > 0) return "failed";
  if (status.err && typeof status.err === "object" && !Array.isArray(status.err)
    && Object.keys(status.err).length === 1) return "failed";
  return "unknown";
}

/**
 * A transaction cannot be signed on the strength of a missing recovery record.
 * Before signing, absence of a record is required; after signing, the exact
 * public recovery record must already be persisted and match the signed output.
 */
export function isDevnetIssuanceRecoveryAuthorized({
  requireRecoveryRecord = false,
  storageValue,
  pendingRecord,
  signature,
  mintAddress
}) {
  if (!requireRecoveryRecord) {
    return storageValue === null && pendingRecord === null;
  }
  if (!pendingRecord || typeof storageValue !== "string") return false;
  return storageValue === JSON.stringify(pendingRecord)
    && pendingRecord.signature === signature
    && pendingRecord.mintAddress === mintAddress
    && pendingRecord.network === "solana-devnet"
    && pendingRecord.version === 1;
}

/**
 * Metaplex CreateV1 reports a byte delta composed of mint data, metadata data
 * and two 128-byte account-header allowances. Token Studio creates the classic
 * mint separately, so remove the mint data and both header allowances to
 * derive the metadata account's data length. getMinimumBalance passes that
 * data length directly to getMinimumBalanceForRentExemption; it does not add
 * another header.
 */
export function getMetadataAccountDataSpace(createV1ByteDelta, mintDataSpace = getMintSize()) {
  if (!Number.isSafeInteger(createV1ByteDelta) || !Number.isSafeInteger(mintDataSpace)
    || createV1ByteDelta <= 0 || mintDataSpace <= 0) {
    throw new TypeError("Metaplex returned an invalid CreateV1 account-size estimate.");
  }
  const metadataDataSpace = createV1ByteDelta - mintDataSpace - (2 * SOLANA_ACCOUNT_HEADER_SIZE);
  if (!Number.isSafeInteger(metadataDataSpace) || metadataDataSpace <= 0) {
    throw new RangeError("The Metaplex metadata allocation size could not be derived safely.");
  }
  return metadataDataSpace;
}

function assertDevnetConfiguration(input) {
  const validation = validateTokenConfiguration(input);
  if (!validation.ok) throw new Error(validation.errors.join(" "));
  if (validation.config.network !== "solana-devnet") {
    throw new Error("Live token creation is enabled only for the verified Solana DevNet network.");
  }
  return validation;
}

export function supportsLegacySolanaTransactions(wallet, account, chain = "solana:devnet") {
  return accountSupportsLegacySolanaTransactions(wallet, account, chain);
}

function requireConnectedWallet(client, expectedAddress) {
  if (!client?.payer || typeof client.payer.address !== "string") {
    throw new Error("Select an already connected Wallet Standard account before preparing token creation.");
  }
  if (client.payer.address !== expectedAddress) {
    throw new Error("The transaction-signing wallet no longer matches the explicitly selected Wallet Standard account.");
  }
  return client.payer;
}

export async function prepareSolanaDevnetTokenCreation(client, input, expectedWalletAddress) {
  const validation = assertDevnetConfiguration(input);
  const payer = requireConnectedWallet(client, expectedWalletAddress);
  const walletAddress = payer.address;
  const config = validation.config;
  const recipientAddress = config.initialRecipientAddress || walletAddress;
  const supply = BigInt(validation.supply.baseUnits);

  const mintSigner = await generateKeyPairSigner();
  const metadataInstruction = await getCreateV1InstructionAsync({
    mint: mintSigner.address,
    authority: payer,
    payer: payer,
    updateAuthority: walletAddress,
    name: config.name,
    symbol: config.symbol,
    uri: config.metadataUri,
    sellerFeeBasisPoints: 0,
    tokenStandard: getMetaplexFungibleTokenStandard(config.decimals),
    decimals: some(config.decimals),
    splTokenProgram: TOKEN_PROGRAM_ADDRESS,
    isMutable: true
  });
  const metadataDataSpace = getMetadataAccountDataSpace(metadataInstruction.byteDelta);
  const [mintRent, metadataRent, associatedTokenRent] = await Promise.all([
    client.getMinimumBalance(getMintSize()),
    client.getMinimumBalance(metadataDataSpace),
    supply > 0n ? client.getMinimumBalance(getTokenSize()) : Promise.resolve(0n)
  ]);

  const instructions = [
    getCreateAccountInstruction({
      payer: payer,
      newAccount: mintSigner,
      lamports: mintRent,
      space: BigInt(getMintSize()),
      programAddress: TOKEN_PROGRAM_ADDRESS
    }),
    getInitializeMint2Instruction({
      mint: mintSigner.address,
      decimals: config.decimals,
      mintAuthority: walletAddress,
      freezeAuthority: config.freezeAuthority === "creator" ? walletAddress : null
    }),
    metadataInstruction
  ];

  let associatedTokenAddress = null;
  if (supply > 0n) {
    [associatedTokenAddress] = await findAssociatedTokenPda({
      owner: recipientAddress,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
      mint: mintSigner.address
    });
    instructions.push(await getCreateAssociatedTokenIdempotentInstructionAsync({
      payer: payer,
      ata: associatedTokenAddress,
      owner: recipientAddress,
      mint: mintSigner.address,
      tokenProgram: TOKEN_PROGRAM_ADDRESS
    }));
    instructions.push(getMintToCheckedInstruction({
      mint: mintSigner.address,
      token: associatedTokenAddress,
      mintAuthority: payer,
      amount: supply,
      decimals: config.decimals
    }));
  }

  if (config.mintAuthorityPolicy === "revoke-after-initial-mint") {
    instructions.push(getSetAuthorityInstruction({
      owned: mintSigner.address,
      owner: payer,
      authorityType: AuthorityType.MintTokens,
      newAuthority: null
    }));
  }

  const plannedMessage = await client.planTransaction(instructions);
  const { value: latestBlockhash } = await client.rpc.getLatestBlockhash({
    commitment: "confirmed"
  }).send();
  const transactionMessage = attachSolanaDevnetBlockhash(plannedMessage, latestBlockhash);
  assertIsTransactionMessageWithinSizeLimit(transactionMessage);
  const compiledMessage = compileTransactionMessage(transactionMessage);
  const messageBytes = getCompiledTransactionMessageEncoder().encode(compiledMessage);
  const base64Message = getBase64Decoder().decode(messageBytes);
  const feeResponse = await client.rpc.getFeeForMessage(base64Message, { commitment: "confirmed" }).send();
  if (feeResponse.value === null) throw new Error("The DevNet RPC could not return a fee for this exact prepared transaction. No transaction was signed or sent.");

  const lastValidBlockHeight = latestBlockhash.lastValidBlockHeight;
  if (lastValidBlockHeight === undefined || lastValidBlockHeight === null) {
    throw new Error("The prepared transaction has no verifiable blockhash expiry. No transaction was signed or sent.");
  }
  const currentBlockHeight = await client.rpc.getBlockHeight({ commitment: "confirmed" }).send();
  if (currentBlockHeight > lastValidBlockHeight) {
    throw new Error("The prepared transaction expired before its quote could be completed. Prepare a fresh quote.");
  }

  const networkFee = BigInt(feeResponse.value);
  const totalRent = BigInt(mintRent) + BigInt(metadataRent) + BigInt(associatedTokenRent);
  const totalRequired = totalRent + networkFee;
  const balanceResponse = await client.rpc.getBalance(walletAddress, { commitment: "confirmed" }).send();
  const walletBalance = BigInt(balanceResponse.value);
  const sufficientFunds = hasSufficientDevnetBalance(walletBalance, totalRequired);
  return {
    status: "prepared",
    client,
    walletAddress,
    recipientAddress,
    config,
    supply,
    mintSigner,
    mintAddress: mintSigner.address,
    associatedTokenAddress,
    instructions,
    transactionMessage,
    lastValidBlockHeight,
    quote: {
      mintAccountRent: BigInt(mintRent),
      metadataAccountRent: BigInt(metadataRent),
      associatedTokenAccountRent: BigInt(associatedTokenRent),
      networkFee,
      totalRent,
      totalRequired,
      walletBalance,
      sufficientFunds
    }
  };
}

async function waitForFinalized(client, signature) {
  for (let attempt = 0; attempt < MAX_FINALIZATION_POLLS; attempt += 1) {
    const result = await client.rpc.getSignatureStatuses([signature], {
      searchTransactionHistory: true
    }).send();
    const status = result.value?.[0];
    const classification = classifySolanaSignatureStatus(status);
    if (classification === "failed") {
      return { status: "failed", error: status.err, confirmationStatus: status.confirmationStatus };
    }
    if (classification === "finalized") {
      return { status: "finalized", slot: status.slot, confirmationStatus: status.confirmationStatus };
    }
    await new Promise((resolve) => setTimeout(resolve, FINALIZATION_POLL_INTERVAL_MS));
  }
  return { status: "pending", confirmationStatus: "not-finalized" };
}

async function verifyCreatedToken(prepared) {
  const { client, config, mintAddress, walletAddress, recipientAddress, associatedTokenAddress, supply } = prepared;
  const [mintAccount, metadataAddress] = await Promise.all([
    fetchMint(client.rpc, mintAddress, { commitment: "finalized" }),
    findMetadataPda({ mint: mintAddress })
  ]);
  const metadataAccount = await fetchMetadata(client.rpc, metadataAddress[0], { commitment: "finalized" });
  const expectedMintAuthority = config.mintAuthorityPolicy === "revoke-after-initial-mint" ? null : walletAddress;
  const expectedFreezeAuthority = config.freezeAuthority === "creator" ? walletAddress : null;
  const checks = {
    mintDecimals: mintAccount.data.decimals === config.decimals,
    mintSupply: BigInt(mintAccount.data.supply) === supply,
    mintAuthority: unwrapSolanaOption(mintAccount.data.mintAuthority, "mint authority") === expectedMintAuthority,
    freezeAuthority: unwrapSolanaOption(mintAccount.data.freezeAuthority, "freeze authority") === expectedFreezeAuthority,
    metadataMint: metadataAccount.data.mint === mintAddress,
    metadataName: normalizeMetaplexPuffedString(metadataAccount.data.name) === config.name,
    metadataSymbol: normalizeMetaplexPuffedString(metadataAccount.data.symbol) === config.symbol,
    metadataUri: normalizeMetaplexPuffedString(metadataAccount.data.uri) === config.metadataUri,
    metadataUpdateAuthority: metadataAccount.data.updateAuthority === walletAddress,
    metadataMutable: metadataAccount.data.isMutable === true
  };
  let tokenAccount = null;
  if (supply > 0n) {
    tokenAccount = await fetchToken(client.rpc, associatedTokenAddress, { commitment: "finalized" });
    checks.recipientMint = tokenAccount.data.mint === mintAddress;
    checks.recipientOwner = tokenAccount.data.owner === recipientAddress;
    checks.recipientSupply = BigInt(tokenAccount.data.amount) === supply;
  }
  return {
    verified: Object.values(checks).every(Boolean),
    checks,
    metadataAddress: metadataAddress[0],
    associatedTokenAddress,
    recipientAddress,
    mintSupply: BigInt(mintAccount.data.supply).toString()
  };
}

export async function executeSolanaDevnetTokenCreation(prepared, { onSigned, isAuthorized } = {}) {
  if (!prepared || prepared.status !== "prepared") {
    throw new Error("No fresh prepared transaction is available. Prepare and review token creation again.");
  }
  if (typeof onSigned !== "function" || typeof isAuthorized !== "function") {
    throw new Error("Token Studio requires a recovery-record callback and a live authorization guard before signing.");
  }
  const identity = await verifySolanaDevnetEndpoint();
  if (!identity.verified || identity.genesisHash !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") {
    prepared.status = "invalidated";
    throw new Error("Solana DevNet identity could not be reverified immediately before signing. No wallet signature or transaction submission was requested.");
  }
  const blockHeight = await prepared.client.rpc.getBlockHeight({ commitment: "confirmed" }).send();
  if (blockHeight > prepared.lastValidBlockHeight) {
    prepared.status = "expired";
    throw new Error("The quoted transaction expired. Refresh the quote and review it again; no wallet signature was requested.");
  }
  if (!isAuthorized({ requireRecoveryRecord: false })) {
    prepared.status = "invalidated";
    throw new Error("The selected DevNet session is no longer authorized for this transaction. No wallet signature was requested.");
  }
  const balanceResponse = await prepared.client.rpc.getBalance(prepared.walletAddress, { commitment: "confirmed" }).send();
  if (!hasSufficientDevnetBalance(balanceResponse.value, prepared.quote.totalRequired)) {
    prepared.quote.walletBalance = BigInt(balanceResponse.value);
    prepared.quote.sufficientFunds = false;
    throw Object.assign(new Error("The current DevNet wallet balance is below the quoted rent and network fee total. No wallet signature was requested; add test SOL and prepare a fresh quote."), {
      code: "INSUFFICIENT_DEVNET_BALANCE"
    });
  }
  if (!isAuthorized({ requireRecoveryRecord: false })) {
    prepared.status = "invalidated";
    throw new Error("The network, token settings, wallet session or final authority acknowledgement changed while checking the balance. No wallet signature was requested.");
  }
  const livePayer = requireConnectedWallet(prepared.client, prepared.walletAddress);
  if (livePayer.address !== prepared.walletAddress) {
    prepared.status = "invalidated";
    throw new Error("The wallet account changed after the quote. Prepare a new transaction.");
  }

  prepared.status = "signing";
  let signedTransaction;
  try {
    signedTransaction = await signTransactionMessageWithSigners(prepared.transactionMessage);
  } catch (error) {
    prepared.status = "prepared";
    throw error;
  }
  const signature = getSignatureFromTransaction(signedTransaction);
  prepared.signature = signature;
  prepared.status = "signed";
  let recoverySaved = false;
  try {
    recoverySaved = onSigned({
      signature,
      mintAddress: prepared.mintAddress,
      lastValidBlockHeight: String(prepared.lastValidBlockHeight),
      network: "solana-devnet",
      expected: { walletAddress: prepared.walletAddress, recipientAddress: prepared.recipientAddress, config: prepared.config }
    }) === true;
  } catch {
    recoverySaved = false;
  }
  if (!recoverySaved) {
    prepared.status = "signed-not-submitted";
    return {
      status: "signed-not-submitted",
      reason: "recovery-record-not-saved",
      signature,
      mintAddress: prepared.mintAddress,
      lastValidBlockHeight: String(prepared.lastValidBlockHeight),
      recoverySaved: false
    };
  }
  if (!isAuthorized({ requireRecoveryRecord: true })) {
    prepared.status = "signed-not-submitted";
    return {
      status: "signed-not-submitted",
      reason: "session-changed",
      signature,
      mintAddress: prepared.mintAddress,
      lastValidBlockHeight: String(prepared.lastValidBlockHeight),
      recoverySaved: true
    };
  }
  const encodedTransaction = getBase64EncodedWireTransaction(signedTransaction);
  let rpcSignature = null;

  try {
    rpcSignature = await prepared.client.rpc.sendTransaction(encodedTransaction, {
      encoding: "base64",
      skipPreflight: false,
      preflightCommitment: "confirmed",
      maxRetries: 3
    }).send();
  } catch (error) {
    prepared.status = "submission-uncertain";
    prepared.submissionError = error instanceof Error ? error.message : "The RPC submission response was not received.";
  }

  if (rpcSignature && rpcSignature !== signature) {
    prepared.status = "submission-uncertain";
    throw Object.assign(new Error("The RPC returned a signature that did not match the locally signed transaction. Do not retry or submit another transaction."), {
      signature,
      mintAddress: prepared.mintAddress
    });
  }

  prepared.status = "submitted";
  const finality = await waitForFinalized(prepared.client, signature);
  if (finality.status === "failed") {
    prepared.status = "failed";
    return { status: "failed", signature, mintAddress: prepared.mintAddress, finality };
  }
  if (finality.status !== "finalized") {
    prepared.status = "pending";
    return { status: "pending", signature, mintAddress: prepared.mintAddress, finality };
  }

  prepared.status = "finalized";
  try {
    const verification = await verifyCreatedToken(prepared);
    prepared.status = verification.verified ? "verified" : "verification-failed";
    return {
      status: prepared.status,
      signature,
      mintAddress: prepared.mintAddress,
      finality,
      verification
    };
  } catch (error) {
    prepared.status = "verification-failed";
    return {
      status: "verification-failed",
      signature,
      mintAddress: prepared.mintAddress,
      finality,
      verificationError: error instanceof Error ? error.message : "The on-chain account readback failed."
    };
  }
}


export async function inspectSolanaDevnetSubmission(record, {
  verifyEndpoint = verifySolanaDevnetEndpoint,
  createClientImpl = () => createClient().use(solanaRpc({
    rpcUrl: SOLANA_DEVNET_TRANSACTION_OPTIONS.rpcUrl,
    transactionConfig: {
      version: SOLANA_DEVNET_TRANSACTION_OPTIONS.transactionVersion,
      estimateResourceLimits: false
    },
    skipPreflight: false
  })),
  fetchMintImpl = fetchMint,
  findMetadataPdaImpl = findMetadataPda,
  fetchMetadataImpl = fetchMetadata,
  fetchTokenImpl = fetchToken
} = {}) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("The saved DevNet transaction record is invalid.");
  }
  const { signature, mintAddress, lastValidBlockHeight } = record;
  if (typeof signature !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) {
    throw new Error("The saved DevNet transaction signature is invalid.");
  }
  if (typeof mintAddress !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mintAddress)) {
    throw new Error("The saved DevNet mint address is invalid.");
  }
  if (typeof lastValidBlockHeight !== "string" || !/^\d{1,20}$/.test(lastValidBlockHeight)) {
    throw new Error("The saved DevNet blockhash expiry is invalid; keep the transaction locked and inspect its signature manually.");
  }
  const expected = record.expected;
  const expectedConfig = expected?.config;
  if (!expected || typeof expected.walletAddress !== "string" || !expectedConfig) {
    throw new Error("The saved transaction does not contain enough public configuration to verify its intended mint.");
  }
  const validation = assertDevnetConfiguration({
    ...expectedConfig,
    network: "solana-devnet"
  });
  const configuredRecipientAddress = validation.config.initialRecipientAddress || expected.walletAddress;
  const recipientAddress = expected.recipientAddress ?? configuredRecipientAddress;
  if (!isValidSolanaPublicKey(recipientAddress) || recipientAddress !== configuredRecipientAddress) {
    throw new Error("The saved initial recipient address is invalid or does not match the token configuration.");
  }
  const expectedSupply = BigInt(validation.supply.baseUnits);
  const identity = await verifyEndpoint();
  if (!identity.verified || identity.genesisHash !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") {
    throw new Error("The official Solana DevNet identity could not be verified. No status request was made.");
  }
  const client = createClientImpl();
  try {
    const statusResult = await client.rpc.getSignatureStatuses([signature], {
      searchTransactionHistory: true
    }).send();
    if (!statusResult || typeof statusResult !== "object" || Array.isArray(statusResult)
      || !Array.isArray(statusResult.value) || statusResult.value.length !== 1) {
      return { status: "unknown", signature, mintAddress };
    }
    const status = statusResult.value[0];
    if (status === undefined) return { status: "unknown", signature, mintAddress };
    const classification = classifySolanaSignatureStatus(status);
    if (classification === "failed") {
      return { status: "failed", signature, mintAddress, error: status.err };
    }
    if (status === null) {
      const [blockHeight, mintAccount] = await Promise.all([
        client.rpc.getBlockHeight({ commitment: "finalized" }).send(),
        client.rpc.getAccountInfo(mintAddress, { encoding: "base64", commitment: "finalized" }).send()
      ]);
      if (blockHeight > BigInt(lastValidBlockHeight) && mintAccount.value === null) {
        return { status: "expired-unlanded", signature, mintAddress, blockHeight: String(blockHeight) };
      }
      return {
        status: "unknown",
        signature,
        mintAddress,
        blockHeight: String(blockHeight),
        mintAccountExists: mintAccount.value !== null
      };
    }
    if (classification === "pending") {
      return {
        status: "pending",
        signature,
        mintAddress,
        confirmationStatus: status.confirmationStatus ?? "unknown",
        transactionError: status.err ?? null
      };
    }
    if (classification === "unknown" && status !== null) {
      return {
        status: "unknown",
        signature,
        mintAddress,
        confirmationStatus: status.confirmationStatus ?? "unknown"
      };
    }
    const [mintAccount, metadataAddress] = await Promise.all([
      fetchMintImpl(client.rpc, mintAddress, { commitment: "finalized" }),
      findMetadataPdaImpl({ mint: mintAddress })
    ]);
    const metadata = await fetchMetadataImpl(client.rpc, metadataAddress[0], { commitment: "finalized" });
    const expectedMintAuthority = expectedConfig.mintAuthorityPolicy === "revoke-after-initial-mint"
      ? null
      : expected.walletAddress;
    const expectedFreezeAuthority = expectedConfig.freezeAuthority === "creator"
      ? expected.walletAddress
      : null;
    const checks = {
      decimals: mintAccount.data.decimals === validation.config.decimals,
      supply: BigInt(mintAccount.data.supply) === expectedSupply,
      mintAuthority: unwrapSolanaOption(mintAccount.data.mintAuthority, "mint authority") === expectedMintAuthority,
      freezeAuthority: unwrapSolanaOption(mintAccount.data.freezeAuthority, "freeze authority") === expectedFreezeAuthority,
      metadataMint: metadata.data.mint === mintAddress,
      metadataName: normalizeMetaplexPuffedString(metadata.data.name) === validation.config.name,
      metadataSymbol: normalizeMetaplexPuffedString(metadata.data.symbol) === validation.config.symbol,
      metadataUri: normalizeMetaplexPuffedString(metadata.data.uri) === validation.config.metadataUri,
      metadataUpdateAuthority: metadata.data.updateAuthority === expected.walletAddress,
      metadataMutable: metadata.data.isMutable === true
    };
    let associatedTokenAddress = null;
    if (expectedSupply > 0n) {
      [associatedTokenAddress] = await findAssociatedTokenPda({
        owner: recipientAddress,
        tokenProgram: TOKEN_PROGRAM_ADDRESS,
        mint: mintAddress
      });
      const tokenAccount = await fetchTokenImpl(client.rpc, associatedTokenAddress, { commitment: "finalized" });
      checks.recipientMint = tokenAccount.data.mint === mintAddress;
      checks.recipientOwner = tokenAccount.data.owner === recipientAddress;
      checks.recipientSupply = BigInt(tokenAccount.data.amount) === expectedSupply;
    }
    const verified = Object.values(checks).every(Boolean);
    return {
      status: verified ? "verified" : "verification-failed",
      signature,
      mintAddress,
      slot: status.slot,
      checks,
      associatedTokenAddress,
      recipientAddress,
      metadataAddress: metadataAddress[0],
      mintSupply: BigInt(mintAccount.data.supply).toString()
    };
  } finally {
    client[Symbol.dispose]?.();
  }
}
