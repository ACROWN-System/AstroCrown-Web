import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { compileOffchainMessageV1Envelope } from "@solana/offchain-messages";
import {
  createSolanaPrimaryWalletSignInMessage,
  encodeSolanaBase58,
  normalizeSolanaAddress,
  verifySolanaPrimaryWalletSignature,
} from "../src/solana-auth.js";

const origin = "https://astrocrown-account-staging-staging.workers.dev";

function createSigningWallet() {
  const pair = generateKeyPairSync("ed25519");
  const der = pair.publicKey.export({ format: "der", type: "spki" });
  const publicKey = new Uint8Array(der.subarray(der.length - 32));
  return {
    publicKey,
    address: encodeSolanaBase58(publicKey),
    privateKey: pair.privateKey,
  };
}

function base64url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

function messageFor(address) {
  return createSolanaPrimaryWalletSignInMessage(
    { origin },
    address,
    "challenge-id-abcdefghijklmnopqrst",
    "00112233445566778899aabbccddeeff",
    "2026-11-29T00:00:00.000Z",
    "2026-11-29T00:05:00.000Z",
  );
}

test("Solana address normalization accepts canonical 32-byte public keys only", () => {
  const wallet = createSigningWallet();
  const normalized = normalizeSolanaAddress(wallet.address);
  assert.equal(normalized.address, wallet.address);
  assert.equal(normalized.addressKey, wallet.address);
  assert.equal(normalized.publicKey.length, 32);
  for (const invalid of ["", "0x1234", "not-a-solana-address", "1".repeat(45)]) {
    assert.throws(() => normalizeSolanaAddress(invalid));
  }
});

test("raw Solana Ed25519 proof verifies the exact server challenge and expected public key", async () => {
  const wallet = createSigningWallet();
  const message = messageFor(wallet.address);
  const signature = sign(null, Buffer.from(message, "utf8"), wallet.privateKey);
  const proof = {
    address: wallet.address,
    message,
    signature: base64url(signature),
    proofMethod: "solana-ed25519-message",
  };

  assert.equal(await verifySolanaPrimaryWalletSignature(proof), true);
  assert.equal(await verifySolanaPrimaryWalletSignature({
    ...proof,
    message: message + " modified",
  }), false);

  const otherWallet = createSigningWallet();
  assert.equal(await verifySolanaPrimaryWalletSignature({
    ...proof,
    address: otherWallet.address,
  }), false);
  assert.equal(await verifySolanaPrimaryWalletSignature({
    ...proof,
    signature: base64url(new Uint8Array(63)),
  }), false);
});

test("official OCMS version-1 envelope verifies content, signer and Ed25519 signature", async () => {
  const wallet = createSigningWallet();
  const message = messageFor(wallet.address);
  const envelope = compileOffchainMessageV1Envelope({
    version: 1,
    requiredSignatories: [{ address: wallet.address }],
    content: message,
  });
  const signature = sign(null, envelope.content, wallet.privateKey);
  const proof = {
    address: wallet.address,
    message,
    signature: base64url(signature),
    proofMethod: "solana-offchain-message-v1",
    signedOffchainMessage: base64url(envelope.content),
  };

  assert.equal(await verifySolanaPrimaryWalletSignature(proof), true);
  assert.equal(await verifySolanaPrimaryWalletSignature({
    ...proof,
    message: message + " altered",
  }), false);

  const otherWallet = createSigningWallet();
  const wrongSignerEnvelope = compileOffchainMessageV1Envelope({
    version: 1,
    requiredSignatories: [{ address: otherWallet.address }],
    content: message,
  });
  const wrongSignerSignature = sign(null, wrongSignerEnvelope.content, otherWallet.privateKey);
  assert.equal(await verifySolanaPrimaryWalletSignature({
    ...proof,
    signature: base64url(wrongSignerSignature),
    signedOffchainMessage: base64url(wrongSignerEnvelope.content),
  }), false);
});

test("raw proof and off-chain proof formats cannot be mixed or replaced with malformed envelopes", async () => {
  const wallet = createSigningWallet();
  const message = messageFor(wallet.address);
  const signature = sign(null, Buffer.from(message, "utf8"), wallet.privateKey);
  assert.equal(await verifySolanaPrimaryWalletSignature({
    address: wallet.address,
    message,
    signature: base64url(signature),
    proofMethod: "solana-ed25519-message",
    signedOffchainMessage: base64url(new Uint8Array([1, 2, 3])),
  }), false);
  assert.equal(await verifySolanaPrimaryWalletSignature({
    address: wallet.address,
    message,
    signature: base64url(signature),
    proofMethod: "solana-offchain-message-v1",
    signedOffchainMessage: "not-base64!",
  }), false);
});
