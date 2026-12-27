import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCOUNT_WALLET_SESSION_STORAGE_KEY,
  ACCOUNT_WORKSPACE_ID_PATTERN,
  accountSupportsLegacySolanaTransactions,
  createSolanaWalletSessionRegistry,
  readAccountWalletSessionRecords,
  readAccountWorkspaceId,
  readAccountSessionContext,
} from "../solana-wallet-session.mjs";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
}

function createWallet({ accounts = [], name = "Fixture Wallet", chains = ["solana:devnet"], versions = ["legacy"] } = {}) {
  const listeners = new Set();
  const wallet = {
    name,
    icon: "",
    chains,
    accounts,
    connectCalls: 0,
    disconnectCalls: 0,
    features: {
      "standard:connect": {
        version: "1.0.0",
        async connect() {
          wallet.connectCalls += 1;
          return { accounts: wallet.accounts };
        },
      },
      "standard:disconnect": {
        version: "1.0.0",
        async disconnect() { wallet.disconnectCalls += 1; },
      },
      "standard:events": {
        version: "1.0.0",
        on(event, callback) {
          if (event === "change") listeners.add(callback);
          return () => listeners.delete(callback);
        },
      },
      "solana:signTransaction": {
        version: "1.0.0",
        supportedTransactionVersions: versions,
        async signTransaction() { return []; },
      },
    },
    emitChange() { for (const callback of listeners) callback({ accounts: wallet.accounts }); },
  };
  return wallet;
}

function createAccount(address, chains = ["solana:devnet"]) {
  return {
    address,
    chains,
    features: ["solana:signTransaction"],
    publicKey: new Uint8Array(32).fill(7),
  };
}

function createWindow() {
  const listeners = new Map();
  class FakeEvent {
    constructor(type) { this.type = type; }
  }
  return {
    Event: FakeEvent,
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
    addEventListener(type, callback) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(callback);
    },
    removeEventListener(type, callback) { listeners.get(type)?.delete(callback); },
    dispatchEvent(event) {
      for (const callback of listeners.get(event.type) || []) callback(event);
      return true;
    },
    setTimeout,
    registerWallet(wallet) {
      this.dispatchEvent({
        type: "wallet-standard:register-wallet",
        detail: (api) => api.register(wallet),
      });
    },
  };
}

test("Account wallet-session records are hints only and malformed records fail closed", () => {
  const storage = memoryStorage({
    [ACCOUNT_WALLET_SESSION_STORAGE_KEY]: JSON.stringify([
      { family: "solana", providerName: "Phantom", address: "11111111111111111111111111111111", chainNamespace: "solana", chainReference: "mainnet" },
      { family: "evm", providerName: "MetaMask", address: "0x123", chainNamespace: "eip155", chainReference: "1" },
    ]),
  });
  const records = readAccountWalletSessionRecords(storage);
  assert.equal(records.length, 1);
  assert.equal(records[0].providerName, "Phantom");
  assert.equal(records[0].address, "11111111111111111111111111111111");
  assert.equal(Object.isFrozen(records), true);
  assert.deepEqual(readAccountWalletSessionRecords(memoryStorage({
    [ACCOUNT_WALLET_SESSION_STORAGE_KEY]: "{",
  })), []);
});

test("Account workspace routing reads only a valid same-tab workspace ID", () => {
  assert.equal(ACCOUNT_WORKSPACE_ID_PATTERN.test("A".repeat(22)), true);
  assert.equal(readAccountWorkspaceId(memoryStorage({
    "astrocrown.account.workspace.v1": "B".repeat(22),
  })), "B".repeat(22));
  assert.equal(readAccountWorkspaceId(memoryStorage({
    "astrocrown.account.workspace.v1": "bad",
  })), null);
});

test("Account status is a read-only same-origin request in the active workspace", async () => {
  let called;
  const workspace = "C".repeat(22);
  const result = await readAccountSessionContext({
    origin: "https://astrocrown.example",
    sessionStorage: memoryStorage({ "astrocrown.account.workspace.v1": workspace }),
    fetchImpl: async (url, options) => {
      called = { url, options };
      return new Response(JSON.stringify({
        authenticated: true,
        accountIdentifier: "AC-1234567890",
        primaryIdentityWallet: {
          address: "OwnerPublicAddress",
          chainNamespace: "eip155",
          chainReference: "1",
          immutable: true,
        },
      }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  assert.equal(called.url, "https://astrocrown.example/w/" + workspace + "/api/account/status");
  assert.equal(called.options.method, "GET");
  assert.equal(called.options.credentials, "same-origin");
  assert.equal(result.authenticated, true);
  assert.equal(result.primaryIdentityWallet.immutable, true);
});

test("Account status is never guessed when no active workspace ID exists", async () => {
  let called = false;
  const result = await readAccountSessionContext({
    origin: "https://astrocrown.example",
    sessionStorage: memoryStorage(),
    fetchImpl: async () => { called = true; throw new Error("must not fetch"); },
  });
  assert.equal(called, false);
  assert.equal(result.authenticated, false);
  assert.equal(result.primaryIdentityWallet, null);
});

test("only a live Wallet Standard account advertising the selected cluster and legacy signing qualifies", () => {
  const wallet = createWallet({ chains: ["solana:devnet", "solana:mainnet"] });
  const devnet = createAccount("11111111111111111111111111111111");
  const mainnet = createAccount("B".repeat(44), ["solana:mainnet"]);
  const wrongChain = createAccount("C".repeat(44), ["solana:testnet"]);
  assert.equal(accountSupportsLegacySolanaTransactions(wallet, devnet, "solana:devnet"), true);
  assert.equal(accountSupportsLegacySolanaTransactions(wallet, mainnet, "solana:mainnet"), true);
  assert.equal(accountSupportsLegacySolanaTransactions(wallet, wrongChain, "solana:devnet"), false);
  assert.equal(accountSupportsLegacySolanaTransactions(createWallet({ versions: [0] }), devnet, "solana:devnet"), false);
  assert.equal(accountSupportsLegacySolanaTransactions(wallet, devnet, "solana:localnet"), false);
});

test("existing Account wallet permissions are reused without a second connection prompt", async () => {
  const windowObject = createWindow();
  const address = "11111111111111111111111111111111";
  const wallet = createWallet({ accounts: [createAccount(address)] });
  windowObject.localStorage.setItem(ACCOUNT_WALLET_SESSION_STORAGE_KEY, JSON.stringify([
    { family: "solana", providerName: wallet.name, address, chainNamespace: "solana", chainReference: "mainnet" },
  ]));
  let latest;
  const registry = createSolanaWalletSessionRegistry({ windowObject });
  registry.subscribe((snapshot) => { latest = snapshot; });
  await registry.start();
  windowObject.registerWallet(wallet);
  const entry = latest.find((item) => item.name === wallet.name);
  assert.ok(entry);
  assert.equal(entry.accounts.length, 1);
  assert.equal(entry.accounts[0].previouslyConnectedOnSite, true);
  assert.equal(entry.accounts[0].transactionSigningAvailable, true);
  assert.equal(wallet.connectCalls, 0);
  const selected = entry.accounts[0];
  const liveAccount = wallet.accounts[0];
  const session = registry.createSignerSession(wallet, liveAccount, "solana:devnet");
  assert.equal(session.address, address);
  assert.equal(session.client.payer.address, address);
  assert.equal(registry.isSessionCurrent(session), true);
  assert.equal(wallet.connectCalls, 0);
  registry.dispose();
  assert.equal(wallet.disconnectCalls, 0, "clearing Token Studio must not revoke Account's origin-wide wallet permission");
});

test("connecting an unavailable wallet is initiated only by an explicit Connect operation", async () => {
  const windowObject = createWindow();
  const wallet = createWallet({ accounts: [] });
  const registry = createSolanaWalletSessionRegistry({ windowObject });
  await registry.start();
  windowObject.registerWallet(wallet);
  assert.equal(wallet.connectCalls, 0);
  await registry.connect(wallet);
  assert.equal(wallet.connectCalls, 1);
  registry.dispose();
  assert.equal(wallet.disconnectCalls, 0);
});

test("Mainnet and Testnet signer clients remain unavailable until their RPC adapters are qualified", async () => {
  const windowObject = createWindow();
  const mainnetAccount = createAccount("11111111111111111111111111111111", ["solana:mainnet"]);
  const wallet = createWallet({ accounts: [mainnetAccount], chains: ["solana:mainnet"] });
  const registry = createSolanaWalletSessionRegistry({ windowObject });
  await registry.start();
  windowObject.registerWallet(wallet);
  assert.throws(
    () => registry.createSignerSession(wallet, mainnetAccount, "solana:mainnet"),
    /only for the separately verified Solana DevNet adapter/
  );
  registry.dispose();
});

test("a provider account/network change invalidates the selected signer session", async () => {
  const windowObject = createWindow();
  const account = createAccount("11111111111111111111111111111111");
  const wallet = createWallet({ accounts: [account] });
  const registry = createSolanaWalletSessionRegistry({ windowObject });
  await registry.start();
  windowObject.registerWallet(wallet);
  const session = registry.createSignerSession(wallet, account, "solana:devnet");
  assert.equal(registry.isSessionCurrent(session), true);
  wallet.accounts = [createAccount("ComputeBudget111111111111111111111111111111", ["solana:mainnet"])];
  wallet.emitChange();
  assert.equal(registry.isSessionCurrent(session), false);
  registry.dispose();
});
