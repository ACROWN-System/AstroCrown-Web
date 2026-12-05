import test from "node:test";
import assert from "node:assert/strict";
import { Ed25519Account } from "@aptos-labs/ts-sdk";
import {
  createSignInSigningMessage,
  serializeSignInOutput,
} from "@aptos-labs/siwa";
import {
  APTOS_ADDRESS_FORMAT,
  APTOS_MAINNET_CHAIN_ID,
  APTOS_MAINNET_CHAIN_NAMESPACE,
  APTOS_MAINNET_CHAIN_REFERENCE,
  APTOS_SIWA_PROOF_METHOD,
  APTOS_WALLET_FAMILY,
  APTOS_WALLET_STANDARD_CHAIN,
  createAptosPrimaryWalletSignInInput,
  createAptosPrimaryWalletSignInMessage,
  normalizeAptosPrimaryWalletAddress,
  verifyAptosMainnetChain,
  verifyAptosPrimaryWalletSignIn,
} from "../src/aptos-auth.js";

const ISSUED_AT = new Date(Date.now() - 1000).toISOString();
const EXPIRATION_TIME = new Date(Date.now() + 5 * 60 * 1000).toISOString();

function createWalletOutput(account, input) {
  const message = createAptosPrimaryWalletSignInMessage(input);
  const signature = account.sign(createSignInSigningMessage(message));
  return serializeSignInOutput({
    type: "ed25519",
    signature,
    input,
    account: {
      address: account.accountAddress,
      publicKey: account.publicKey,
    },
  });
}

function createClientFor(account, authenticationKey) {
  return {
    config: {},
    async getAccountInfo() {
      return {
        authentication_key: authenticationKey ||
          account.publicKey.authKey().derivedAddress().toString(),
      };
    },
  };
}

test("Aptos mainnet uses CAIP-2 aptos:1 and the Wallet Standard aptos:mainnet network descriptor", () => {
  const account = Ed25519Account.generate();
  const normalized = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString());
  assert.equal(APTOS_MAINNET_CHAIN_NAMESPACE, "aptos");
  assert.equal(APTOS_MAINNET_CHAIN_REFERENCE, "1");
  assert.equal(APTOS_MAINNET_CHAIN_ID, 1);
  assert.equal(APTOS_WALLET_STANDARD_CHAIN, "aptos:mainnet");
  assert.equal(APTOS_SIWA_PROOF_METHOD, "aptos-siwa-v3");
  assert.equal(APTOS_WALLET_FAMILY, "aptos-wallet-standard");
  assert.equal(normalized.addressFormat, APTOS_ADDRESS_FORMAT);
  assert.match(normalized.address, /^0x[0-9a-f]{64}$/);
  assert.equal(normalized.address, normalized.addressKey);
  assert.equal(normalizeAptosPrimaryWalletAddress("0x1").address, "0x" + "0".repeat(63) + "1");
  assert.throws(() => normalizeAptosPrimaryWalletAddress("0x"), /32-byte hexadecimal/i);
  assert.throws(() => normalizeAptosPrimaryWalletAddress("1"), /32-byte hexadecimal/i);
  assert.throws(() => normalizeAptosPrimaryWalletAddress("0x" + "a".repeat(65)), /32-byte hexadecimal/i);
  assert.throws(() => normalizeAptosPrimaryWalletAddress(" 0x1"), /32-byte hexadecimal/i);
});

test("Aptos SIWA challenge binds origin, exact owner address, mainnet, nonce, expiry and request ID", () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-01234567890123456789",
    "random-nonce-0123456789abcdef",
    ISSUED_AT,
    EXPIRATION_TIME,
  );
  const message = createAptosPrimaryWalletSignInMessage(input);
  assert.equal(input.domain, "astrocrown.example");
  assert.equal(input.address, address);
  assert.equal(input.uri, "https://astrocrown.example");
  assert.equal(input.chainId, "aptos:mainnet");
  assert.equal(input.nonce, "random-nonce-0123456789abcdef");
  assert.equal(input.requestId, "challenge-aptos-01234567890123456789");
  assert.ok(message.includes("astrocrown.example wants you to sign in with your Aptos account:"));
  assert.ok(message.includes("Chain ID: aptos:mainnet"));
  assert.ok(message.includes("Request ID: challenge-aptos-01234567890123456789"));
  assert.match(message, /off-chain signature only/i);
  assert.match(message, /does not authorize transactions or spending/i);
});

test("Aptos SIWA verifies a valid native Ed25519 account against its current mainnet authentication key", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-valid-012345678901234",
    "nonce-valid-0123456789abcdef",
    ISSUED_AT,
    EXPIRATION_TIME,
  );
  const message = createAptosPrimaryWalletSignInMessage(input);
  const output = createWalletOutput(account, input);
  const client = createClientFor(account);
  assert.equal(output.version, "3");
  assert.equal(output.type, "ed25519");
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client,
    expectedMessage: message,
    serializedOutput: output,
  }), true);
});

test("Aptos SIWA rejects a different account, changed nonce, altered signature and wrong origin", async () => {
  const account = Ed25519Account.generate();
  const otherAccount = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-negative-0123456789",
    "nonce-negative-0123456789abcdef",
    "2026-12-06T00:00:00.000Z",
    "2026-12-06T00:05:00.000Z",
  );
  const message = createAptosPrimaryWalletSignInMessage(input);
  const output = createWalletOutput(account, input);
  const client = createClientFor(account);

  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client, expectedMessage: message, serializedOutput: output,
  }), true);

  const changedNonce = {
    ...output,
    input: { ...output.input, nonce: "attacker-controlled-nonce" },
  };
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client, expectedMessage: message, serializedOutput: changedNonce,
  }), false);

  const alteredSignature = {
    ...output,
    signature: output.signature.slice(0, -2) + (Number.parseInt(output.signature.slice(-2), 16) ^ 1).toString(16).padStart(2, "0"),
  };
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client, expectedMessage: message, serializedOutput: alteredSignature,
  }), false);

  const wrongAccountOutput = createWalletOutput(otherAccount, {
    ...input,
    address: normalizeAptosPrimaryWalletAddress(otherAccount.accountAddress.toString()).address,
  });
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client, expectedMessage: message, serializedOutput: wrongAccountOutput,
  }), false);

  const wrongOrigin = createAptosPrimaryWalletSignInInput(
    { origin: "https://attacker.example" },
    address,
    input.requestId,
    input.nonce,
    input.issuedAt,
    input.expirationTime,
  );
  const wrongOriginOutput = createWalletOutput(account, wrongOrigin);
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client,
    expectedMessage: message,
    serializedOutput: wrongOriginOutput,
  }), false);
});

test("Aptos SIWA refuses a key that no longer matches the account's on-chain authentication key", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-rotated-key-012345",
    "nonce-rotated-key-0123456789",
    "2026-12-06T00:00:00.000Z",
    "2026-12-06T00:05:00.000Z",
  );
  const message = createAptosPrimaryWalletSignInMessage(input);
  const output = createWalletOutput(account, input);
  const wrongAuthenticationKey = Ed25519Account.generate().publicKey.authKey().derivedAddress().toString();
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client: createClientFor(account, wrongAuthenticationKey),
    expectedMessage: message,
    serializedOutput: output,
  }), false);
});

test("Aptos authentication fails closed if the current on-chain authentication-key read is unavailable", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-unavailable-012345",
    "nonce-unavailable-0123456789",
    ISSUED_AT,
    EXPIRATION_TIME,
  );
  const message = createAptosPrimaryWalletSignInMessage(input);
  const output = createWalletOutput(account, input);
  const client = {
    config: {},
    async getAccountInfo() { throw new Error("Aptos account state unavailable"); },
  };
  await assert.rejects(
    verifyAptosPrimaryWalletSignIn({ client, expectedMessage: message, serializedOutput: output }),
    /Aptos account state unavailable/,
  );
});

test("Aptos authentication rejects an owner-key rotation that occurs during verification", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-rotation-race-01234",
    "nonce-rotation-race-0123456789",
    ISSUED_AT,
    EXPIRATION_TIME,
  );
  const message = createAptosPrimaryWalletSignInMessage(input);
  const output = createWalletOutput(account, input);
  const correctKey = account.publicKey.authKey().derivedAddress().toString();
  const rotatedKey = Ed25519Account.generate().publicKey.authKey().derivedAddress().toString();
  let accountStateReads = 0;
  const client = {
    config: {},
    async getAccountInfo() {
      accountStateReads += 1;
      return {
        authentication_key: accountStateReads === 1 ? correctKey : rotatedKey,
      };
    },
  };
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client, expectedMessage: message, serializedOutput: output,
  }), false);
  assert.equal(accountStateReads, 2, "the account authentication key must be re-read after message verification");
});

test("Aptos verifier accepts only mainnet chain ID 1 and fails closed on a different ledger", async () => {
  assert.equal(await verifyAptosMainnetChain({
    async getLedgerInfo() { return { chain_id: "1" }; },
  }), true);
  await assert.rejects(
    verifyAptosMainnetChain({ async getLedgerInfo() { return { chain_id: "2" }; } }),
    /official mainnet chain ID/i,
  );
  await assert.rejects(
    verifyAptosMainnetChain({ async getLedgerInfo() { throw new Error("RPC unavailable"); } }),
    /RPC unavailable/i,
  );
});

test("Aptos SIWA rejects malformed and oversized serialized public key or signature values", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-size-0123456789",
    "nonce-size-0123456789",
    "2026-12-06T00:00:00.000Z",
    "2026-12-06T00:05:00.000Z",
  );
  const message = createAptosPrimaryWalletSignInMessage(input);
  const output = createWalletOutput(account, input);
  const client = createClientFor(account);
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client,
    expectedMessage: message,
    serializedOutput: { ...output, signature: "0x123" },
  }), false);
  assert.equal(await verifyAptosPrimaryWalletSignIn({
    client,
    expectedMessage: message,
    serializedOutput: { ...output, signature: "0x" + "00".repeat(16385) },
  }), false);
});
