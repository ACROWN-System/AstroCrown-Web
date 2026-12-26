import assert from "node:assert/strict";
import test from "node:test";

import {
  createSolanaDevnetWalletClient,
  SOLANA_DEVNET_WALLET_OPTIONS
} from "../solana-devnet-wallet.mjs";

test("DevNet wallet configuration never silently reconnects or persists a wallet", () => {
  assert.deepEqual(SOLANA_DEVNET_WALLET_OPTIONS, {
    chain: "solana:devnet",
    autoConnect: false,
    storage: null
  });
});

test("wallet client starts without a connected account or transaction authorization", () => {
  const client = createSolanaDevnetWalletClient();
  const state = client.wallet.getState();

  assert.equal(state.connected, null);
  assert.ok(Array.isArray(state.wallets));
  assert.ok(["pending", "disconnected"].includes(state.status));
  assert.equal(typeof client.wallet.connect, "function");
  assert.equal(typeof client.wallet.disconnect, "function");
  assert.equal(typeof client.wallet.subscribe, "function");
  client[Symbol.dispose]?.();
});
