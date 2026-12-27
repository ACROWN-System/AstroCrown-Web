import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { isValidSolanaPublicKey } from "./solana-token-config.mjs";
import {
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_RPC_URL,
  verifySolanaDevnetEndpoint
} from "./solana-devnet-rpc.mjs";
import { formatSolanaTokenAmount } from "./solana-devnet-asset-inspector.mjs";

const READ_COMMITMENT = "finalized";
const U64_MAX = (1n << 64n) - 1n;
const MAX_TOKEN_ACCOUNTS = 1024;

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

function normalizeSlot(value) {
  if (typeof value === "bigint" && value >= 0n) return value.toString();
  if (Number.isSafeInteger(value) && value >= 0) return String(value);
  throw new Error("Solana DevNet returned an invalid context slot for the balance query.");
}

function normalizeTimestamp(value) {
  const date = value === undefined ? new Date() : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error("The token balance read timestamp is invalid.");
  }
  return date.toISOString();
}

function parseAccount(record, ownerAddress, mintAddress, decimals) {
  if (!record || typeof record !== "object" || Array.isArray(record)
    || !isValidSolanaPublicKey(record.pubkey)) {
    throw new Error("Solana DevNet returned a token account with an invalid public key.");
  }
  const account = record.account;
  if (!account || typeof account !== "object" || Array.isArray(account)
    || account.owner !== TOKEN_PROGRAM_ADDRESS || account.executable !== false) {
    throw new Error("A returned token account is not owned by the Classic SPL Token Program.");
  }
  const data = account.data;
  if (!data || typeof data !== "object" || Array.isArray(data)
    || data.program !== "spl-token" || data.parsed?.type !== "account") {
    throw new Error("Solana DevNet did not return a parsed Classic SPL token account. The balance cannot be verified.");
  }
  const info = data.parsed.info;
  const tokenAmount = info?.tokenAmount;
  if (!info || info.owner !== ownerAddress || info.mint !== mintAddress) {
    throw new Error("A returned token account owner or mint did not match the requested public addresses.");
  }
  if (!tokenAmount || tokenAmount.decimals !== decimals
    || typeof tokenAmount.amount !== "string" || !/^\d{1,20}$/u.test(tokenAmount.amount)) {
    throw new Error("Solana DevNet returned an invalid token amount or decimals value.");
  }
  if (!["initialized", "frozen"].includes(info.state)) {
    throw new Error("A returned token account has an unsupported state.");
  }
  const amount = BigInt(tokenAmount.amount);
  if (amount > U64_MAX) throw new Error("A token account amount exceeds the SPL u64 limit.");
  return Object.freeze({
    address: record.pubkey,
    amountBaseUnits: amount.toString(),
    amount: formatSolanaTokenAmount(amount.toString(), decimals),
    state: info.state
  });
}

/**
 * Fetch a public owner's Classic SPL balance for one previously verified
 * Solana DevNet mint. No wallet, signer, transaction or payment is involved.
 * The mint inspection must be a fresh successful result from the asset inspector.
 */
export async function inspectSolanaDevnetOwnerTokenBalance(ownerAddress, mintInspection, {
  verifyEndpoint = verifySolanaDevnetEndpoint,
  createClientImpl = createReadOnlyClient,
  now = () => new Date()
} = {}) {
  const owner = typeof ownerAddress === "string" ? ownerAddress.trim() : "";
  if (!isValidSolanaPublicKey(owner)) {
    throw new TypeError("Enter a valid 32-byte Solana owner address in Base58.");
  }
  if (!mintInspection || mintInspection.status !== "verified"
    || mintInspection.network !== "solana-devnet"
    || mintInspection.programAddress !== TOKEN_PROGRAM_ADDRESS
    || mintInspection.initialized !== true
    || !isValidSolanaPublicKey(mintInspection.mintAddress)
    || typeof mintInspection.supplyBaseUnits !== "string"
    || !/^\d{1,20}$/u.test(mintInspection.supplyBaseUnits)
    || !Number.isInteger(mintInspection.decimals)
    || mintInspection.decimals < 0 || mintInspection.decimals > 255) {
    throw new Error("Inspect and verify a Classic SPL mint on Solana DevNet before checking an owner's balance.");
  }
  if (BigInt(mintInspection.supplyBaseUnits) > U64_MAX) {
    throw new Error("The verified SPL mint supply exceeds the token standard's u64 amount limit.");
  }

  const identity = await verifyEndpoint();
  if (!identity?.verified || identity.network !== "solana-devnet"
    || identity.genesisHash !== SOLANA_DEVNET_GENESIS_HASH
    || identity.endpoint !== SOLANA_DEVNET_RPC_URL) {
    throw new Error("The fixed RPC endpoint did not pass Solana DevNet identity verification. No token balance was requested.");
  }

  const client = createClientImpl();
  try {
    const response = await client.rpc.getTokenAccountsByOwner(
      owner,
      { mint: mintInspection.mintAddress },
      { encoding: "jsonParsed", commitment: READ_COMMITMENT }
    ).send();
    if (!response || !Array.isArray(response.value)) {
      throw new Error("Solana DevNet returned an invalid token-account response. No balance is displayed.");
    }
    if (response.value.length > MAX_TOKEN_ACCOUNTS) {
      throw new Error("This address has more than 1,024 token accounts for the selected mint. The result is not truncated; the balance is withheld.");
    }

    const tokenAccounts = response.value.map((record) => (
      parseAccount(record, owner, mintInspection.mintAddress, mintInspection.decimals)
    ));
    const accountAddresses = new Set();
    let total = 0n;
    let frozenAccountCount = 0;
    for (const account of tokenAccounts) {
      if (accountAddresses.has(account.address)) {
        throw new Error("Solana DevNet returned a duplicate token-account address. The balance is withheld.");
      }
      accountAddresses.add(account.address);
      total += BigInt(account.amountBaseUnits);
      if (account.state === "frozen") frozenAccountCount += 1;
    }

    const supply = BigInt(mintInspection.supplyBaseUnits);
    if (total > supply) {
      throw new Error("The returned owner balance exceeds the verified mint supply. The balance is withheld.");
    }
    const slot = normalizeSlot(response.context?.slot);
    const checkedAt = normalizeTimestamp(now());
    return Object.freeze({
      status: tokenAccounts.length === 0 || total === 0n ? "zero-balance" : "verified",
      network: "solana-devnet",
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
      explorerUrl: "https://explorer.solana.com/address/" + encodeURIComponent(owner) + "?cluster=devnet"
    });
  } finally {
    client?.[Symbol.dispose]?.();
  }
}
