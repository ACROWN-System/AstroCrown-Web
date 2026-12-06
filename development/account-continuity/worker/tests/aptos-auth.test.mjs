import test from "node:test";
import assert from "node:assert/strict";
import {
  Account,
  Ed25519Account,
  Ed25519PrivateKey,
  MultiEd25519Account,
  MultiEd25519PublicKey,
  MultiKeyAccount,
  SigningSchemeInput,
} from "@aptos-labs/ts-sdk";
import {
  createSignInSigningMessage,
  getSignInPublicKeyScheme,
  serializeSignInOutput,
} from "@aptos-labs/siwa";
import {
  APTOS_ADDRESS_FORMAT,
  APTOS_MAINNET_CHAIN_ID,
  APTOS_MAINNET_CHAIN_NAMESPACE,
  APTOS_MAINNET_CHAIN_REFERENCE,
  APTOS_SIWA_PROOF_METHOD,
  APTOS_SIGN_MESSAGE_PROOF_METHOD,
  APTOS_WALLET_FAMILY,
  APTOS_WALLET_STANDARD_CHAIN,
  createAptosPrimaryWalletSignInInput,
  createAptosPrimaryWalletSignInMessage,
  createAptosWalletStandardMessageChallenge,
  parseAptosWalletStandardSignedMessage,
  verifyAptosWalletStandardSignMessage,
  normalizeAptosPrimaryWalletAddress,
  normalizeAptosAuthenticationKey,
  APTOS_SIWA_SIGNATURE_SCHEMES,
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

async function createWalletOutputForNativeAccount(account, input) {
  const message = createAptosPrimaryWalletSignInMessage(input);
  const signature = account.sign(createSignInSigningMessage(message));
  const type = await getSignInPublicKeyScheme(account.publicKey);
  return serializeSignInOutput({
    type,
    signature,
    input,
    account: {
      address: account.accountAddress,
      publicKey: account.publicKey,
    },
  });
}

function createWalletStandardMessageOutput(account, challenge, overrides = {}) {
  const signature = account.sign(new TextEncoder().encode(challenge.fullMessage));
  return {
    address: challenge.address,
    application: challenge.application,
    chainId: challenge.chainId,
    fullMessage: challenge.fullMessage,
    message: challenge.message,
    nonce: challenge.nonce,
    prefix: "APTOS",
    publicKey: account.publicKey.bcsToHex().toString(),
    signature: signature.bcsToHex().toString(),
    ...overrides,
  };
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

test("Aptos Wallet Standard fallback creates the canonical application/account/nonce/mainnet message", () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-sign-message-0123456789",
    "nonce-aptos-sign-message-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  assert.equal(challenge.proofMethod, APTOS_SIGN_MESSAGE_PROOF_METHOD);
  assert.equal(challenge.application, "https://astrocrown.example");
  assert.equal(challenge.chainId, 1);
  assert.equal(challenge.address, address);
  const parsed = parseAptosWalletStandardSignedMessage(challenge.fullMessage);
  assert.deepEqual(parsed, {
    application: "https://astrocrown.example",
    address,
    nonce: "nonce-aptos-sign-message-0123456789",
    chainId: 1,
    message: challenge.message,
  });
  assert.equal(challenge.fullMessage, [
    "Aptos",
    "https://astrocrown.example",
    address,
    "nonce-aptos-sign-message-0123456789",
    "1",
    challenge.message,
  ].join("\n"));
});

test("Aptos Wallet Standard message fallback verifies exact signed bytes and current account authority", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-message-valid-0123456789",
    "nonce-aptos-message-valid-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const output = createWalletStandardMessageOutput(account, challenge);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client: createClientFor(account),
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output,
  }), true);
});

test("Aptos Wallet Standard message fallback accepts the official minimal response shape with optional metadata omitted", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-optional-fields-0123456789",
    "nonce-aptos-optional-fields-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const completeOutput = createWalletStandardMessageOutput(account, challenge);
  const {
    application: _application,
    chainId: _chainId,
    ...officialMinimalOutput
  } = completeOutput;
  assert.equal(
    await verifyAptosWalletStandardSignMessage({
      client: createClientFor(account),
      expectedFullMessage: challenge.fullMessage,
      expectedOrigin: "https://astrocrown.example",
      output: officialMinimalOutput,
    }),
    true,
  );
});

test("Aptos Wallet Standard message fallback rejects malformed optional metadata without treating it as an RPC failure", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-optional-malformed-0123456789",
    "nonce-aptos-optional-malformed-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const output = createWalletStandardMessageOutput(account, challenge);
  const client = createClientFor(account);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output: { ...output, address: "not-an-address" },
  }), false);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output: { ...output, chainId: 2 },
  }), false);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output: { ...output, application: "https://attacker.example" },
  }), false);
});

test("Aptos Wallet Standard message fallback verifies all four native schemes and rejects malformed key payloads", async (t) => {
  const multiEd25519Signers = [Ed25519PrivateKey.generate(), Ed25519PrivateKey.generate()];
  const multiEd25519 = new MultiEd25519Account({
    publicKey: new MultiEd25519PublicKey({
      publicKeys: multiEd25519Signers.map((signer) => signer.publicKey()),
      threshold: 2,
    }),
    signers: multiEd25519Signers,
  });
  const singleKey = Account.generate({ scheme: SigningSchemeInput.Secp256k1Ecdsa });
  const multiKeySigners = [
    Account.generate({ scheme: SigningSchemeInput.Secp256k1Ecdsa }),
    Account.generate({ scheme: SigningSchemeInput.Secp256k1Ecdsa }),
  ];
  const multiKey = MultiKeyAccount.fromPublicKeysAndSigners({
    publicKeys: multiKeySigners.map((signer) => signer.publicKey),
    signaturesRequired: 2,
    signers: multiKeySigners,
  });
  const cases = [
    ["ed25519", Ed25519Account.generate()],
    ["multi_ed25519", multiEd25519],
    ["single_key", singleKey],
    ["multi_key", multiKey],
  ];
  for (const [scheme, account] of cases) {
    await t.test(scheme, async () => {
      const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
      const challenge = createAptosWalletStandardMessageChallenge(
        { origin: "https://astrocrown.example" },
        address,
        "challenge-aptos-native-" + scheme + "-0123456789",
        "nonce-aptos-native-" + scheme + "-0123456789",
        "2026-12-06T00:05:00.000Z",
      );
      const output = createWalletStandardMessageOutput(account, challenge);
      assert.equal(await verifyAptosWalletStandardSignMessage({
        client: createClientFor(account),
        expectedFullMessage: challenge.fullMessage,
        expectedOrigin: "https://astrocrown.example",
        output,
      }), true);
    });
  }

  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-derived-0123456789",
    "nonce-aptos-derived-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const output = createWalletStandardMessageOutput(account, challenge);
  for (const unsupportedScheme of ["solana_derived", "ethereum_derived"]) {
    assert.equal(await verifyAptosWalletStandardSignMessage({
      client: createClientFor(account),
      expectedFullMessage: challenge.fullMessage,
      expectedOrigin: "https://astrocrown.example",
      output: { ...output, publicKey: "0x00" },
    }), false, unsupportedScheme + " cannot be smuggled in through a native signature payload");
  }
});

test("Aptos Wallet Standard message fallback rejects application spoofing, other origins and altered message fields", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-message-spoof-0123456789",
    "nonce-aptos-message-spoof-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const output = createWalletStandardMessageOutput(account, challenge);
  const client = createClientFor(account);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output: { ...output, application: "https://attacker.example" },
  }), false);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://attacker.example",
    output,
  }), false);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output: { ...output, message: "sign in to attacker.example" },
  }), false);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage + "\\nInjected",
    expectedOrigin: "https://astrocrown.example",
    output,
  }), false);
});

test("Aptos stateless accounts authenticate with the protocol default authentication key equal to the address", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const defaultAuthenticationKey = normalizeAptosAuthenticationKey(
    account.publicKey.authKey().derivedAddress().toString(),
  );
  assert.equal(defaultAuthenticationKey, address);

  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-stateless-0123456789",
    "nonce-aptos-stateless-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const output = createWalletStandardMessageOutput(account, challenge);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client: createClientFor(account, address),
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output,
  }), true);
});

test("Aptos Wallet Standard fallback fails closed if the account authentication key rotates during verification", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const replacement = Ed25519Account.generate();
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-key-rotation-0123456789",
    "nonce-aptos-key-rotation-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const output = createWalletStandardMessageOutput(account, challenge);
  const initialKey = normalizeAptosAuthenticationKey(account.publicKey.authKey().derivedAddress().toString());
  const rotatedKey = normalizeAptosAuthenticationKey(replacement.publicKey.authKey().derivedAddress().toString());
  let reads = 0;
  const client = {
    config: {},
    async getAccountInfo() {
      reads += 1;
      return { authentication_key: reads === 1 ? initialKey : rotatedKey };
    },
  };
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client,
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output,
  }), false);
  assert.equal(reads, 2, "the verifier must re-read the current key after signature verification");
});

test("Aptos Wallet Standard message fallback rejects an invalid signer, stale owner key and verifier outage", async () => {
  const account = Ed25519Account.generate();
  const other = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const challenge = createAptosWalletStandardMessageChallenge(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-message-key-0123456789",
    "nonce-aptos-message-key-0123456789",
    "2026-12-06T00:05:00.000Z",
  );
  const output = createWalletStandardMessageOutput(account, challenge);
  assert.equal(await verifyAptosWalletStandardSignMessage({
    client: createClientFor(account, other.publicKey.authKey().derivedAddress().toString()),
    expectedFullMessage: challenge.fullMessage,
    expectedOrigin: "https://astrocrown.example",
    output,
  }), false);
  await assert.rejects(
    verifyAptosWalletStandardSignMessage({
      client: { config: {}, async getAccountInfo() { throw new Error("Aptos node unavailable"); } },
      expectedFullMessage: challenge.fullMessage,
      expectedOrigin: "https://astrocrown.example",
      output,
    }),
    /Aptos node unavailable/,
  );
});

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

test("Aptos account authentication accepts each of the four native SIWA public-key schemes", async (t) => {
  assert.deepEqual(APTOS_SIWA_SIGNATURE_SCHEMES, [
    "ed25519",
    "multi_ed25519",
    "single_key",
    "multi_key",
  ]);

  const nativeAccounts = [];

  const legacyEd25519 = Ed25519Account.generate();
  nativeAccounts.push({ account: legacyEd25519, expectedType: "ed25519" });

  const multiEd25519Signers = [Ed25519PrivateKey.generate(), Ed25519PrivateKey.generate()];
  const multiEd25519 = new MultiEd25519Account({
    publicKey: new MultiEd25519PublicKey({
      publicKeys: multiEd25519Signers.map((signer) => signer.publicKey()),
      threshold: 2,
    }),
    signers: multiEd25519Signers,
  });
  nativeAccounts.push({ account: multiEd25519, expectedType: "multi_ed25519" });

  const singleKey = Account.generate({ scheme: SigningSchemeInput.Secp256k1Ecdsa });
  nativeAccounts.push({ account: singleKey, expectedType: "single_key" });

  const multiKeySigners = [
    Account.generate({ scheme: SigningSchemeInput.Secp256k1Ecdsa }),
    Account.generate({ scheme: SigningSchemeInput.Secp256k1Ecdsa }),
  ];
  const multiKey = MultiKeyAccount.fromPublicKeysAndSigners({
    publicKeys: multiKeySigners.map((signer) => signer.publicKey),
    signaturesRequired: 2,
    signers: multiKeySigners,
  });
  nativeAccounts.push({ account: multiKey, expectedType: "multi_key" });

  for (const [index, item] of nativeAccounts.entries()) {
    await t.test(item.expectedType, async () => {
      const address = normalizeAptosPrimaryWalletAddress(item.account.accountAddress.toString()).address;
      const input = createAptosPrimaryWalletSignInInput(
        { origin: "https://astrocrown.example" },
        address,
        "challenge-aptos-native-" + item.expectedType + "-012345",
        "nonce-native-" + item.expectedType + "-0123456789",
        ISSUED_AT,
        EXPIRATION_TIME,
      );
      const message = createAptosPrimaryWalletSignInMessage(input);
      const output = await createWalletOutputForNativeAccount(item.account, input);
      assert.equal(output.type, item.expectedType);
      assert.equal(await verifyAptosPrimaryWalletSignIn({
        client: createClientFor(item.account),
        expectedMessage: message,
        serializedOutput: output,
      }), true);
    });
  }
});

test("Aptos account authentication rejects SIWA cross-chain derived-wallet schemes until separately qualified", async () => {
  const account = Ed25519Account.generate();
  const address = normalizeAptosPrimaryWalletAddress(account.accountAddress.toString()).address;
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-derived-scheme-01234",
    "nonce-derived-scheme-0123456789",
    ISSUED_AT,
    EXPIRATION_TIME,
  );
  const output = createWalletOutput(account, input);
  for (const unsupportedType of ["solana_derived", "ethereum_derived"]) {
    assert.equal(await verifyAptosPrimaryWalletSignIn({
      client: createClientFor(account),
      expectedMessage: createAptosPrimaryWalletSignInMessage(input),
      serializedOutput: { ...output, type: unsupportedType },
    }), false);
  }
});

test("Aptos authentication-key values must be full 32-byte hex, not short account-address notation", () => {
  const key = "0x" + "A".repeat(64);
  assert.equal(normalizeAptosAuthenticationKey(key), "0x" + "a".repeat(64));
  assert.throws(() => normalizeAptosAuthenticationKey("0x1"), /complete 32-byte/i);
  assert.throws(() => normalizeAptosAuthenticationKey("0x" + "a".repeat(63)), /complete 32-byte/i);
  assert.throws(() => normalizeAptosAuthenticationKey("0x" + "g".repeat(64)), /complete 32-byte/i);
  assert.throws(() => normalizeAptosAuthenticationKey(" " + key), /complete 32-byte/i);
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
  const issuedAt = new Date(Date.now() - 30_000).toISOString();
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
  const input = createAptosPrimaryWalletSignInInput(
    { origin: "https://astrocrown.example" },
    address,
    "challenge-aptos-negative-0123456789",
    "nonce-negative-0123456789abcdef",
    issuedAt,
    expiresAt,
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
