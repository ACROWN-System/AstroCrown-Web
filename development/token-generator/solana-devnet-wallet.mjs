/**
 * Fixed network/RPC settings for the qualified Solana DevNet adapter.
 *
 * Wallet discovery and connection are owned by the read-only Wallet Standard
 * session bridge. This module contains no wallet connect, disconnect,
 * auto-connect or persistence operation.
 */
export const SOLANA_DEVNET_TRANSACTION_OPTIONS = Object.freeze({
  chain: "solana:devnet",
  rpcUrl: "https://api.devnet.solana.com",
  transactionVersion: "legacy",
  estimateResourceLimits: false,
  skipPreflight: false,
});
