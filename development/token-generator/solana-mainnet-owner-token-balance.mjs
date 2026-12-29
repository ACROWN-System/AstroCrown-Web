import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { isValidSolanaPublicKey } from "./solana-token-config.mjs";
import { formatSolanaTokenAmount } from "./solana-devnet-asset-inspector.mjs";
import { createSolanaMainnetReadClient } from "./solana-mainnet-read-client.mjs";

const U64_MAX = (1n << 64n) - 1n;
const MAX_TOKEN_ACCOUNTS = 1024;
const WORKSPACE_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

function normalizeSlot(value) {
  if (typeof value === "bigint" && value >= 0n) return value.toString();
  if (Number.isSafeInteger(value) && value >= 0) return String(value);
  throw new Error("Solana Mainnet Beta returned an invalid context slot for the balance query.");
}

function normalizeTimestamp(value) {
  const date = value === undefined ? new Date() : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error("The Mainnet token balance read timestamp is invalid.");
  }
  return date.toISOString();
}

function parseAccount(record, ownerAddress, mintAddress, decimals) {
  if (!record || typeof record !== "object" || Array.isArray(record)
      || !isValidSolanaPublicKey(record.pubkey)) {
    throw new Error("Solana Mainnet Beta returned a token account with an invalid public key.");
  }
  const account = record.account;
  if (!account || typeof account !== "object" || Array.isArray(account)
      || account.owner !== TOKEN_PROGRAM_ADDRESS || account.executable !== false) {
    throw new Error("A returned Mainnet token account is not owned by the Classic SPL Token Program.");
  }
  const data = account.data;
  if (!data || typeof data !== "object" || Array.isArray(data)
      || data.program !== "spl-token" || data.parsed?.type !== "account") {
    throw new Error("Solana Mainnet Beta did not return a parsed Classic SPL token account. The balance cannot be verified.");
  }
  const info = data.parsed.info;
  const tokenAmount = info?.tokenAmount;
  if (!info || info.owner !== ownerAddress || info.mint !== mintAddress) {
    throw new Error("A returned Mainnet token account owner or mint did not match the requested public addresses.");
  }
  if (!tokenAmount || tokenAmount.decimals !== decimals
      || typeof tokenAmount.amount !== "string" || !/^\d{1,20}$/u.test(tokenAmount.amount)) {
    throw new Error("Solana Mainnet Beta returned an invalid token amount or decimals value.");
  }
  if (info.state !== "initialized" && info.state !== "frozen") {
    throw new Error("A returned Mainnet token account has an unsupported state.");
  }
  const amount = BigInt(tokenAmount.amount);
  if (amount > U64_MAX) {
    throw new Error("A Mainnet token account amount exceeds the SPL u64 limit.");
  }
  return Object.freeze({
    address: record.pubkey,
    amountBaseUnits: amount.toString(),
    amount: formatSolanaTokenAmount(amount.toString(), decimals),
    state: info.state
  });
}

/**
 * Fetch a public owner's Classic SPL balance for one previously verified
 * Solana Mainnet Beta mint. The read client verifies Mainnet identity before
 * each authenticated Worker read. No wallet, signer, transaction or payment
 * is involved.
 *
 * The RPC query is filtered to the exact mint and uses jsonParsed/finalized.
 * Every returned account is revalidated; oversized or malformed results are
 * withheld in full rather than truncated or partially summed.
 */
export async function inspectSolanaMainnetOwnerTokenBalance(ownerAddress, mintInspection, {
  workspaceId,
  signal,
  createReadClientImpl = createSolanaMainnetReadClient,
  now = () => new Date()
} = {}) {
  const owner = typeof ownerAddress === "string" ? ownerAddress.trim() : "";
  if (!isValidSolanaPublicKey(owner)) {
    throw new TypeError("Enter a valid 32-byte Solana owner address in Base58.");
  }
  if (!mintInspection || mintInspection.status !== "verified"
      || mintInspection.network !== "solana-mainnet-beta"
      || mintInspection.programAddress !== TOKEN_PROGRAM_ADDRESS
      || mintInspection.initialized !== true
      || !isValidSolanaPublicKey(mintInspection.mintAddress)
      || !Number.isInteger(mintInspection.decimals)
      || mintInspection.decimals < 0 || mintInspection.decimals > 255) {
    throw new Error("Inspect and verify a Classic SPL mint on Solana Mainnet Beta before checking an owner's balance.");
  }
  if (typeof workspaceId !== "string" || !WORKSPACE_ID_PATTERN.test(workspaceId)) {
    throw new TypeError("An active AstroCrown Account workspace is required for Mainnet token balance inspection.");
  }
  if (signal !== undefined && (
    !signal ||
    typeof signal.aborted !== "boolean" ||
    typeof signal.addEventListener !== "function" ||
    typeof signal.removeEventListener !== "function"
  )) {
    throw new TypeError("The Mainnet token-balance abort signal is invalid.");
  }
  if (signal?.aborted) throw new Error("Mainnet token balance inspection was cancelled.");

  const client = createReadClientImpl({ workspaceId });
  try {
    const response = await client.getTokenAccountsByOwner(
      owner,
      mintInspection.mintAddress,
      { signal }
    );
    if (signal?.aborted) throw new Error("Mainnet token balance inspection was cancelled.");
    if (!response || !Array.isArray(response.value)) {
      throw new Error("Solana Mainnet Beta returned an invalid token-account response. No balance is displayed.");
    }
    if (response.value.length > MAX_TOKEN_ACCOUNTS) {
      throw new Error("This address has more than 1,024 Mainnet token accounts for the selected mint. The result is not truncated; the balance is withheld.");
    }

    const tokenAccounts = response.value.map((record) => (
      parseAccount(record, owner, mintInspection.mintAddress, mintInspection.decimals)
    ));
    const accountAddresses = new Set();
    let total = 0n;
    let frozenAccountCount = 0;
    for (const account of tokenAccounts) {
      if (accountAddresses.has(account.address)) {
        throw new Error("Solana Mainnet Beta returned a duplicate token-account address. The balance is withheld.");
      }
      accountAddresses.add(account.address);
      total += BigInt(account.amountBaseUnits);
      if (total > U64_MAX) {
        throw new Error("The aggregated Mainnet token balance exceeds the SPL u64 supply limit.");
      }
      if (account.state === "frozen") frozenAccountCount += 1;
    }

    const slot = normalizeSlot(response.context?.slot);
    const checkedAt = normalizeTimestamp(now());
    return Object.freeze({
      status: tokenAccounts.length === 0 || total === 0n ? "zero-balance" : "verified",
      network: "solana-mainnet-beta",
      ownerAddress: owner,
      mintAddress: mintInspection.mintAddress,
      balanceBaseUnits: total.toString(),
      balance: formatSolanaTokenAmount(total.toString(), mintInspection.decimals),
      decimals: mintInspection.decimals,
      tokenAccountCount: tokenAccounts.length,
      frozenAccountCount,
      tokenAccounts: Object.freeze(tokenAccounts),
      slot,
      checkedAt,
      explorerUrl: "https://explorer.solana.com/address/" + encodeURIComponent(owner)
    });
  } finally {
    client?.[Symbol.dispose]?.();
  }
}
