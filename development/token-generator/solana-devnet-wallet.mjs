import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { walletSigner } from "@solana/kit-plugin-wallet";

/**
 * One explicit DevNet wallet connection is enough for both account identity
 * and transaction preparation. walletSigner exposes the signer to this client
 * but does not request a signature merely because the wallet connects.
 *
 * No silent reconnect or browser persistence is allowed. The wallet is asked
 * to sign only when the user confirms the exact reviewed creation transaction.
 */
export const SOLANA_DEVNET_WALLET_OPTIONS = Object.freeze({
  chain: "solana:devnet",
  autoConnect: false,
  storage: null
});

export const SOLANA_DEVNET_TRANSACTION_OPTIONS = Object.freeze({
  chain: "solana:devnet",
  autoConnect: false,
  storage: null,
  rpcUrl: "https://api.devnet.solana.com",
  transactionVersion: "legacy",
  estimateResourceLimits: false,
  skipPreflight: false
});

export function createSolanaDevnetWalletClient() {
  return createClient()
    .use(walletSigner(SOLANA_DEVNET_WALLET_OPTIONS))
    .use(solanaRpc({
      rpcUrl: SOLANA_DEVNET_TRANSACTION_OPTIONS.rpcUrl,
      transactionConfig: {
        version: SOLANA_DEVNET_TRANSACTION_OPTIONS.transactionVersion,
        estimateResourceLimits: SOLANA_DEVNET_TRANSACTION_OPTIONS.estimateResourceLimits
      },
      skipPreflight: SOLANA_DEVNET_TRANSACTION_OPTIONS.skipPreflight
    }));
}
