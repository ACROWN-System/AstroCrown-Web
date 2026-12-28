import { TOKEN_PROGRAM_ADDRESS, fetchMint } from "@solana-program/token";
import { fetchMetadata, findMetadataPda } from "@metaplex-foundation/mpl-token-metadata-kit";
import { isValidSolanaPublicKey } from "./solana-token-config.mjs";
import { unwrapSolanaOption } from "./solana-token-state.mjs";
import { formatSolanaTokenAmount } from "./solana-devnet-asset-inspector.mjs";
import { createSolanaMainnetReadClient } from "./solana-mainnet-read-client.mjs";

const READ_COMMITMENT = "finalized";
const METADATA_PROGRAM_ADDRESS = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";

function normalizePuffedString(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\u0000+$/u, "");
}

function createMintInspectionRpc(readClient, signal) {
  return Object.freeze({
    getAccountInfo(address, config = {}) {
      if (config.encoding !== undefined && config.encoding !== "base64") {
        throw new TypeError("Mainnet mint inspection permits base64 account reads only.");
      }
      if (config.commitment !== undefined && config.commitment !== READ_COMMITMENT) {
        throw new TypeError("Mainnet mint inspection requires finalized account reads.");
      }
      const unsupported = Object.keys(config).filter((key) =>
        !["encoding", "commitment"].includes(key)
      );
      if (unsupported.length) {
        throw new TypeError("The Mainnet mint-inspection RPC adapter received an unsupported option.");
      }
      return Object.freeze({
        send(sendOptions = {}) {
          const requestSignal = sendOptions?.abortSignal ?? signal;
          return readClient.getAccountInfo(address, {
            commitment: READ_COMMITMENT,
            signal: requestSignal
          });
        }
      });
    }
  });
}

/**
 * Inspect a Classic SPL mint on Solana Mainnet Beta through the authenticated
 * Account Worker gateway. The read client owns the private transport and only
 * permits allowlisted, identity-gated read methods; this adapter exposes just
 * base64 getAccountInfo to the existing Solana/Metaplex decoders.
 *
 * No wallet, signer, transaction builder, simulation or submission path exists.
 */
export async function inspectSolanaMainnetMint(mintAddress, {
  workspaceId,
  signal,
  createReadClientImpl = createSolanaMainnetReadClient,
  fetchMintImpl = fetchMint,
  findMetadataPdaImpl = findMetadataPda,
  fetchMetadataImpl = fetchMetadata,
  now = () => new Date()
} = {}) {
  const address = typeof mintAddress === "string" ? mintAddress.trim() : "";
  if (!isValidSolanaPublicKey(address)) {
    throw new TypeError("Enter a valid 32-byte Solana mint address in Base58.");
  }
  if (typeof workspaceId !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(workspaceId)) {
    throw new TypeError("An active AstroCrown Account workspace is required for Mainnet asset inspection.");
  }
  if (signal !== undefined && (
    !signal ||
    typeof signal.aborted !== "boolean" ||
    typeof signal.addEventListener !== "function" ||
    typeof signal.removeEventListener !== "function"
  )) {
    throw new TypeError("The Mainnet asset-inspection abort signal is invalid.");
  }
  if (signal?.aborted) throw new Error("Mainnet asset inspection was cancelled.");

  const readClient = createReadClientImpl({ workspaceId });
  const rpc = createMintInspectionRpc(readClient, signal);
  try {
    const accountResponse = await readClient.getAccountInfo(address, {
      commitment: READ_COMMITMENT,
      signal
    });
    if (signal?.aborted) throw new Error("Mainnet asset inspection was cancelled.");
    const mintAccountInfo = accountResponse?.value ?? null;

    if (!mintAccountInfo) {
      return Object.freeze({
        status: "not-found",
        network: "solana-mainnet-beta",
        mintAddress: address,
        checkedAt: now().toISOString(),
        slot: accountResponse?.context?.slot ?? null
      });
    }

    if (mintAccountInfo.owner !== TOKEN_PROGRAM_ADDRESS) {
      return Object.freeze({
        status: "unsupported-program",
        network: "solana-mainnet-beta",
        mintAddress: address,
        programAddress: typeof mintAccountInfo.owner === "string" ? mintAccountInfo.owner : null,
        checkedAt: now().toISOString(),
        slot: accountResponse?.context?.slot ?? null
      });
    }

    if (mintAccountInfo.executable === true ||
        !Array.isArray(mintAccountInfo.data) ||
        typeof mintAccountInfo.data[0] !== "string" ||
        mintAccountInfo.data[1] !== "base64") {
      return Object.freeze({
        status: "invalid-mint-account",
        network: "solana-mainnet-beta",
        mintAddress: address,
        programAddress: TOKEN_PROGRAM_ADDRESS,
        checkedAt: now().toISOString(),
        slot: accountResponse?.context?.slot ?? null
      });
    }

    const [mintAccount, metadataAddress] = await Promise.all([
      fetchMintImpl(rpc, address, { commitment: READ_COMMITMENT }),
      findMetadataPdaImpl({ mint: address })
    ]);
    if (signal?.aborted) throw new Error("Mainnet asset inspection was cancelled.");
    const mint = mintAccount?.data;
    if (!mint || mint.isInitialized !== true) {
      return Object.freeze({
        status: "not-initialized",
        network: "solana-mainnet-beta",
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

    const metadataAccountResponse = await readClient.getAccountInfo(metadataPda, {
      commitment: READ_COMMITMENT,
      signal
    });
    if (signal?.aborted) throw new Error("Mainnet asset inspection was cancelled.");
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
    } else if (metadataAccountResponse.value.owner !== METADATA_PROGRAM_ADDRESS
      || metadataAccountResponse.value.executable === true
      || !Array.isArray(metadataAccountResponse.value.data)
      || typeof metadataAccountResponse.value.data[0] !== "string"
      || metadataAccountResponse.value.data[1] !== "base64") {
      metadata = Object.freeze({
        status: "unreadable",
        address: metadataPda,
        name: "",
        symbol: "",
        uri: "",
        updateAuthority: null,
        mutable: null
      });
    } else {
      try {
        const metadataAccount = await fetchMetadataImpl(rpc, metadataPda, {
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
      } catch (error) {
        if (signal?.aborted) throw new Error("Mainnet asset inspection was cancelled.");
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
      network: "solana-mainnet-beta",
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
      explorerUrl: "https://explorer.solana.com/address/" + encodeURIComponent(address) + "?cluster=mainnet-beta"
    });
  } finally {
    readClient?.[Symbol.dispose]?.();
  }
}
