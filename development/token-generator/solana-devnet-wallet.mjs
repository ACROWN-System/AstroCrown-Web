import { SOLANA_DEVNET_RPC_URL } from "./solana-devnet-rpc.mjs";

/**
 * Fixed network/RPC settings for the qualified Solana DevNet adapter.
 *
 * Wallet discovery and connection are owned by the read-only Wallet Standard
 * session bridge. This module contains no wallet connect, disconnect,
 * auto-connect or persistence operation.
 */
export const SOLANA_DEVNET_TRANSACTION_OPTIONS = Object.freeze({
  chain: "solana:devnet",
  rpcUrl: SOLANA_DEVNET_RPC_URL,
  transactionVersion: "legacy",
  estimateResourceLimits: false,
  skipPreflight: false,
});
