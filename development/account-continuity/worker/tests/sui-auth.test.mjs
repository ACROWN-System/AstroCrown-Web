import test from "node:test";
import assert from "node:assert/strict";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { isValidPersonalMessageSignature } from "@mysten/sui/verify";
import {
  createSuiPrimaryWalletSignInMessage,
  normalizeSuiPrimaryWalletAddress,
  verifySuiPrimaryWalletSignature,
  SUI_MAINNET_CHAIN_NAMESPACE,
  SUI_MAINNET_CHAIN_REFERENCE,
  SUI_MAINNET_CHAIN_IDENTIFIER,
  SUI_PERSONAL_MESSAGE_PROOF_METHOD,
  SUI_WALLET_FAMILY,
} from "../src/sui-auth.js";

function decodeBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

test("Sui mainnet identity uses the canonical CAIP-2 namespace and account address format", () => {
  const keypair = Ed25519Keypair.generate();
  const address = keypair.getPublicKey().toSuiAddress();
  const normalized = normalizeSuiPrimaryWalletAddress(address);
  assert.equal(normalized.chainNamespace, "sui");
  assert.equal(normalized.chainReference, "mainnet");
  assert.equal(normalized.addressFormat, "sui-hex-32");
  assert.match(normalized.address, /^0x[0-9a-f]{64}$/);
  assert.equal(normalized.address, normalized.addressKey);
  assert.throws(() => normalizeSuiPrimaryWalletAddress("0x1234"), /valid Sui account address/i);
});

test("Sui personal-message challenge binds origin, address, network, nonce, expiry and off-chain-only purpose", () => {
  const keypair = Ed25519Keypair.generate();
  const address = keypair.getPublicKey().toSuiAddress();
  const message = createSuiPrimaryWalletSignInMessage(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-sui-0123456789012345",
    "abcdef0123456789",
    "2026-12-05T12:00:00.000Z",
    "2026-12-05T12:05:00.000Z",
  );
  assert.ok(message.includes("astrocrown.example wants you to sign in"));
  assert.ok(message.includes(normalizeSuiPrimaryWalletAddress(address).address));
  assert.ok(message.includes("Chain ID: sui:mainnet"));
  assert.ok(message.includes("Nonce: abcdef0123456789"));
  assert.ok(message.includes("Expiration Time: 2026-12-05T12:05:00.000Z"));
  assert.match(message, /off-chain personal-message signature/i);
  assert.match(message, /does not authorize a Sui transaction/i);
  assert.equal(SUI_MAINNET_CHAIN_NAMESPACE, "sui");
  assert.equal(SUI_MAINNET_CHAIN_REFERENCE, "mainnet");
  assert.equal(SUI_MAINNET_CHAIN_IDENTIFIER, "4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S");
  assert.equal(SUI_PERSONAL_MESSAGE_PROOF_METHOD, "sui-personal-message");
  assert.equal(SUI_WALLET_FAMILY, "sui-wallet-standard");
});

test("Sui server verifier checks exact Wallet Standard bytes and verifies address-authorized signature", async () => {
  const keypair = Ed25519Keypair.generate();
  const address = keypair.getPublicKey().toSuiAddress();
  const normalized = normalizeSuiPrimaryWalletAddress(address);
  const message = "AstroCrown Sui account authentication challenge with a fresh nonce and exact origin.";
  const signed = await keypair.signPersonalMessage(new TextEncoder().encode(message));
  const signedBytes = decodeBase64(signed.bytes);
  assert.equal(new TextDecoder().decode(signedBytes), message);

  const calls = [];
  const client = {
    async verifySignature(input) {
      calls.push(input);
      const valid = await isValidPersonalMessageSignature(
        input.personalMessage,
        input.signature,
        { offline: true, address: input.address },
      );
      return { valid };
    },
  };
  assert.equal(await verifySuiPrimaryWalletSignature({
    client, address: normalized.address, message, signature: signed.signature, signedMessageBytes: signed.bytes,
  }), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].address, normalized.address);
  assert.deepEqual(calls[0].personalMessage, signedBytes);

  const other = Ed25519Keypair.generate().getPublicKey().toSuiAddress();
  assert.equal(await verifySuiPrimaryWalletSignature({
    client, address: other, message, signature: signed.signature, signedMessageBytes: signed.bytes,
  }), false);
});

test("Sui server verifier rejects altered challenge bytes, non-canonical Base64 and overlong inputs before RPC verification", async () => {
  const keypair = Ed25519Keypair.generate();
  const address = keypair.getPublicKey().toSuiAddress();
  const message = "Exact challenge bytes";
  const signed = await keypair.signPersonalMessage(new TextEncoder().encode(message));
  let calls = 0;
  const client = { async verifySignature() { calls += 1; return { valid: true }; } };

  const changed = encodeBase64(new TextEncoder().encode("Altered challenge bytes"));
  assert.equal(await verifySuiPrimaryWalletSignature({
    client, address, message, signature: signed.signature, signedMessageBytes: changed,
  }), false);
  assert.equal(await verifySuiPrimaryWalletSignature({
    client, address, message, signature: signed.signature, signedMessageBytes: "!!!!",
  }), false);
  assert.equal(await verifySuiPrimaryWalletSignature({
    client, address, message, signature: "x".repeat(33000), signedMessageBytes: signed.bytes,
  }), false);
  assert.equal(calls, 0);
});

test("Sui server verifier fails closed when the configured RPC cannot verify account authority", async () => {
  const keypair = Ed25519Keypair.generate();
  const address = keypair.getPublicKey().toSuiAddress();
  const message = "AstroCrown Sui personal-message authentication challenge with enough bytes to pass local input validation.";
  const signed = await keypair.signPersonalMessage(new TextEncoder().encode(message));
  const client = { async verifySignature() { throw new Error("RPC unavailable"); } };
  await assert.rejects(
    verifySuiPrimaryWalletSignature({
      client, address, message, signature: signed.signature, signedMessageBytes: signed.bytes,
    }),
    /RPC unavailable/,
  );
});
