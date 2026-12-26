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

  assert.ok(!state.connected, "the client must not reconnect or select an account automatically");
  assert.ok(Array.isArray(state.wallets));
  assert.notEqual(state.status, "connected");
  assert.equal(Object.hasOwn(client, "payer"), false);
  assert.equal(Object.hasOwn(client, "identity"), false);
  assert.equal(typeof client.wallet.connect, "function");
  assert.equal(typeof client.wallet.disconnect, "function");
  assert.equal(typeof client.wallet.subscribe, "function");
  client[Symbol.dispose]?.();
});
