import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import {
  compileTransactionMessage,
  assertIsTransactionMessageWithinSizeLimit,
  getBase64Decoder,
  getCompiledTransactionMessageEncoder,
  setTransactionMessageLifetimeUsingBlockhash,
  getSignatureFromTransaction,
  getBase64EncodedWireTransaction,
  signTransactionMessageWithSigners
} from "@solana/kit";
import {
  TOKEN_PROGRAM_ADDRESS,
  fetchMint,
  fetchToken,
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getMintToCheckedInstruction,
  getTokenSize
} from "@solana-program/token";
import { isValidSolanaPublicKey } from "./solana-token-config.mjs";
import { unwrapSolanaOption } from "./solana-token-state.mjs";
import {
  attachSolanaDevnetBlockhash,
  hasSufficientDevnetBalance,
  classifySolanaSignatureStatus,
  MAX_FINALIZATION_POLLS,
  FINALIZATION_POLL_INTERVAL_MS
} from "./solana-devnet-token-creation.mjs";
import { formatSolanaTokenAmount } from "./solana-devnet-asset-inspector.mjs";
import {
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_RPC_URL,
  verifySolanaDevnetEndpoint
} from "./solana-devnet-rpc.mjs";

const U64_MAX = (1n << 64n) - 1n;
const MAX_MINT_AMOUNT_INPUT = 512;

function createReadOnlyClient() {
  return createClient().use(solanaRpc({
    rpcUrl: SOLANA_DEVNET_RPC_URL,
    transactionConfig: {
      version: "legacy",
      estimateResourceLimits: false
    },
    skipPreflight: false
  }));
}

function requirePayer(client, expectedAddress) {
  if (!client?.payer || typeof client.payer.address !== "string") {
    throw new Error("Select an already connected Wallet Standard account before preparing minting.");
  }
  if (!isValidSolanaPublicKey(expectedAddress) || client.payer.address !== expectedAddress) {
    throw new Error("The selected transaction signer no longer matches the live Wallet Standard account.");
  }
  return client.payer;
}

/** Parse a human token amount without floating-point arithmetic. */
export function parseAdditionalMintAmount(value, decimals) {
  if (typeof value !== "string" || value.length > MAX_MINT_AMOUNT_INPUT
    || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    throw new TypeError("Enter a valid positive token amount using the mint's decimal precision.");
  }
  const text = value.trim();
  const parts = /^(\d+)(?:\.(\d+))?$/u.exec(text);
  if (!parts) throw new TypeError("Enter a positive decimal amount without commas or exponent notation.");
  const whole = parts[1];
  const fraction = parts[2] ?? "";
  if (fraction.length > decimals) {
    throw new RangeError("This token supports at most " + decimals + " decimal places.");
  }
  const scale = 10n ** BigInt(decimals);
  const fractionalUnits = fraction ? BigInt(fraction.padEnd(decimals, "0")) : 0n;
  const baseUnits = (BigInt(whole) * scale) + fractionalUnits;
  if (baseUnits <= 0n) throw new RangeError("The additional mint amount must be greater than zero.");
  if (baseUnits > U64_MAX) throw new RangeError("The additional mint amount exceeds the SPL u64 supply limit.");
  return Object.freeze({
    baseUnits,
    formatted: formatSolanaTokenAmount(baseUnits.toString(), decimals)
  });
}

function validateMintAuthority(mintData, signerAddress) {
  if (!mintData || mintData.isInitialized !== true) {
    throw new Error("The selected address is not an initialized Classic SPL mint.");
  }
  if (!Number.isInteger(mintData.decimals) || mintData.decimals < 0 || mintData.decimals > 255) {
    throw new Error("The mint has an invalid decimal configuration.");
  }
  const mintAuthority = unwrapSolanaOption(mintData.mintAuthority, "mint authority");
  if (mintAuthority !== signerAddress) {
    throw new Error(mintAuthority
      ? "The selected wallet is not this mint's current mint authority."
      : "Mint authority has been revoked. No additional supply can be minted.");
  }
  const supply = BigInt(mintData.supply);
  if (supply < 0n || supply > U64_MAX) {
    throw new Error("The current mint supply is outside the SPL u64 range.");
  }
  return { decimals: mintData.decimals, supply, mintAuthority };
}

async function readRecipientTokenAccount(client, ata, mintAddress, recipientAddress, decimals) {
  const response = await client.rpc.getAccountInfo(ata, {
    encoding: "jsonParsed",
    commitment: "finalized"
  }).send();
  const account = response?.value;
  if (!account) return Object.freeze({ exists: false, amount: 0n, state: null });
  const parsed = account.data?.parsed;
  const info = parsed?.info;
  if (account.owner !== TOKEN_PROGRAM_ADDRESS || account.executable !== false
    || account.data?.program !== "spl-token" || parsed?.type !== "account"
    || info?.mint !== mintAddress || info?.owner !== recipientAddress) {
    throw new Error("The recipient's associated token account did not match the selected Classic SPL mint and owner.");
  }
  if (info.tokenAmount?.decimals !== decimals
    || typeof info.tokenAmount.amount !== "string" || !/^\d{1,20}$/u.test(info.tokenAmount.amount)) {
    throw new Error("The recipient token account returned invalid decimals or raw amount data.");
  }
  if (info.state === "frozen") {
    throw new Error("The recipient token account is frozen. Unfreeze it with its current freeze authority before minting to it.");
  }
  if (info.state !== "initialized") {
    throw new Error("The recipient token account is not initialized.");
  }
  const amount = BigInt(info.tokenAmount.amount);
  if (amount > U64_MAX) throw new Error("The recipient token account amount exceeds the SPL u64 limit.");
  return Object.freeze({ exists: true, amount, state: info.state });
}

function assertDevnetIdentity(identity) {
  if (!identity?.verified || identity.network !== "solana-devnet"
    || identity.endpoint !== SOLANA_DEVNET_RPC_URL
    || identity.genesisHash !== SOLANA_DEVNET_GENESIS_HASH) {
    throw new Error("The fixed Solana DevNet endpoint could not be verified. No mint-management action was prepared or signed.");
  }
}

export async function prepareSolanaDevnetAdditionalMint(client, {
  mintAddress,
  recipientAddress,
  amount
}, expectedSignerAddress, {
  verifyEndpoint = verifySolanaDevnetEndpoint,
  fetchMintImpl = fetchMint,
  findAssociatedTokenPdaImpl = findAssociatedTokenPda,
  getCreateAssociatedTokenInstructionImpl = getCreateAssociatedTokenIdempotentInstructionAsync,
  getMintToCheckedInstructionImpl = getMintToCheckedInstruction
} = {}) {
  if (!isValidSolanaPublicKey(mintAddress)) {
    throw new TypeError("Enter a valid 32-byte Solana mint address.");
  }
  if (!isValidSolanaPublicKey(recipientAddress)) {
    throw new TypeError("Enter a valid 32-byte public recipient address.");
  }
  const payer = requirePayer(client, expectedSignerAddress);
  const identity = await verifyEndpoint();
  assertDevnetIdentity(identity);

  const mintAccount = await fetchMintImpl(client.rpc, mintAddress, { commitment: "finalized" });
  const authority = validateMintAuthority(mintAccount?.data, payer.address);
  const parsedAmount = parseAdditionalMintAmount(amount, authority.decimals);
  if (authority.supply + parsedAmount.baseUnits > U64_MAX) {
    throw new RangeError("The resulting mint supply would exceed the SPL u64 limit.");
  }
  const [associatedTokenAddress] = await findAssociatedTokenPdaImpl({
    owner: recipientAddress,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
    mint: mintAddress
  });
  if (!isValidSolanaPublicKey(associatedTokenAddress)) {
    throw new Error("The recipient associated token address could not be derived safely.");
  }
  const recipientAccount = await readRecipientTokenAccount(
    client, associatedTokenAddress, mintAddress, recipientAddress, authority.decimals
  );

  const instructions = [];
  let associatedTokenAccountRent = 0n;
  if (!recipientAccount.exists) {
    associatedTokenAccountRent = BigInt(await client.getMinimumBalance(getTokenSize()));
    instructions.push(await getCreateAssociatedTokenInstructionImpl({
      payer,
      ata: associatedTokenAddress,
      owner: recipientAddress,
      mint: mintAddress,
      tokenProgram: TOKEN_PROGRAM_ADDRESS
    }));
  }
  instructions.push(getMintToCheckedInstructionImpl({
    mint: mintAddress,
    token: associatedTokenAddress,
    mintAuthority: payer,
    amount: parsedAmount.baseUnits,
    decimals: authority.decimals
  }));

  const plannedMessage = await client.planTransaction(instructions);
  const { value: latestBlockhash } = await client.rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
  const transactionMessage = attachSolanaDevnetBlockhash(plannedMessage, latestBlockhash);
  assertIsTransactionMessageWithinSizeLimit(transactionMessage);
  const compiledMessage = compileTransactionMessage(transactionMessage);
  const messageBytes = getCompiledTransactionMessageEncoder().encode(compiledMessage);
  const base64Message = getBase64Decoder().decode(messageBytes);
  const feeResponse = await client.rpc.getFeeForMessage(base64Message, { commitment: "confirmed" }).send();
  if (feeResponse.value === null) {
    throw new Error("DevNet could not quote the exact mint-management transaction. No wallet signature was requested.");
  }
  const lastValidBlockHeight = latestBlockhash.lastValidBlockHeight;
  if (lastValidBlockHeight === undefined || lastValidBlockHeight === null) {
    throw new Error("The mint-management transaction has no verifiable blockhash expiry.");
  }
  const currentBlockHeight = await client.rpc.getBlockHeight({ commitment: "confirmed" }).send();
  if (currentBlockHeight > lastValidBlockHeight) {
    throw new Error("The mint-management quote expired before review. Prepare a fresh quote.");
  }
  const networkFee = BigInt(feeResponse.value);
  const totalRequired = associatedTokenAccountRent + networkFee;
  const balanceResponse = await client.rpc.getBalance(payer.address, { commitment: "confirmed" }).send();
  const walletBalance = BigInt(balanceResponse.value);
  return {
    status: "prepared",
    client,
    walletAddress: payer.address,
    mintAddress,
    recipientAddress,
    associatedTokenAddress,
    decimals: authority.decimals,
    currentSupply: authority.supply,
    additionalSupply: parsedAmount.baseUnits,
    additionalAmount: parsedAmount.formatted,
    expectedSupply: authority.supply + parsedAmount.baseUnits,
    currentRecipientBalance: recipientAccount.amount,
    recipientAccountExisted: recipientAccount.exists,
    instructions,
    transactionMessage,
    lastValidBlockHeight,
    quote: {
      associatedTokenAccountRent,
      networkFee,
      totalRequired,
      walletBalance,
      sufficientFunds: hasSufficientDevnetBalance(walletBalance, totalRequired)
    }
  };
}

export function matchesFinalizedAdditionalMintInstruction(instructions, expected) {
  if (!Array.isArray(instructions) || !expected
    || typeof expected.mintAddress !== "string"
    || typeof expected.associatedTokenAddress !== "string"
    || typeof expected.walletAddress !== "string"
    || !Number.isInteger(expected.decimals)
    || typeof expected.additionalSupply !== "bigint") {
    return false;
  }
  return instructions.some((instruction) => {
    const info = instruction?.parsed?.info;
    const amount = info?.amount ?? info?.tokenAmount?.amount;
    const decimals = info?.decimals ?? info?.tokenAmount?.decimals;
    // The SPL Token RPC parser names the MintToChecked signer field
    // "mintAuthority". Accept "authority" only as a legacy parser alias.
    const authority = info?.mintAuthority ?? info?.authority;
    return instruction?.program === "spl-token"
      && instruction.parsed?.type === "mintToChecked"
      && info?.mint === expected.mintAddress
      && info?.account === expected.associatedTokenAddress
      && authority === expected.walletAddress
      && String(amount) === expected.additionalSupply.toString()
      && Number(decimals) === expected.decimals;
  });
}

async function getFinalizedMintInstruction(client, signature, expected) {
  const result = await client.rpc.getTransaction(signature, {
    commitment: "finalized",
    encoding: "jsonParsed",
    maxSupportedTransactionVersion: 0
  }).send();
  if (!result || !result.meta || result.meta.err !== null) return { verified: false, reason: "The finalized transaction details are unavailable or contain an error." };
  const instructions = result.transaction?.message?.instructions;
  if (!Array.isArray(instructions)) return { verified: false, reason: "The finalized transaction has no readable instruction list." };
  const matched = matchesFinalizedAdditionalMintInstruction(instructions, expected);
  return {
    verified: matched,
    reason: matched ? null : "The finalized transaction did not contain the exact reviewed mintToChecked instruction."
  };
}

async function waitForFinalized(client, signature) {
  for (let attempt = 0; attempt < MAX_FINALIZATION_POLLS; attempt += 1) {
    const result = await client.rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }).send();
    const status = result.value?.[0];
    const classification = classifySolanaSignatureStatus(status);
    if (classification === "failed") return { status: "failed", error: status.err, slot: status.slot ?? null };
    if (classification === "finalized") return { status: "finalized", slot: status.slot };
    await new Promise((resolve) => setTimeout(resolve, FINALIZATION_POLL_INTERVAL_MS));
  }
  return { status: "pending" };
}

function isLiveMintAuthority(mintData, signerAddress, decimals) {
  return Boolean(mintData?.isInitialized === true
    && mintData.decimals === decimals
    && unwrapSolanaOption(mintData.mintAuthority, "mint authority") === signerAddress);
}

export async function executeSolanaDevnetAdditionalMint(prepared, {
  onSigned,
  onNotSubmitted,
  isAuthorized,
  verifyEndpoint = verifySolanaDevnetEndpoint,
  fetchMintImpl = fetchMint,
  getFinalizedMintInstructionImpl = getFinalizedMintInstruction,
  fetchTokenImpl = fetchToken,
  signTransactionMessageWithSignersImpl = signTransactionMessageWithSigners,
  getSignatureFromTransactionImpl = getSignatureFromTransaction,
  getBase64EncodedWireTransactionImpl = getBase64EncodedWireTransaction
} = {}) {
  if (!prepared || prepared.status !== "prepared") {
    throw new Error("No fresh mint-management review is available. Prepare and review a new transaction.");
  }
  if (typeof onSigned !== "function" || typeof isAuthorized !== "function") {
    throw new Error("Token Studio requires a recovery-record callback and live authorization guard before minting.");
  }
  try {
    assertDevnetIdentity(await verifyEndpoint());
    const blockHeight = await prepared.client.rpc.getBlockHeight({ commitment: "confirmed" }).send();
    if (blockHeight > prepared.lastValidBlockHeight) {
      prepared.status = "expired";
      throw new Error("The mint-management quote expired. Prepare and review a new transaction.");
    }
    if (!isAuthorized({ requireRecoveryRecord: false })) {
      prepared.status = "invalidated";
      throw new Error("The selected live wallet session is no longer authorized. No signature was requested.");
    }
    const mintNow = await fetchMintImpl(prepared.client.rpc, prepared.mintAddress, { commitment: "finalized" });
    if (!isLiveMintAuthority(mintNow?.data, prepared.walletAddress, prepared.decimals)
      || BigInt(mintNow.data.supply) !== prepared.currentSupply) {
      prepared.status = "invalidated";
      throw new Error("The mint authority, decimals or total supply changed after the quote. Inspect the mint and prepare a fresh review.");
    }
    const ataNow = await prepared.client.rpc.getAccountInfo(prepared.associatedTokenAddress, {
      encoding: "jsonParsed",
      commitment: "finalized"
    }).send();
    const recipientExistsNow = Boolean(ataNow?.value);
    if (recipientExistsNow !== prepared.recipientAccountExisted) {
      prepared.status = "invalidated";
      throw new Error("The recipient token account changed after the quote. Prepare and review a fresh transaction.");
    }
    if (recipientExistsNow) {
      const accountData = ataNow.value.data;
      const data = accountData?.parsed;
      const info = data?.info;
      const liveRecipientAmount = info?.tokenAmount?.amount;
      if (ataNow.value.owner !== TOKEN_PROGRAM_ADDRESS || ataNow.value.executable !== false
        || accountData?.program !== "spl-token" || data?.type !== "account"
        || info?.mint !== prepared.mintAddress || info?.owner !== prepared.recipientAddress
        || info?.state !== "initialized" || info.tokenAmount?.decimals !== prepared.decimals
        || typeof liveRecipientAmount !== "string" || !/^\d{1,20}$/u.test(liveRecipientAmount)
        || BigInt(liveRecipientAmount) > U64_MAX
        || BigInt(liveRecipientAmount) !== prepared.currentRecipientBalance) {
        prepared.status = "invalidated";
        throw new Error("The recipient token account identity, state or balance changed after review. Inspect the account and prepare a fresh quote.");
      }
    }
    if (!isAuthorized({ requireRecoveryRecord: false })) {
      prepared.status = "invalidated";
      throw new Error("The selected wallet, mint authority or project state changed during final pre-sign checks. No signature was requested.");
    }
    const balance = await prepared.client.rpc.getBalance(prepared.walletAddress, { commitment: "confirmed" }).send();
    if (!hasSufficientDevnetBalance(balance.value, prepared.quote.totalRequired)) {
      prepared.quote.walletBalance = BigInt(balance.value);
      prepared.quote.sufficientFunds = false;
      prepared.status = "invalidated";
      throw Object.assign(new Error("The transaction-signing wallet balance is now below the reviewed rent and fee requirement. Prepare a fresh quote."), {
        code: "INSUFFICIENT_DEVNET_BALANCE"
      });
    }
    if (!isAuthorized({ requireRecoveryRecord: false })) {
      prepared.status = "invalidated";
      throw new Error("The live mint authority session changed while refreshing the wallet balance. No signature was requested.");
    }
    prepared.status = "signing";
    let signed;
    try {
      signed = await signTransactionMessageWithSignersImpl(prepared.transactionMessage);
    } catch (error) {
      prepared.status = "prepared";
      throw error;
    }
    const signature = getSignatureFromTransactionImpl(signed);
    prepared.signature = signature;
    prepared.status = "signed";
    const record = {
      version: 1,
      action: "mint-additional-supply",
      network: "solana-devnet",
      signature,
      mintAddress: prepared.mintAddress,
      recipientAddress: prepared.recipientAddress,
      associatedTokenAddress: prepared.associatedTokenAddress,
      signerAddress: prepared.walletAddress,
      decimals: prepared.decimals,
      currentSupply: prepared.currentSupply.toString(),
      additionalSupply: prepared.additionalSupply.toString(),
      expectedSupply: prepared.expectedSupply.toString(),
      lastValidBlockHeight: String(prepared.lastValidBlockHeight)
    };
    let persisted = false;
    try { persisted = onSigned(record) === true; } catch { persisted = false; }
    if (!persisted) {
      // No RPC call has been made. Retry only the public disposition write so
      // a partial recovery-store failure cannot leave a stale ambiguous record.
      let markedNotSubmitted = false;
      try {
        markedNotSubmitted = typeof onNotSubmitted === "function"
          && onNotSubmitted({ ...record, submissionDisposition: "not-submitted" }) === true;
      } catch { markedNotSubmitted = false; }
      if (markedNotSubmitted) {
        prepared.status = "not-submitted";
        return { status: "not-submitted", signature, mintAddress: prepared.mintAddress };
      }
      prepared.status = "signed-not-submitted";
      return { status: "signed-not-submitted", reason: "recovery-record-not-saved", signature, mintAddress: prepared.mintAddress };
    }
    let authorizedAfterPersistence = false;
    try {
      authorizedAfterPersistence = isAuthorized({ requireRecoveryRecord: true, record }) === true;
    } catch { authorizedAfterPersistence = false; }
    if (!authorizedAfterPersistence) {
      // This path returns before the only sendTransaction call. Persist an
      // explicit local disposition so reload recovery can safely distinguish
      // this known-not-broadcast transaction from an ambiguous submission.
      let markedNotSubmitted = false;
      try {
        markedNotSubmitted = typeof onNotSubmitted === "function"
          && onNotSubmitted({ ...record, submissionDisposition: "not-submitted" }) === true;
      } catch { markedNotSubmitted = false; }
      if (markedNotSubmitted) {
        prepared.status = "not-submitted";
        return { status: "not-submitted", signature, mintAddress: prepared.mintAddress };
      }
      prepared.status = "signed-not-submitted";
      return {
        status: "signed-not-submitted",
        reason: "session-changed-recovery-not-marked",
        signature,
        mintAddress: prepared.mintAddress
      };
    }
    const wire = getBase64EncodedWireTransactionImpl(signed);
    let rpcSignature = null;
    try {
      rpcSignature = await prepared.client.rpc.sendTransaction(wire, {
        encoding: "base64",
        skipPreflight: false,
        preflightCommitment: "confirmed",
        maxRetries: 3
      }).send();
    } catch (error) {
      prepared.status = "submission-uncertain";
    }
    if (rpcSignature && rpcSignature !== signature) {
      prepared.status = "submission-uncertain";
      return { status: "submission-uncertain", signature, mintAddress: prepared.mintAddress, error: "The RPC signature did not match the locally signed transaction." };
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
    const transactionCheck = await getFinalizedMintInstructionImpl(prepared.client, signature, prepared);
    if (!transactionCheck?.verified) {
      prepared.status = "verification-failed";
      return {
        status: "verification-failed",
        signature,
        mintAddress: prepared.mintAddress,
        finality,
        verificationError: transactionCheck?.reason ?? "The finalized mint instruction could not be verified."
      };
    }
    const finalMint = await fetchMintImpl(prepared.client.rpc, prepared.mintAddress, { commitment: "finalized" });
    if (finalMint.data.decimals !== prepared.decimals
      || BigInt(finalMint.data.supply) < prepared.expectedSupply
      || BigInt(finalMint.data.supply) > U64_MAX) {
      prepared.status = "verification-failed";
      return {
        status: "verification-failed",
        signature,
        mintAddress: prepared.mintAddress,
        finality,
        verificationError: "The finalized mint's decimals, current authority or resulting supply does not satisfy the reviewed transaction."
      };
    }
    const recipientTokenAccount = await fetchTokenImpl(
      prepared.client.rpc,
      prepared.associatedTokenAddress,
      { commitment: "finalized" }
    );
    const recipientTokenData = recipientTokenAccount?.data;
    if (recipientTokenData?.mint !== prepared.mintAddress
      || recipientTokenData?.owner !== prepared.recipientAddress
      || BigInt(recipientTokenData.amount) > U64_MAX) {
      prepared.status = "verification-failed";
      return {
        status: "verification-failed",
        signature,
        mintAddress: prepared.mintAddress,
        finality,
        verificationError: "The finalized recipient token account did not match the reviewed mint and owner."
      };
    }
    prepared.status = "verified";
    return {
      status: "verified",
      signature,
      mintAddress: prepared.mintAddress,
      recipientAddress: prepared.recipientAddress,
      recipientBalanceBaseUnits: BigInt(recipientTokenData.amount).toString(),
      additionalSupply: prepared.additionalSupply.toString(),
      finalSupply: BigInt(finalMint.data.supply).toString(),
      finality
    };
  } catch (error) {
    if (prepared.status === "prepared") throw error;
    throw error;
  }
}

/** Reconcile a previously signed additional-supply transaction; this never submits. */
export function validateAdditionalMintRecoveryRecord(record) {
  const allowedFields = new Set([
    "version", "action", "network", "signature", "mintAddress",
    "recipientAddress", "associatedTokenAddress", "signerAddress",
    "decimals", "currentSupply", "additionalSupply", "expectedSupply",
    "lastValidBlockHeight", "submissionDisposition"
  ]);
  if (!record || typeof record !== "object" || Array.isArray(record)
    || Object.keys(record).some((key) => !allowedFields.has(key))
    || record.action !== "mint-additional-supply"
    || record.version !== 1 || record.network !== "solana-devnet"
    || typeof record.signature !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/u.test(record.signature)
    || !isValidSolanaPublicKey(record.mintAddress)
    || !isValidSolanaPublicKey(record.recipientAddress)
    || !isValidSolanaPublicKey(record.associatedTokenAddress)
    || !isValidSolanaPublicKey(record.signerAddress)
    || typeof record.currentSupply !== "string" || !/^(?:0|[1-9]\d{0,19})$/u.test(record.currentSupply)
    || typeof record.additionalSupply !== "string" || !/^[1-9]\d{0,19}$/u.test(record.additionalSupply)
    || typeof record.expectedSupply !== "string" || !/^(?:0|[1-9]\d{0,19})$/u.test(record.expectedSupply)
    || typeof record.lastValidBlockHeight !== "string" || !/^\d{1,20}$/u.test(record.lastValidBlockHeight)
    || !Number.isInteger(record.decimals) || record.decimals < 0 || record.decimals > 255) {
    throw new Error("The saved additional-mint recovery record is invalid. Keep management locked and inspect the signature manually.");
  }
  if (record.submissionDisposition !== undefined
    && record.submissionDisposition !== "not-submitted") {
    throw new Error("The saved additional-mint recovery disposition is invalid. Keep management locked.");
  }
  const currentSupply = BigInt(record.currentSupply);
  const additionalSupply = BigInt(record.additionalSupply);
  const expectedSupply = BigInt(record.expectedSupply);
  if (currentSupply > U64_MAX || additionalSupply > U64_MAX
    || currentSupply + additionalSupply !== expectedSupply || expectedSupply > U64_MAX) {
    throw new Error("The saved additional-mint recovery record has inconsistent supply values. Keep management locked.");
  }
  return Object.freeze({ ...record });
}

export async function inspectSolanaDevnetAdditionalMintSubmission(record, {
  verifyEndpoint = verifySolanaDevnetEndpoint,
  createClientImpl = createReadOnlyClient,
  getFinalizedMintInstructionImpl = getFinalizedMintInstruction,
  fetchMintImpl = fetchMint,
  fetchTokenImpl = fetchToken
} = {}) {
  record = validateAdditionalMintRecoveryRecord(record);
  if (record.submissionDisposition === "not-submitted") {
    return { status: "not-submitted", signature: record.signature, mintAddress: record.mintAddress };
  }
  assertDevnetIdentity(await verifyEndpoint());
  const client = createClientImpl();
  try {
    const statusResponse = await client.rpc.getSignatureStatuses([record.signature], {
      searchTransactionHistory: true
    }).send();
    if (!statusResponse || typeof statusResponse !== "object" || Array.isArray(statusResponse)
      || !Array.isArray(statusResponse.value) || statusResponse.value.length !== 1) {
      return { status: "unknown", signature: record.signature, mintAddress: record.mintAddress };
    }
    const status = statusResponse.value[0];
    if (status === undefined) return { status: "unknown", signature: record.signature, mintAddress: record.mintAddress };
    const classification = classifySolanaSignatureStatus(status);
    if (classification === "failed") return { status: "failed", signature: record.signature, mintAddress: record.mintAddress };
    if (classification === "pending") return { status: "pending", signature: record.signature, mintAddress: record.mintAddress };
    if (classification === "unknown" && status !== null) return { status: "unknown", signature: record.signature, mintAddress: record.mintAddress };
    if (status === null) {
      // Blockhash expiry plus missing RPC history does not prove non-landing.
      // The transaction may have landed before this RPC pruned its history.
      // Keep the recovery record locked unless the finalized transaction can be found.
      const transaction = await client.rpc.getTransaction(record.signature, {
        commitment: "finalized",
        encoding: "jsonParsed",
        maxSupportedTransactionVersion: 0
      }).send();
      if (!transaction) {
        return { status: "unknown", signature: record.signature, mintAddress: record.mintAddress };
      }
    }
    const check = await getFinalizedMintInstructionImpl(client, record.signature, {
      mintAddress: record.mintAddress,
      associatedTokenAddress: record.associatedTokenAddress,
      walletAddress: record.signerAddress,
      additionalSupply: BigInt(record.additionalSupply),
      decimals: record.decimals
    });
    if (!check?.verified) {
      return {
        status: "verification-failed",
        signature: record.signature,
        mintAddress: record.mintAddress,
        error: check?.reason ?? "The exact mint instruction could not be verified."
      };
    }
    const mint = await fetchMintImpl(client.rpc, record.mintAddress, { commitment: "finalized" });
    if (mint.data.decimals !== record.decimals) {
      return { status: "verification-failed", signature: record.signature, mintAddress: record.mintAddress, error: "The mint decimals differ from the saved transaction review." };
    }
    const finalSupply = BigInt(mint.data.supply);
    if (finalSupply < BigInt(record.expectedSupply)) {
      return {
        status: "verification-failed",
        signature: record.signature,
        mintAddress: record.mintAddress,
        error: "The finalized mint supply is below the expected post-mint supply."
      };
    }
    const recipientTokenAccount = await fetchTokenImpl(
      client.rpc,
      record.associatedTokenAddress,
      { commitment: "finalized" }
    );
    if (recipientTokenAccount?.data?.mint !== record.mintAddress
      || recipientTokenAccount?.data?.owner !== record.recipientAddress
      || BigInt(recipientTokenAccount.data.amount) > U64_MAX) {
      return {
        status: "verification-failed",
        signature: record.signature,
        mintAddress: record.mintAddress,
        error: "The finalized recipient token account did not match the saved mint and recipient."
      };
    }
    return {
      status: "verified",
      signature: record.signature,
      mintAddress: record.mintAddress,
      recipientAddress: record.recipientAddress,
      recipientBalanceBaseUnits: BigInt(recipientTokenAccount.data.amount).toString(),
      additionalSupply: record.additionalSupply,
      finalSupply: finalSupply.toString()
    };
  } finally {
    client?.[Symbol.dispose]?.();
  }
}
