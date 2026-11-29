import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const deployment = await readFile(
  new URL("../scripts/deploy-staging.mjs", import.meta.url),
  "utf8",
);
const worker = await readFile(
  new URL("../src/index.js", import.meta.url),
  "utf8",
);

const walletFamilies = [
  "evm-eoa",
  "solana-wallet-standard",
  "bitcoin-browser-wallet",
  "tronlink-browser-wallet",
];

test("remote staging status smoke check matches the qualified four-family account contract", () => {
  assert.match(worker, /walletAuthFamily: "qualified-multi-family"/);
  assert.match(worker, /walletAuthFamilies: \["evm-eoa", "solana-wallet-standard", "bitcoin-browser-wallet", "tronlink-browser-wallet"\]/);
  assert.match(deployment, /status\.walletAuthFamily !== "qualified-multi-family"/);
  assert.match(deployment, /matchesExactList\(status\.walletAuthFamilies, REQUIRED_WALLET_AUTH_FAMILIES\)/);

  for (const family of walletFamilies) {
    assert.ok(deployment.includes('"' + family + '"'), "deployment smoke contract omits " + family);
  }

  assert.doesNotMatch(
    deployment,
    /status\.walletAuthFamily !== "evm-eoa"/,
    "the remote status smoke check must not regress to the retired EVM-only family label",
  );
});

test("remote staging diagnostics cover all proof adapters without weakening non-spending safeguards", () => {
  for (const proof of [
    "EIP-191 personal_sign (EVM)",
    "Ed25519 or OCMS v1 message proof (Solana mainnet)",
    "BIP-322 Simple (Bitcoin mainnet P2WPKH/P2TR)",
    "TIP-191 off-chain message proof (TRON mainnet, TronLink)",
  ]) {
    assert.ok(worker.includes(proof), "Worker diagnostics omit " + proof);
    assert.ok(deployment.includes('includes("' + proof + '")'), "deployment smoke check omits " + proof);
  }

  assert.match(deployment, /diagnostics\.signInAuthorizesTransaction !== false/);
  assert.match(deployment, /diagnostics\.paymentAcceptanceEnabled !== false/);
  assert.match(deployment, /diagnostics\.accountRecovery !== "none;/);

  // The pre-existing EVM challenge endpoint remains independently qualified.
  assert.match(deployment, /walletChallenge\.walletFamily !== "evm-eoa"/);
  assert.match(deployment, /walletChallenge\.transactionAuthorized !== false/);
});
