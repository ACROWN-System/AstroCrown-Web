import { Aptos, AptosConfig, Network } from "@aptos-labs/ts-sdk";
import {
  createSignInMessage,
  deserializeSignInOutput,
  deserializeSignInPublicKey,
  deserializeSignInSignature,
  parseSignInMessage,
  verifySignInMessage,
  verifySignInSignature,
} from "@aptos-labs/siwa";

export const APTOS_MAINNET_CHAIN_NAMESPACE = "aptos";
export const APTOS_MAINNET_CHAIN_REFERENCE = "1";
export const APTOS_MAINNET_CHAIN_ID = 1;
export const APTOS_WALLET_STANDARD_CHAIN = "aptos:mainnet";
export const APTOS_SIWA_PROOF_METHOD = "aptos-siwa-v3";
export const APTOS_SIGN_MESSAGE_PROOF_METHOD = "aptos-sign-message-v1";
export const APTOS_WALLET_FAMILY = "aptos-wallet-standard";
export const APTOS_ADDRESS_FORMAT = "aptos-hex-32";
export const APTOS_MAINNET_FULLNODE = "https://fullnode.mainnet.aptoslabs.com/v1";
export const APTOS_SIWA_VERSION = "3";
export const APTOS_SIWA_SIGNATURE_SCHEMES = Object.freeze([
  "ed25519",
  "multi_ed25519",
  "single_key",
  "multi_key",
]);
export const APTOS_SIWA_MAX_BCS_HEX_LENGTH = 32768;

export function normalizeAptosAuthenticationKey(value) {
  if (typeof value !== "string" || value !== value.trim() ||
      !/^0x[0-9a-f]{64}$/i.test(value)) {
    throw new Error("The Aptos authentication key must be a complete 32-byte hexadecimal value.");
  }
  return value.toLowerCase();
}

export function normalizeAptosPrimaryWalletAddress(address) {
  if (typeof address !== "string" || address !== address.trim() ||
      !/^0x[0-9a-f]{1,64}$/i.test(address)) {
    throw new Error("The Aptos wallet address must be a 32-byte hexadecimal account address.");
  }
  const normalized = "0x" + address.slice(2).toLowerCase().padStart(64, "0");
  return {
    address: normalized,
    addressKey: normalized,
    addressFormat: APTOS_ADDRESS_FORMAT,
    chainNamespace: APTOS_MAINNET_CHAIN_NAMESPACE,
    chainReference: APTOS_MAINNET_CHAIN_REFERENCE,
  };
}

export function createAptosPrimaryWalletSignInInput(config, address, challengeId, nonce, issuedAt, expiresAt) {
  const normalized = normalizeAptosPrimaryWalletAddress(address);
  const origin = new URL(config.origin);
  return {
    domain: origin.host,
    address: normalized.address,
    uri: config.origin,
    version: "1",
    statement: "Sign in to AstroCrown with this permanent owner wallet. This is an off-chain signature only and does not authorize transactions or spending.",
    chainId: APTOS_WALLET_STANDARD_CHAIN,
    nonce,
    issuedAt,
    expirationTime: expiresAt,
    requestId: challengeId,
  };
}

export function createAptosPrimaryWalletSignInMessage(input) {
  return createSignInMessage(input);
}

export function createAptosWalletStandardMessageChallenge(config, address, challengeId, nonce, expiresAt) {
  const normalized = normalizeAptosPrimaryWalletAddress(address);
  const origin = new URL(config.origin);
  const application = origin.origin;
  const message = [
    "Sign in to AstroCrown with this permanent Aptos owner wallet.",
    "This is an off-chain message signature only. It does not authorize a transaction, transfer, contract call, staking action or payment.",
    "Request ID: " + challengeId,
    "Expires At: " + expiresAt,
  ].join(" ");
  // Exact AIP-62 reference format used by the official Aptos Wallet Standard
  // example: Aptos, application, address, nonce, chain ID, and message.
  const fullMessage = [
    "Aptos",
    application,
    normalized.address,
    nonce,
    String(APTOS_MAINNET_CHAIN_ID),
    message,
  ].join("\n");
  return {
    address: normalized.address,
    application,
    chainId: APTOS_MAINNET_CHAIN_ID,
    nonce,
    message,
    fullMessage,
    proofMethod: APTOS_SIGN_MESSAGE_PROOF_METHOD,
  };
}

export function parseAptosWalletStandardSignedMessage(fullMessage) {
  if (typeof fullMessage !== "string" || fullMessage.length < 64 || fullMessage.length > 4096 ||
      fullMessage.includes("\r")) return null;
  const parts = fullMessage.split("\n");
  if (parts.length !== 6 || parts[0] !== "Aptos" ||
      typeof parts[1] !== "string" || !parts[1] ||
      typeof parts[2] !== "string" || !/^0x[0-9a-f]{64}$/.test(parts[2]) ||
      typeof parts[3] !== "string" || !/^[A-Za-z0-9_-]{20,128}$/.test(parts[3]) ||
      parts[4] !== String(APTOS_MAINNET_CHAIN_ID) ||
      typeof parts[5] !== "string" || !parts[5] ||
      parts[5].length > 1024) return null;
  return {
    application: parts[1],
    address: parts[2],
    nonce: parts[3],
    chainId: APTOS_MAINNET_CHAIN_ID,
    message: parts[5],
  };
}

export async function verifyAptosWalletStandardSignMessage({ client, expectedFullMessage, expectedOrigin, output }) {
  if (!client || typeof client.getAccountInfo !== "function" ||
      typeof client.config !== "object" ||
      typeof expectedFullMessage !== "string" ||
      !output || typeof output !== "object" || Array.isArray(output)) return false;
  // AIP-62 declares address/application/chainId as optional response metadata.
  // The signed fullMessage is authoritative; these fields are checked when present.
  const allowedOutputKeys = new Set([
    "address", "application", "chainId", "fullMessage", "message",
    "nonce", "prefix", "publicKey", "signature",
  ]);
  if (Object.keys(output).some((key) => !allowedOutputKeys.has(key)) ||
      output.prefix !== "APTOS" ||
      typeof output.fullMessage !== "string" ||
      typeof output.message !== "string" ||
      typeof output.nonce !== "string" ||
      typeof output.publicKey !== "string" ||
      typeof output.signature !== "string" ||
      (output.address !== undefined && typeof output.address !== "string") ||
      (output.application !== undefined && typeof output.application !== "string") ||
      (output.chainId !== undefined && output.chainId !== APTOS_MAINNET_CHAIN_ID) ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(output.publicKey) ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(output.signature) ||
      output.publicKey.length > APTOS_SIWA_MAX_BCS_HEX_LENGTH ||
      output.signature.length > APTOS_SIWA_MAX_BCS_HEX_LENGTH ||
      output.fullMessage !== expectedFullMessage) return false;

  const parsed = parseAptosWalletStandardSignedMessage(expectedFullMessage);
  let configuredOrigin;
  try {
    configuredOrigin = new URL(expectedOrigin).origin;
  } catch {
    return false;
  }
  if (!parsed ||
      parsed.application !== configuredOrigin ||
      (output.address !== undefined &&
        (output.address !== output.address.trim() ||
          !/^0x[0-9a-f]{1,64}$/i.test(output.address) ||
          normalizeAptosPrimaryWalletAddress(output.address).address !== parsed.address)) ||
      (output.application !== undefined && output.application !== configuredOrigin) ||
      (output.chainId !== undefined && output.chainId !== parsed.chainId) ||
      output.nonce !== parsed.nonce ||
      output.message !== parsed.message) return false;

  const expectedAddress = normalizeAptosPrimaryWalletAddress(parsed.address).address;
  const accountInfo = await client.getAccountInfo({ accountAddress: expectedAddress });
  if (!accountInfo || typeof accountInfo.authentication_key !== "string") {
    throw new Error("The Aptos mainnet node did not return the current account authentication key.");
  }
  const currentAuthenticationKey = normalizeAptosAuthenticationKey(accountInfo.authentication_key);

  const verifiedSchemes = [];
  for (const scheme of APTOS_SIWA_SIGNATURE_SCHEMES) {
    let publicKey;
    let signature;
    try {
      publicKey = await deserializeSignInPublicKey(scheme, output.publicKey);
      signature = await deserializeSignInSignature(scheme, output.signature);
    } catch {
      continue;
    }
    let derivedAuthenticationKey;
    try {
      derivedAuthenticationKey = normalizeAptosAuthenticationKey(
        publicKey.authKey().derivedAddress().toString(),
      );
    } catch {
      continue;
    }
    if (derivedAuthenticationKey !== currentAuthenticationKey) continue;

    let signatureIsValid = false;
    try {
      signatureIsValid = await publicKey.verifySignatureAsync({
        aptosConfig: client.config,
        message: new TextEncoder().encode(expectedFullMessage),
        signature,
      });
    } catch {
      signatureIsValid = false;
    }
    if (signatureIsValid) verifiedSchemes.push(scheme);
  }
  if (verifiedSchemes.length !== 1) return false;

  const latestAccountInfo = await client.getAccountInfo({ accountAddress: expectedAddress });
  if (!latestAccountInfo || typeof latestAccountInfo.authentication_key !== "string") {
    throw new Error("The Aptos mainnet node did not return the latest account authentication key.");
  }
  return normalizeAptosAuthenticationKey(latestAccountInfo.authentication_key) === currentAuthenticationKey;
}

export function createAptosMainnetVerificationClient() {
  return new Aptos(new AptosConfig({
    network: Network.MAINNET,
    fullnode: APTOS_MAINNET_FULLNODE,
  }));
}

export async function verifyAptosMainnetChain(client) {
  if (!client || typeof client.getLedgerInfo !== "function") {
    throw new Error("The Aptos mainnet verification client is unavailable.");
  }
  const ledger = await client.getLedgerInfo();
  if (!ledger || Number(ledger.chain_id) !== APTOS_MAINNET_CHAIN_ID) {
    throw new Error("The configured Aptos endpoint did not confirm the official mainnet chain ID.");
  }
  return true;
}

export async function verifyAptosPrimaryWalletSignIn({ client, expectedMessage, serializedOutput }) {
  if (!client || typeof client.getAccountInfo !== "function" ||
      typeof client.config !== "object") {
    throw new Error("The Aptos mainnet account verifier is unavailable.");
  }
  if (typeof expectedMessage !== "string" || expectedMessage.length < 64 ||
      expectedMessage.length > 8192 || !serializedOutput || typeof serializedOutput !== "object") {
    return false;
  }
  if (serializedOutput.version !== APTOS_SIWA_VERSION ||
      typeof serializedOutput.type !== "string" ||
      !APTOS_SIWA_SIGNATURE_SCHEMES.includes(serializedOutput.type) ||
      typeof serializedOutput.signature !== "string" ||
      typeof serializedOutput.publicKey !== "string" ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(serializedOutput.signature) ||
      !/^0x(?:[0-9a-f]{2})+$/i.test(serializedOutput.publicKey) ||
      serializedOutput.signature.length > APTOS_SIWA_MAX_BCS_HEX_LENGTH ||
      serializedOutput.publicKey.length > APTOS_SIWA_MAX_BCS_HEX_LENGTH) {
    return false;
  }

  const parsedExpected = parseSignInMessage(expectedMessage);
  if (!parsedExpected.valid) return false;

  let decoded;
  try {
    decoded = await deserializeSignInOutput(serializedOutput);
  } catch {
    return false;
  }
  if (!decoded || decoded.version !== APTOS_SIWA_VERSION ||
      !APTOS_SIWA_SIGNATURE_SCHEMES.includes(decoded.type)) return false;

  let signatureResult;
  try {
    signatureResult = await verifySignInSignature(decoded, { aptos: client });
  } catch {
    return false;
  }
  if (!signatureResult.valid) return false;

  // The upstream SIWA helper has a convenience fallback for account-state
  // lookup failures. That fallback is unsuitable for a permanent owner login:
  // require a successful, explicit mainnet account read before trusting the
  // authentication-key comparison.
  const expectedAddress = normalizeAptosPrimaryWalletAddress(parsedExpected.data.address).address;
  const accountInfo = await client.getAccountInfo({ accountAddress: expectedAddress });
  if (!accountInfo || typeof accountInfo.authentication_key !== "string") {
    throw new Error("The Aptos mainnet node did not return the current account authentication key.");
  }
  const currentAuthenticationKey = normalizeAptosAuthenticationKey(accountInfo.authentication_key);
  const derivedAuthenticationKey = normalizeAptosAuthenticationKey(
    decoded.publicKey.authKey().derivedAddress().toString(),
  );
  if (currentAuthenticationKey !== derivedAuthenticationKey) return false;

  // Feed the already-verified account response to SIWA so its own message
  // comparison runs without making a second, fallback-capable state request.
  const strictAptosClient = {
    config: client.config,
    getAccountInfo: async () => accountInfo,
  };
  let messageResult;
  try {
    messageResult = await verifySignInMessage({
      input: decoded.input,
      expected: parsedExpected.data,
      publicKey: decoded.publicKey,
    }, { aptos: strictAptosClient });
  } catch {
    return false;
  }
  if (messageResult.valid !== true) return false;

  // Re-read after cryptographic/message checks so an in-flight key rotation
  // cannot change the owner authorization between lookup and session creation.
  const latestAccountInfo = await client.getAccountInfo({ accountAddress: expectedAddress });
  if (!latestAccountInfo || typeof latestAccountInfo.authentication_key !== "string") {
    throw new Error("The Aptos mainnet node did not return the latest account authentication key.");
  }
  const latestAuthenticationKey = normalizeAptosAuthenticationKey(latestAccountInfo.authentication_key);
  return latestAuthenticationKey === currentAuthenticationKey;
}
