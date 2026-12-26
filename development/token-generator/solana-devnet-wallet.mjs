import { createClient } from "@solana/kit";
import { walletSigner } from "@solana/kit-plugin-wallet";

/**
 * DevNet-only wallet session. Connecting is an explicit user action.
 *
 * No silent reconnect or browser persistence is allowed. This module does not
 * sign messages, sign transactions, send transactions, request airdrops, or
 * retain wallet addresses outside the in-memory client.
 */
export const SOLANA_DEVNET_WALLET_OPTIONS = Object.freeze({
  chain: "solana:devnet",
  autoConnect: false,
  storage: null
});

export function createSolanaDevnetWalletClient() {
  return createClient().use(walletSigner(SOLANA_DEVNET_WALLET_OPTIONS));
}
