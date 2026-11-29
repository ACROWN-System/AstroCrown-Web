import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  normalizeTronMainnetAddress,
  verifyTronTIP191Signature,
} from "../src/supporters.js";
import {
  TRON_ADDRESS_FORMAT,
  TRON_MAINNET_CHAIN_NAMESPACE,
  TRON_MAINNET_CHAIN_REFERENCE,
  TRON_TIP191_PROOF_METHOD,
  TRON_WALLET_FAMILY,
  createTronPrimaryWalletSignInMessage,
  normalizeTronPrimaryWalletAddress,
  verifyTronPrimaryWalletSignature,
} from "../src/tron-auth.js";

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const origin = "https://astrocrown-account-staging-staging.workers.dev";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest();
}

function base58Encode(bytes) {
  let number = 0n;
  for (const byte of bytes) number = (number << 8n) | BigInt(byte);
  let encoded = "";
  while (number > 0n) {
    const remainder = Number(number % 58n);
    encoded = BASE58[remainder] + encoded;
    number /= 58n;
  }
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1;
  return "1".repeat(zeros) + (encoded || (zeros === 0 ? "1" : ""));
}

function tronAddressFromEthereumStyleAddress(address) {
  const accountPayload = Buffer.from("41" + address.slice(2), "hex");
  const checksum = sha256(sha256(accountPayload)).subarray(0, 4);
  return base58Encode(Buffer.concat([accountPayload, checksum]));
}

function tip191Digest(message) {
  const byteLength = Buffer.byteLength(message, "utf8");
  const prefix = "\x19TRON Signed Message:\n" + String(byteLength);
  return keccak256(toBytes(prefix + message));
}

async function signedTronMessage(wallet, message) {
  return wallet.sign({ hash: tip191Digest(message) });
}

function challenge(address) {
  return createTronPrimaryWalletSignInMessage(
    { origin },
    address,
    "challenge-id-abcdefghijklmnopqrst",
    "00112233445566778899aabbccddeeff",
    "2026-11-29T00:00:00.000Z",
    "2026-11-29T00:05:00.000Z",
  );
}

test("TRON identity uses the mainnet namespace and exact Base58Check address format", async () => {
  const wallet = privateKeyToAccount("0x" + "51".repeat(32));
  const address = tronAddressFromEthereumStyleAddress(wallet.address);
  const normalized = await normalizeTronPrimaryWalletAddress(address);

  assert.equal(TRON_MAINNET_CHAIN_NAMESPACE, "tron");
  assert.equal(TRON_MAINNET_CHAIN_REFERENCE, "0x2b6653dc");
  assert.equal(TRON_TIP191_PROOF_METHOD, "tip191-message");
  assert.equal(TRON_WALLET_FAMILY, "tronlink-browser-wallet");
  assert.equal(TRON_ADDRESS_FORMAT, "tron-base58check-41");
  assert.equal(normalized.address, address);
  assert.equal(normalized.addressKey, address);
  assert.equal(normalized.addressFormat, TRON_ADDRESS_FORMAT);
  assert.equal(normalized.chainNamespace, "tron");
  assert.equal(normalized.chainReference, "0x2b6653dc");
  assert.deepEqual(await normalizeTronMainnetAddress(address), {
    address,
    addressKey: address,
    addressFormat: TRON_ADDRESS_FORMAT,
  });
});

test("TIP-191 signature verifies the exact message and exact canonical mainnet address", async () => {
  const wallet = privateKeyToAccount("0x" + "62".repeat(32));
  const address = tronAddressFromEthereumStyleAddress(wallet.address);
  const otherWallet = privateKeyToAccount("0x" + "73".repeat(32));
  const otherAddress = tronAddressFromEthereumStyleAddress(otherWallet.address);
  const message = challenge(address);
  const signature = await signedTronMessage(wallet, message);

  assert.equal(await verifyTronTIP191Signature({ address, message, signature }), true);
  assert.equal(await verifyTronPrimaryWalletSignature({ address, message, signature }), true);
  assert.equal(await verifyTronTIP191Signature({ address, message: message + " altered", signature }), false);
  assert.equal(await verifyTronTIP191Signature({ address: otherAddress, message, signature }), false);
  assert.equal(await verifyTronTIP191Signature({ address, message, signature: "0x1234" }), false);
});

test("invalid Base58Check checksum, wrong network prefix and malformed addresses are rejected", async () => {
  const wallet = privateKeyToAccount("0x" + "84".repeat(32));
  const address = tronAddressFromEthereumStyleAddress(wallet.address);
  const replacement = address.at(-1) === "1" ? "2" : "1";
  const badChecksum = address.slice(0, -1) + replacement;

  await assert.rejects(normalizeTronPrimaryWalletAddress("not-an-address"));
  await assert.rejects(normalizeTronPrimaryWalletAddress(badChecksum));
  await assert.rejects(normalizeTronPrimaryWalletAddress("1" + address.slice(1)));
});

test("TRON sign-in challenge binds official mainnet chain ID and explicitly denies transaction authority", () => {
  const wallet = privateKeyToAccount("0x" + "95".repeat(32));
  const address = tronAddressFromEthereumStyleAddress(wallet.address);
  const message = challenge(address);

  assert.ok(message.startsWith(new URL(origin).host + " wants you to sign in with your TRON account:"));
  assert.ok(message.includes(address));
  assert.ok(message.includes("Chain: tron:0x2b6653dc"));
  assert.ok(message.includes("Chain ID: 0x2b6653dc"));
  assert.match(message, /TIP-191 off-chain signature/i);
  assert.match(message, /does not authorize a blockchain transaction, contract call, token approval, asset transfer or spending/i);
  assert.ok(message.includes("Nonce: 00112233445566778899aabbccddeeff"));
  assert.ok(message.includes("Expiration Time: 2026-11-29T00:05:00.000Z"));
});
