import { isValidSuiAddress, normalizeSuiAddress } from "@mysten/sui/utils";

export const SUI_MAINNET_CHAIN_NAMESPACE = "sui";
export const SUI_MAINNET_CHAIN_REFERENCE = "mainnet";
export const SUI_MAINNET_CHAIN_IDENTIFIER = "4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S";
export const SUI_PERSONAL_MESSAGE_PROOF_METHOD = "sui-personal-message";
export const SUI_WALLET_FAMILY = "sui-wallet-standard";
export const SUI_ADDRESS_FORMAT = "sui-hex-32";
export const SUI_MAX_SIGNATURE_LENGTH = 32768;

export function normalizeSuiPrimaryWalletAddress(address) {
  if (typeof address !== "string" || !isValidSuiAddress(address)) {
    throw new Error("The Sui wallet address is not a valid Sui account address.");
  }
  const normalized = normalizeSuiAddress(address);
  if (!/^0x[0-9a-f]{64}$/.test(normalized)) {
    throw new Error("The Sui wallet address could not be normalized to its canonical 32-byte form.");
  }
  return {
    address: normalized,
    addressKey: normalized,
    addressFormat: SUI_ADDRESS_FORMAT,
    chainNamespace: SUI_MAINNET_CHAIN_NAMESPACE,
    chainReference: SUI_MAINNET_CHAIN_REFERENCE,
  };
}

export function createSuiPrimaryWalletSignInMessage(config, address, challengeId, nonce, issuedAt, expiresAt) {
  const normalized = normalizeSuiPrimaryWalletAddress(address);
  const origin = new URL(config.origin);
  return [
    origin.host + " wants you to sign in with your Sui account:",
    normalized.address,
    "",
    "Sign in to AstroCrown with this permanent owner wallet.",
    "",
    "URI: " + config.origin,
    "Version: 1",
    "Chain ID: " + SUI_MAINNET_CHAIN_NAMESPACE + ":" + SUI_MAINNET_CHAIN_REFERENCE,
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
    "Request ID: " + challengeId,
    "",
    "This off-chain personal-message signature proves control of this exact Sui account for AstroCrown authentication only.",
    "It does not authorize a Sui transaction, object transfer, token approval, contract call, staking action, payment or spending.",
  ].join("\n");
}

function strictBase64Bytes(value) {
  if (typeof value !== "string" || value.length < 4 || value.length > 16384 ||
      value.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("The Sui wallet returned invalid signed-message bytes.");
  }
  const binary = atob(value);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  let encoded = "";
  for (const byte of bytes) encoded += String.fromCharCode(byte);
  if (btoa(encoded) !== value) throw new Error("The Sui signed-message byte encoding is not canonical Base64.");
  return bytes;
}

function equalBytes(left, right) {
  if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array) || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

export async function verifySuiPrimaryWalletSignature({ client, address, message, signature, signedMessageBytes }) {
  const normalized = normalizeSuiPrimaryWalletAddress(address);
  if (!client || typeof client.verifySignature !== "function") {
    throw new Error("The Sui mainnet signature verifier is unavailable.");
  }
  if (typeof message !== "string" || message.length < 64 || message.length > 8192 ||
      typeof signature !== "string" || signature.length < 32 || signature.length > SUI_MAX_SIGNATURE_LENGTH) {
    return false;
  }

  let suppliedBytes;
  try {
    suppliedBytes = strictBase64Bytes(signedMessageBytes);
  } catch {
    return false;
  }
  const expectedBytes = new TextEncoder().encode(message);
  if (!equalBytes(suppliedBytes, expectedBytes)) return false;

  const result = await client.verifySignature({
    personalMessage: suppliedBytes,
    signature,
    address: normalized.address,
  });
  return Boolean(result && result.valid === true);
}
