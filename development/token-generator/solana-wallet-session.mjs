/**
 * Read-only bridge to the same-origin AstroCrown Account Wallet Standard session.
 *
 * This module does not own site-wide wallet permissions. It observes public
 * Wallet Standard accounts that the user has already authorized for this origin.
 * A new connection is requested only when the user explicitly selects a wallet
 * with no currently exposed accounts. Clearing Token Studio's selection never
 * calls standard:disconnect and therefore never revokes the Account session.
 */

import { getOrCreateUiWalletAccountForStandardWalletAccount } from "@wallet-standard/ui-registry";
import { createTransactionSignerFromWalletAccount } from "@solana/wallet-account-signer";
import { createClient, extendClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { SOLANA_DEVNET_RPC_URL } from "./solana-devnet-rpc.mjs";

export const ACCOUNT_WALLET_SESSION_STORAGE_KEY = "astrocrown.wallet-session.v3";
export const ACCOUNT_WORKSPACE_STORAGE_KEY = "astrocrown.account.workspace.v1";
export const ACCOUNT_WORKSPACE_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
export const SOLANA_SIGN_TRANSACTION_FEATURE = "solana:signTransaction";

const SUPPORTED_SOLANA_CHAINS = new Set([
  "solana:mainnet",
  "solana:devnet",
  "solana:testnet",
]);

function getLocalStorageSafely(windowObject = globalThis) {
  try { return windowObject?.localStorage || null; } catch { return null; }
}

function getSessionStorageSafely(windowObject = globalThis) {
  try { return windowObject?.sessionStorage || null; } catch { return null; }
}

function canonicalName(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function safeStorageRead(storage, key) {
  try {
    return storage && typeof storage.getItem === "function" ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

/**
 * Reads Account's public wallet-session metadata. The values are hints only;
 * they are never proof of a live provider permission or a signer.
 */
export function readAccountWalletSessionRecords(storage = getLocalStorageSafely()) {
  const raw = safeStorageRead(storage, ACCOUNT_WALLET_SESSION_STORAGE_KEY);
  if (!raw) return Object.freeze([]);
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return Object.freeze([]);
    const valid = parsed.filter((item) =>
      item && typeof item === "object" &&
      item.family === "solana" &&
      typeof item.providerName === "string" && item.providerName.length > 0 && item.providerName.length <= 100 &&
      typeof item.address === "string" && item.address.length >= 32 && item.address.length <= 64 &&
      typeof item.chainNamespace === "string" && item.chainNamespace === "solana" &&
      typeof item.chainReference === "string" && item.chainReference.length <= 128
    ).slice(0, 20).map((item) => Object.freeze({
      providerName: item.providerName,
      address: item.address,
      chainNamespace: item.chainNamespace,
      chainReference: item.chainReference,
    }));
    return Object.freeze(valid);
  } catch {
    return Object.freeze([]);
  }
}

export function readAccountWorkspaceId(storage = getSessionStorageSafely()) {
  const value = safeStorageRead(storage, ACCOUNT_WORKSPACE_STORAGE_KEY);
  return ACCOUNT_WORKSPACE_ID_PATTERN.test(value || "") ? value : null;
}

/**
 * Returns the immutable Account owner identity when a valid workspace session
 * exists. It deliberately does not trigger wallet connection or authentication.
 */
export async function readAccountSessionContext({
  fetchImpl = globalThis.fetch,
  origin = globalThis.location?.origin,
  sessionStorage = getSessionStorageSafely(),
} = {}) {
  const workspaceId = readAccountWorkspaceId(sessionStorage);
  if (!workspaceId || typeof fetchImpl !== "function" || typeof origin !== "string") {
    return Object.freeze({ authenticated: false, primaryIdentityWallet: null, workspaceAvailable: false });
  }
  try {
    const url = new URL("/w/" + workspaceId + "/api/account/status", origin);
    const response = await fetchImpl(url.toString(), {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    if (!response || !response.ok) {
      return Object.freeze({ authenticated: false, primaryIdentityWallet: null, workspaceAvailable: true });
    }
    const payload = await response.json();
    if (payload?.authenticated !== true || !payload.primaryIdentityWallet ||
        typeof payload.primaryIdentityWallet.address !== "string") {
      return Object.freeze({ authenticated: false, primaryIdentityWallet: null, workspaceAvailable: true });
    }
    return Object.freeze({
      authenticated: true,
      accountIdentifier: typeof payload.accountIdentifier === "string" ? payload.accountIdentifier : null,
      primaryIdentityWallet: Object.freeze({
        address: payload.primaryIdentityWallet.address,
        chainNamespace: payload.primaryIdentityWallet.chainNamespace || null,
        chainReference: payload.primaryIdentityWallet.chainReference || null,
        family: payload.primaryIdentityWallet.family || null,
        immutable: payload.primaryIdentityWallet.immutable === true,
      }),
      workspaceAvailable: true,
    });
  } catch {
    return Object.freeze({ authenticated: false, primaryIdentityWallet: null, workspaceAvailable: true });
  }
}

function featureSupportsLegacyTransactions(wallet) {
  const feature = wallet?.features?.[SOLANA_SIGN_TRANSACTION_FEATURE];
  return Boolean(
    feature &&
    typeof feature.signTransaction === "function" &&
    Array.isArray(feature.supportedTransactionVersions) &&
    feature.supportedTransactionVersions.includes("legacy")
  );
}

export function accountSupportsLegacySolanaTransactions(wallet, account, chain) {
  return Boolean(
    wallet && account &&
    SUPPORTED_SOLANA_CHAINS.has(chain) &&
    Array.isArray(wallet.chains) && wallet.chains.includes(chain) &&
    Array.isArray(account.chains) && account.chains.includes(chain) &&
    Array.isArray(account.features) && account.features.includes(SOLANA_SIGN_TRANSACTION_FEATURE) &&
    featureSupportsLegacyTransactions(wallet)
  );
}

function matchingAccountRecord(records, wallet, account) {
  const provider = canonicalName(wallet?.name);
  const address = account?.address;
  return records.find((record) =>
    record.address === address &&
    canonicalName(record.providerName) === provider
  ) || records.find((record) => record.address === address) || null;
}

function makeRegistrationEvent(windowObject, api) {
  const EventConstructor = windowObject.Event || globalThis.Event;
  if (typeof EventConstructor !== "function") return null;
  const event = new EventConstructor("wallet-standard:app-ready");
  Object.defineProperty(event, "detail", { value: api, enumerable: true });
  return event;
}

/**
 * Wallet Standard registry for a single Token Studio page.
 *
 * - observes wallet registrations and account changes;
 * - never connects or disconnects automatically;
 * - exposes live accounts only, never trusts stored metadata as authorization.
 */
export function createSolanaWalletSessionRegistry({
  windowObject = globalThis.window,
  localStorage = getLocalStorageSafely(windowObject),
  onError = () => {},
} = {}) {
  if (!windowObject || typeof windowObject.addEventListener !== "function" ||
      typeof windowObject.dispatchEvent !== "function") {
    throw new TypeError("A browser window with event support is required.");
  }

  const wallets = new Set();
  const walletSubscriptions = new Map();
  const listeners = new Set();
  let started = false;
  let disposed = false;
  let sequence = 0;

  function notify() {
    if (disposed) return;
    const snapshot = getWallets();
    for (const listener of listeners) {
      try { listener(snapshot); } catch (error) { onError(error); }
    }
  }

  function walletIsRelevant(wallet) {
    return Boolean(
      wallet && typeof wallet.name === "string" &&
      wallet.features &&
      wallet.features["standard:connect"] &&
      typeof wallet.features["standard:connect"].connect === "function" &&
      featureSupportsLegacyTransactions(wallet)
    );
  }

  function subscribeToWallet(wallet) {
    if (walletSubscriptions.has(wallet)) return;
    const events = wallet.features?.["standard:events"];
    if (!events || typeof events.on !== "function") {
      walletSubscriptions.set(wallet, () => {});
      return;
    }
    try {
      const stop = events.on("change", notify);
      walletSubscriptions.set(wallet, typeof stop === "function" ? stop : () => {});
    } catch (error) {
      walletSubscriptions.set(wallet, () => {});
      onError(error);
    }
  }

  function registerWallet(...incoming) {
    if (disposed) return;
    for (const wallet of incoming) {
      if (!walletIsRelevant(wallet) || wallets.has(wallet)) continue;
      wallets.add(wallet);
      sequence += 1;
      subscribeToWallet(wallet);
    }
    notify();
  }

  const walletStandardApi = Object.freeze({ register: registerWallet });
  function handleRegistration(event) {
    if (event && typeof event.detail === "function") {
      try { event.detail(walletStandardApi); } catch (error) { onError(error); }
    }
  }

  async function start() {
    if (disposed) throw new Error("The Wallet Standard session registry has been disposed.");
    if (started) return getWallets();
    started = true;
    windowObject.addEventListener("wallet-standard:register-wallet", handleRegistration);
    const readyEvent = makeRegistrationEvent(windowObject, walletStandardApi);
    if (readyEvent) windowObject.dispatchEvent(readyEvent);
    await new Promise((resolve) => {
      const schedule = typeof windowObject.setTimeout === "function"
        ? windowObject.setTimeout.bind(windowObject)
        : setTimeout;
      schedule(resolve, 100);
    });
    return getWallets();
  }

  function getWallets() {
    const records = readAccountWalletSessionRecords(localStorage);
    const results = [];
    for (const wallet of wallets) {
      const liveAccounts = Array.isArray(wallet.accounts) ? wallet.accounts : [];
      const accounts = liveAccounts.map((account) => {
        const supportedChains = Array.isArray(account?.chains)
          ? account.chains.filter((chain) => SUPPORTED_SOLANA_CHAINS.has(chain))
          : [];
        return Object.freeze({
          address: account.address,
          walletAccount: account,
          label: account.label || null,
          chains: Object.freeze(supportedChains),
          transactionSigningAvailable: Boolean(
            accountSupportsLegacySolanaTransactions(wallet, account, "solana:devnet") ||
            accountSupportsLegacySolanaTransactions(wallet, account, "solana:mainnet")
          ),
          legacyVersionAvailable: featureSupportsLegacyTransactions(wallet),
          previouslyConnectedOnSite: Boolean(matchingAccountRecord(records, wallet, account)),
        });
      });
      results.push(Object.freeze({
        wallet,
        name: wallet.name.slice(0, 64),
        icon: typeof wallet.icon === "string" ? wallet.icon : "",
        accounts: Object.freeze(accounts),
        registrationSequence: sequence,
      }));
    }
    return Object.freeze(results);
  }

  function subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("A wallet session listener is required.");
    listeners.add(listener);
    listener(getWallets());
    return () => listeners.delete(listener);
  }

  async function connect(wallet) {
    if (disposed || !wallets.has(wallet)) {
      throw new Error("Select a currently detected Wallet Standard provider before connecting.");
    }
    const feature = wallet.features?.["standard:connect"];
    if (!feature || typeof feature.connect !== "function") {
      throw new Error("The selected wallet does not expose the standard connection feature.");
    }
    // Called only from the explicit Connect button; never from discovery/start().
    const result = await feature.connect();
    if (result?.accounts && Array.isArray(result.accounts)) {
      notify();
      return result.accounts;
    }
    notify();
    return Array.isArray(wallet.accounts) ? wallet.accounts : [];
  }

  function createSignerSession(wallet, account, chain) {
    if (chain !== "solana:devnet") {
      throw new Error("This wallet bridge currently enables transaction signing only for the separately verified Solana DevNet adapter. Mainnet and Testnet signing are not enabled here.");
    }
    if (!wallets.has(wallet) || !Array.isArray(wallet.accounts) ||
        !wallet.accounts.some((candidate) => candidate === account || candidate.address === account?.address)) {
      throw new Error("The wallet account is no longer active in this browser session. Select it again.");
    }
    if (!accountSupportsLegacySolanaTransactions(wallet, account, chain)) {
      throw new Error("The selected Wallet Standard account does not support legacy transaction signing on " + chain + ".");
    }
    const uiAccount = getOrCreateUiWalletAccountForStandardWalletAccount(wallet, account);
    const signer = createTransactionSignerFromWalletAccount(uiAccount, chain);
    if (signer.address !== account.address) {
      throw new Error("The Solana Kit signer address did not match the selected Wallet Standard account.");
    }
    const client = createClient()
      .use((current) => extendClient(current, { payer: signer, identity: signer }))
      .use(solanaRpc({
        rpcUrl: SOLANA_DEVNET_RPC_URL,
        transactionConfig: {
          version: "legacy",
          estimateResourceLimits: false,
        },
        skipPreflight: false,
      }));
    return Object.freeze({ wallet, account, chain, signer, client, address: account.address });
  }

  function isSessionCurrent(session) {
    return Boolean(
      !disposed && session && wallets.has(session.wallet) &&
      Array.isArray(session.wallet.accounts) &&
      session.wallet.accounts.some((account) =>
        account && account.address === session.address &&
        accountSupportsLegacySolanaTransactions(session.wallet, account, session.chain)
      )
    );
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (started) windowObject.removeEventListener("wallet-standard:register-wallet", handleRegistration);
    for (const stop of walletSubscriptions.values()) {
      try { stop(); } catch (error) { onError(error); }
    }
    walletSubscriptions.clear();
    wallets.clear();
    listeners.clear();
    // Deliberately do not call standard:disconnect. Token Studio must not revoke
    // the shared Account permission when its local signer selection is cleared.
  }

  return Object.freeze({
    start,
    subscribe,
    getWallets,
    connect,
    createSignerSession,
    isSessionCurrent,
    dispose,
  });
}
