import assert from "node:assert/strict";
import test from "node:test";

import { SOLANA_DEVNET_TRANSACTION_OPTIONS } from "../solana-devnet-wallet.mjs";

test("DevNet transaction settings are pinned and contain no wallet lifecycle or persistence controls", () => {
  assert.deepEqual(SOLANA_DEVNET_TRANSACTION_OPTIONS, {
    chain: "solana:devnet",
    rpcUrl: "https://api.devnet.solana.com",
    transactionVersion: "legacy",
    estimateResourceLimits: false,
    skipPreflight: false
  });
  assert.equal(Object.hasOwn(SOLANA_DEVNET_TRANSACTION_OPTIONS, "autoConnect"), false);
  assert.equal(Object.hasOwn(SOLANA_DEVNET_TRANSACTION_OPTIONS, "storage"), false);
});
