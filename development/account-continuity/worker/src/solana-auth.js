import {
  assertOffchainMessageV1Equal,
  getOffchainMessageDecoder,
  verifyOffchainMessageEnvelope,
} from "@solana/offchain-messages";

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function decodeBase58(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 44) {
    throw new Error("The Solana address is not a valid base58 public key.");
  }
  let number = 0n;
  for (const character of value) {
    const digit = BASE58.indexOf(character);
    if (digit < 0) throw new Error("The Solana address contains invalid base58 characters.");
    number = number * 58n + BigInt(digit);
  }
  const decoded = [];
  while (number > 0n) {
    decoded.push(Number(number & 255n));
    number >>= 8n;
  }
  decoded.reverse();
  let leadingZeros = 0;
  while (leadingZeros < value.length && value[leadingZeros] === "1") leadingZeros += 1;
  return Uint8Array.from([...new Array(leadingZeros).fill(0), ...decoded]);
}

function encodeBase58(bytes) {
  let number = 0n;
  for (const byte of bytes) number = (number << 8n) | BigInt(byte);
  let encoded = "";
  while (number > 0n) {
    const remainder = Number(number % 58n);
    encoded = BASE58[remainder] + encoded;
    number /= 58n;
  }
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) leadingZeros += 1;
  return "1".repeat(leadingZeros) + (encoded || (leadingZeros === 0 ? "1" : ""));
}

export const SOLANA_MAINNET_CHAIN_NAMESPACE = "solana";
export const SOLANA_MAINNET_CHAIN_REFERENCE = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";

export function normalizeSolanaAddress(address) {
  const decoded = decodeBase58(address);
  if (decoded.length !== 32 || encodeBase58(decoded) !== address) {
    throw new Error("The Solana wallet must be a canonical 32-byte base58 public address.");
  }
  return { address, addressKey: address, publicKey: decoded };
}

function decodeBase64url(value, maximumBytes) {
  if (typeof value !== "string" || value.length < 1 || value.length > maximumBytes * 2 ||
      !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("The Solana signature encoding is invalid.");
  }
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  const decoded = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (decoded.length < 1 || decoded.length > maximumBytes) {
    throw new Error("The Solana signature payload has an invalid length.");
  }
  return decoded;
}

export function createSolanaPrimaryWalletSignInMessage(config, address, challengeId, nonce, issuedAt, expiresAt) {
  const origin = new URL(config.origin);
  return [
    origin.host + " wants you to sign in with your Solana account:",
    address,
    "",
    "AstroCrown primary identity wallet sign-in. This off-chain signature proves control of this address only. It does not authorize a blockchain transaction, token approval, asset transfer or spending.",
    "",
    "URI: " + config.origin,
    "Version: 1",
    "Chain: " + SOLANA_MAINNET_CHAIN_NAMESPACE + ":" + SOLANA_MAINNET_CHAIN_REFERENCE,
    "Nonce: " + nonce,
    "Issued At: " + issuedAt,
    "Expiration Time: " + expiresAt,
    "Request ID: " + challengeId,
  ].join("\n");
}

export async function verifySolanaPrimaryWalletSignature({
  address,
  message,
  signature,
  proofMethod,
  signedOffchainMessage,
}) {
  try {
    const normalized = normalizeSolanaAddress(address);
    if (typeof message !== "string" || message.length < 1 || message.length > 8192) return false;
    const signatureBytes = decodeBase64url(signature, 64);
    if (signatureBytes.length !== 64) return false;

    if (proofMethod === "solana-ed25519-message") {
      if (signedOffchainMessage !== undefined) return false;
      const publicKey = await crypto.subtle.importKey(
        "raw",
        normalized.publicKey,
        { name: "Ed25519" },
        false,
        ["verify"],
      );
      return await crypto.subtle.verify(
        "Ed25519",
        publicKey,
        signatureBytes,
        new TextEncoder().encode(message),
      );
    }

    if (proofMethod === "solana-offchain-message-v1") {
      if (typeof signedOffchainMessage !== "string") return false;
      const signedBytes = decodeBase64url(signedOffchainMessage, 16384);
      const decoded = getOffchainMessageDecoder().decode(signedBytes);
      if (decoded.version !== 1) return false;
      assertOffchainMessageV1Equal(decoded, {
        version: 1,
        requiredSignatories: [{ address: normalized.address }],
        content: message,
      });
      await verifyOffchainMessageEnvelope({
        content: signedBytes,
        signatures: { [normalized.address]: signatureBytes },
      });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export { decodeBase58 as decodeSolanaBase58, encodeBase58 as encodeSolanaBase58 };
