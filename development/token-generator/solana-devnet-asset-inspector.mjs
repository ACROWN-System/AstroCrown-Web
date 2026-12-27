import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { TOKEN_PROGRAM_ADDRESS, fetchMint } from "@solana-program/token";
import { fetchMetadata, findMetadataPda } from "@metaplex-foundation/mpl-token-metadata-kit";
import { isValidSolanaPublicKey } from "./solana-token-config.mjs";
import { unwrapSolanaOption } from "./solana-token-state.mjs";
import {
  SOLANA_DEVNET_GENESIS_HASH,
  SOLANA_DEVNET_RPC_URL,
  verifySolanaDevnetEndpoint
} from "./solana-devnet-rpc.mjs";

const READ_COMMITMENT = "finalized";

function normalizePuffedString(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\u0000+$/u, "");
}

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

/**
 * Inspect a Classic SPL mint on the fixed official Solana DevNet.
 * This module is deliberately read-only: it has no wallet, signer,
 * transaction-builder or submission dependency.
 *
 * All dependencies that contact the network are injectable for deterministic
 * tests; production callers should omit the options.
 */
export async function inspectSolanaDevnetMint(mintAddress, {
  verifyEndpoint = verifySolanaDevnetEndpoint,
  createClientImpl = createReadOnlyClient,
  fetchMintImpl = fetchMint,
  findMetadataPdaImpl = findMetadataPda,
  fetchMetadataImpl = fetchMetadata,
  now = () => new Date()
} = {}) {
  const address = typeof mintAddress === "string" ? mintAddress.trim() : "";
  if (!isValidSolanaPublicKey(address)) {
    throw new TypeError("Enter a valid 32-byte Solana mint address in Base58.");
  }

  const identity = await verifyEndpoint();
  if (!identity?.verified
    || identity.network !== "solana-devnet"
    || identity.genesisHash !== SOLANA_DEVNET_GENESIS_HASH
    || identity.endpoint !== SOLANA_DEVNET_RPC_URL) {
    throw new Error("The fixed RPC endpoint did not pass Solana DevNet identity verification. No mint details were requested.");
  }

  const client = createClientImpl();
  try {
    const accountResponse = await client.rpc.getAccountInfo(address, {
      encoding: "base64",
      commitment: READ_COMMITMENT
    }).send();
    const mintAccountInfo = accountResponse?.value ?? null;

    if (!mintAccountInfo) {
      return Object.freeze({
        status: "not-found",
        network: "solana-devnet",
        mintAddress: address,
        checkedAt: now().toISOString(),
        slot: accountResponse?.context?.slot ?? null
      });
    }

    if (mintAccountInfo.owner !== TOKEN_PROGRAM_ADDRESS) {
      return Object.freeze({
        status: "unsupported-program",
        network: "solana-devnet",
        mintAddress: address,
        programAddress: typeof mintAccountInfo.owner === "string" ? mintAccountInfo.owner : null,
        checkedAt: now().toISOString(),
        slot: accountResponse?.context?.slot ?? null
      });
    }

    if (mintAccountInfo.executable === true || !Array.isArray(mintAccountInfo.data)
      || typeof mintAccountInfo.data[0] !== "string" || mintAccountInfo.data[1] !== "base64") {
      return Object.freeze({
        status: "invalid-mint-account",
        network: "solana-devnet",
        mintAddress: address,
        programAddress: TOKEN_PROGRAM_ADDRESS,
        checkedAt: now().toISOString(),
        slot: accountResponse?.context?.slot ?? null
      });
    }

    const [mintAccount, metadataAddress] = await Promise.all([
      fetchMintImpl(client.rpc, address, { commitment: READ_COMMITMENT }),
      findMetadataPdaImpl({ mint: address })
    ]);
    const mint = mintAccount?.data;
    if (!mint || mint.isInitialized !== true) {
      return Object.freeze({
        status: "not-initialized",
        network: "solana-devnet",
        mintAddress: address,
        programAddress: TOKEN_PROGRAM_ADDRESS,
        checkedAt: now().toISOString(),
        slot: accountResponse?.context?.slot ?? null
      });
    }

    const metadataPda = metadataAddress?.[0];
    if (typeof metadataPda !== "string" || !isValidSolanaPublicKey(metadataPda)) {
      throw new Error("The Metaplex metadata address could not be derived safely.");
    }

    const metadataAccountResponse = await client.rpc.getAccountInfo(metadataPda, {
      encoding: "base64",
      commitment: READ_COMMITMENT
    }).send();
    let metadata;
    if (!metadataAccountResponse?.value) {
      metadata = Object.freeze({
        status: "missing",
        address: metadataPda,
        name: "",
        symbol: "",
        uri: "",
        updateAuthority: null,
        mutable: null
      });
    } else {
      try {
        const metadataAccount = await fetchMetadataImpl(client.rpc, metadataPda, {
          commitment: READ_COMMITMENT
        });
        const data = metadataAccount?.data;
        if (!data || data.mint !== address) {
          metadata = Object.freeze({
            status: "mismatch",
            address: metadataPda,
            name: "",
            symbol: "",
            uri: "",
            updateAuthority: null,
            mutable: null
          });
        } else {
          metadata = Object.freeze({
            status: "verified",
            address: metadataPda,
            name: normalizePuffedString(data.name),
            symbol: normalizePuffedString(data.symbol),
            uri: normalizePuffedString(data.uri),
            updateAuthority: data.updateAuthority ?? null,
            mutable: data.isMutable === true
          });
        }
      } catch {
        metadata = Object.freeze({
          status: "unreadable",
          address: metadataPda,
          name: "",
          symbol: "",
          uri: "",
          updateAuthority: null,
          mutable: null
        });
      }
    }

    return Object.freeze({
      status: "verified",
      network: "solana-devnet",
      mintAddress: address,
      programAddress: TOKEN_PROGRAM_ADDRESS,
      supplyBaseUnits: BigInt(mint.supply).toString(),
      decimals: mint.decimals,
      mintAuthority: unwrapSolanaOption(mint.mintAuthority, "mint authority"),
      freezeAuthority: unwrapSolanaOption(mint.freezeAuthority, "freeze authority"),
      initialized: true,
      metadata,
      checkedAt: now().toISOString(),
      slot: accountResponse?.context?.slot ?? metadataAccountResponse?.context?.slot ?? null,
      explorerUrl: "https://explorer.solana.com/address/" + encodeURIComponent(address) + "?cluster=devnet"
    });
  } finally {
    client?.[Symbol.dispose]?.();
  }
}

/** Exact, non-floating-point supply formatting for the read-only inspector. */
export function formatSolanaTokenAmount(baseUnits, decimals) {
  if (typeof baseUnits !== "string" || !/^\\d{1,40}$/.test(baseUnits)
    || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    throw new TypeError("A non-negative base-unit amount and valid decimal count are required.");
  }
  if (decimals === 0) return BigInt(baseUnits).toString();
  const padded = baseUnits.padStart(decimals + 1, "0");
  const whole = padded.slice(0, -decimals);
  const fraction = padded.slice(-decimals).replace(/0+$/u, "");
  return fraction ? whole + "." + fraction : whole;
}
