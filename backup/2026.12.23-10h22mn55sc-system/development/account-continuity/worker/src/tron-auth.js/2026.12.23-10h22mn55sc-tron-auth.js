import {
  normalizeTronMainnetAddress,
  verifyTronTIP191Signature,
} from "./supporters.js";

export const TRON_MAINNET_CHAIN_NAMESPACE = "tron";
export const TRON_MAINNET_CHAIN_REFERENCE = "0x2b6653dc";
export const TRON_TIP191_PROOF_METHOD = "tip191-message";
export const TRON_WALLET_FAMILY = "tronlink-browser-wallet";
export const TRON_ADDRESS_FORMAT = "tron-base58check-41";

export async function normalizeTronPrimaryWalletAddress(address) {
  const normalized = await normalizeTronMainnetAddress(address);
  if (normalized.addressFormat !== TRON_ADDRESS_FORMAT) {
    throw new Error("The Tron address format is not a canonical mainnet Base58Check address.");
  }
  return {
    address: normalized.address,
    addressKey: normalized.addressKey,
    addressFormat: TRON_ADDRESS_FORMAT,
    chainNamespace: TRON_MAINNET_CHAIN_NAMESPACE,
    chainReference: TRON_MAINNET_CHAIN_REFERENCE,
  };
}

export function createTronPrimaryWalletSignInMessage(config, address, challengeId, nonce, issuedAt, expiresAt) {
  const origin = new URL(config.origin);
  return [
    origin.host + " wants you to sign in with your TRON account:",
    address,
    "",
    "AstroCrown primary identity wallet sign-in. This TIP-191 off-chain signature proves control of this exact TRON mainnet address only. It does not authorize a blockchain transaction, contract call, token approval, asset transfer or spending.",
    "",
    "Domain: " + origin.host,
    "URI: " + origin.origin,
    "Version: 1",
    "Chain: " + TRON_MAINNET_CHAIN_NAMESPACE + ":" + TRON_MAINNET_CHAIN_REFERENCE,
    "Chain ID: " + TRON_MAINNET_CHAIN_REFERENCE,
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
    "Request ID: " + challengeId,
  ].join("\n");
}

export async function verifyTronPrimaryWalletSignature({ address, message, signature }) {
  return verifyTronTIP191Signature({ address, message, signature });
}
