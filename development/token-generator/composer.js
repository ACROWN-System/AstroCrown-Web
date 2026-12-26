import { buildSolanaInstructionPlan, validateTokenConfiguration } from "./solana-token-config.mjs";
import { getNetworkId, getSelectableChains, getCandidateChains, OPERATING_MODES } from "./chain-capabilities.mjs";
import { buildFeatureQuote, parseAssetAmount } from "./pricing.mjs";
import { getAssetFormatCompatibility, ASSET_COMPATIBILITY_SOURCES } from "./asset-compatibility.mjs";
import { getProviderCostCatalogueSummary, getProviderCostReadiness } from "./provider-cost-catalogue.mjs";
import { simulateConstantProductSwap, parseTokenUnits, formatTokenUnits, formatBasisPoints } from "./liquidity-simulator.mjs";
import { verifySolanaDevnetEndpoint } from "./solana-devnet-rpc.mjs";
import { createSolanaDevnetWalletClient } from "./solana-devnet-wallet.mjs";
import {
  createSolanaDevnetTransactionClient,
  prepareSolanaDevnetTokenCreation,
  executeSolanaDevnetTokenCreation,
  inspectSolanaDevnetSubmission,
  isDevnetIssuanceRecoveryAuthorized
} from "./solana-devnet-token-creation.mjs";

const form = document.querySelector("#token-config-form");
const fields = {
  name: document.querySelector("#token-name"),
  symbol: document.querySelector("#token-symbol"),
  decimals: document.querySelector("#token-decimals"),
  initialSupply: document.querySelector("#token-initial-supply"),
  mintAuthorityPolicy: document.querySelector("#mint-authority-policy"),
  freezeAuthority: document.querySelector("#freeze-authority"),
  metadataUri: document.querySelector("#token-metadata-uri")
};
const errorList = document.querySelector("#validation-errors");
const warningList = document.querySelector("#validation-warnings");
const planList = document.querySelector("#plan-steps");
const resultStatus = document.querySelector("#composer-status");
const rawSupply = document.querySelector("#raw-supply");
const composeButton = document.querySelector("#compose-button");
const nextButton = document.querySelector("#next-step-button");
const replayButton = document.querySelector("#replay-button");
const progress = document.querySelector("#composer-progress");
const progressLabel = document.querySelector("#composer-progress-label");
const liveRegion = document.querySelector("#composer-live");
const modeInputs = [...document.querySelectorAll('input[name="operating-mode"]')];
const declaredPriceToggle = document.querySelector("#declared-price-enabled");
const declaredPriceFields = document.querySelector("#declared-price-fields");
const declaredPriceInput = document.querySelector("#declared-price");
const declaredCurrency = document.querySelector("#declared-currency");
const declaredPriceExplanation = document.querySelector("#declared-price-explanation");
const featureInputs = [...document.querySelectorAll("[data-feature]")];
const logoFormatInput = document.querySelector("#logo-format");
const animationFormatInput = document.querySelector("#animation-format");
const logoFormatNote = document.querySelector("#logo-format-note");
const animationFormatNote = document.querySelector("#animation-format-note");
const assetCompatibilitySummary = document.querySelector("#asset-compatibility-summary");
const assetCompatibilityDetails = document.querySelector("#asset-compatibility-details");
const assetCompatibilityCaveat = document.querySelector("#asset-compatibility-caveat");
const quoteSummary = document.querySelector("#quote-summary");
const providerCostCatalogue = document.querySelector("#provider-cost-catalogue");
const simulateSwapButton = document.querySelector("#simulate-swap-button");
const liquiditySimulationResult = document.querySelector("#liquidity-simulation-result");
const saveButton = document.querySelector("#save-config-button");
const saveStatus = document.querySelector("#save-status");
const verifyDevnetButton = document.querySelector("#verify-devnet-button");
const devnetNetworkStatus = document.querySelector("#devnet-network-status");
const devnetPendingRecovery = document.querySelector("#devnet-pending-recovery");
const reconcileDevnetTransactionButton = document.querySelector("#reconcile-devnet-transaction");
const devnetRecoveryStatus = document.querySelector("#devnet-recovery-status");
const devnetRecoveryLinks = document.querySelector("#devnet-recovery-links");
const devnetWalletPanel = document.querySelector("#devnet-wallet-panel");
const devnetWalletList = document.querySelector("#devnet-wallet-list");
const devnetWalletConnected = document.querySelector("#devnet-wallet-connected");
const devnetWalletName = document.querySelector("#devnet-wallet-name");
const devnetWalletAddress = document.querySelector("#devnet-wallet-address");
const devnetWalletDisconnect = document.querySelector("#devnet-wallet-disconnect");
const devnetWalletStatus = document.querySelector("#devnet-wallet-status");
const devnetIssuancePanel = document.querySelector("#devnet-issuance-panel");
const enableDevnetSigningButton = document.querySelector("#enable-devnet-signing");
const devnetSigningStatus = document.querySelector("#devnet-signing-status");
const devnetTransactionControls = document.querySelector("#devnet-transaction-controls");
const prepareDevnetTokenButton = document.querySelector("#prepare-devnet-token");
const devnetTransactionReview = document.querySelector("#devnet-transaction-review");
const createDevnetTokenButton = document.querySelector("#create-devnet-token");
const devnetCreationStatus = document.querySelector("#devnet-creation-status");
const devnetIssuanceLinks = document.querySelector("#devnet-issuance-links");
const mintRevocationAcknowledgement = document.querySelector("#mint-revocation-acknowledgement");
const acknowledgeMintRevocation = document.querySelector("#acknowledge-mint-revocation");
const FEATURE_LABELS = Object.freeze({
  "logo-generation":"Custom token logo",
  "animation-generation":"Animated token identity",
  "permanent-publication":"Permanent metadata and artwork publication",
  "token-continuity":"Token Continuity managed service",
  "token-generation":"Token generation service",
  "network-gas":"Blockchain network fee",
  "shared-infrastructure":"Shared production infrastructure contribution",
  "external-registration":"External directory or registry submission",
  "liquidity-integration":"Liquidity or exchange integration"
});
const LOCAL_SAVE_KEY = "astrocrown.token-generator.configuration.v1";
const VERIFIED_PRICE_BOOK = Object.freeze({});

let currentPlan = null;
let activeStep = -1;
let playbackTimer = null;
let devnetCheckSequence = 0;
let devnetCheckInProgress = false;
let devnetIdentityVerified = false;
let devnetWalletClient = null;
let stopDevnetWalletSubscription = null;
let devnetWalletSequence = 0;
let devnetTransactionClient = null;
let stopDevnetTransactionSubscription = null;
let preparedDevnetCreation = null;
let devnetPreparationSequence = 0;
let devnetCreationInProgress = false;
let devnetSubmissionLocked = false;
let lastDevnetSignature = null;
let lastDevnetMintAddress = null;
let pendingDevnetIssuance = null;
let devnetRecoveryInProgress = false;

function currentMode() {
  return modeInputs.find((input) => input.checked)?.value ?? "mainnet";
}
function configFromForm() {
  const network = getNetworkId("solana", currentMode());
  return {
    name: fields.name.value,
    symbol: fields.symbol.value,
    decimals: Number(fields.decimals.value),
    initialSupply: fields.initialSupply.value,
    mintAuthorityPolicy: fields.mintAuthorityPolicy.value,
    freezeAuthority: fields.freezeAuthority.value,
    metadataUri: fields.metadataUri.value,
    network
  };
}
function selectedFeatures() {
  return Object.fromEntries(featureInputs.map((input) => [input.dataset.feature, !input.disabled && input.checked]));
}
function clearPlayback() {
  if (playbackTimer !== null) {
    window.clearInterval(playbackTimer);
    playbackTimer = null;
  }
  composeButton.textContent = "Play composition";
  composeButton.setAttribute("aria-pressed", "false");
}
function updateStatus(message, tone = "neutral") {
  resultStatus.textContent = message;
  resultStatus.dataset.tone = tone;
}
function setDevnetWalletStatus(message, tone = "neutral") {
  devnetWalletStatus.textContent = message;
  devnetWalletStatus.dataset.tone = tone;
}
function formatSolFromLamports(value) {
  const lamports = BigInt(value);
  const whole = lamports / 1_000_000_000n;
  const fraction = String(lamports % 1_000_000_000n).padStart(9, "0");
  return whole.toString() + "." + fraction + " SOL";
}
function shortenAddress(value) {
  return typeof value === "string" && value.length > 16
    ? value.slice(0, 8) + "…" + value.slice(-8)
    : value || "—";
}
function setDevnetSigningStatus(message, tone = "neutral") {
  devnetSigningStatus.textContent = message;
  devnetSigningStatus.dataset.tone = tone;
}
const PENDING_DEVNET_ISSUANCE_KEY = "astrocrown.token-studio.devnet-pending-issuance.v1";
function renderDevnetRecoveryLinks(record) {
  devnetRecoveryLinks.replaceChildren();
  if (!record) return;
  const entries = [
    ["Open transaction in Solana Explorer", "https://explorer.solana.com/tx/" + encodeURIComponent(record.signature) + "?cluster=devnet"],
    ["Open mint account in Solana Explorer", "https://explorer.solana.com/address/" + encodeURIComponent(record.mintAddress) + "?cluster=devnet"]
  ];
  for (const [label, href] of entries) {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label;
    devnetRecoveryLinks.append(link);
  }
}
function renderDevnetPendingRecovery() {
  devnetPendingRecovery.hidden = !devnetSubmissionLocked || currentMode() !== "devnet";
  reconcileDevnetTransactionButton.disabled = !devnetIdentityVerified || !pendingDevnetIssuance || devnetRecoveryInProgress;
  if (devnetSubmissionLocked) {
    renderDevnetRecoveryLinks(pendingDevnetIssuance);
  } else {
    devnetRecoveryLinks.replaceChildren();
  }
}
function savePendingDevnetIssuance(record) {
  pendingDevnetIssuance = record;
  devnetSubmissionLocked = true;
  lastDevnetSignature = record.signature;
  lastDevnetMintAddress = record.mintAddress;
  let persisted = false;
  try {
    localStorage.setItem(PENDING_DEVNET_ISSUANCE_KEY, JSON.stringify(record));
    persisted = localStorage.getItem(PENDING_DEVNET_ISSUANCE_KEY) === JSON.stringify(record);
    devnetRecoveryStatus.textContent = persisted
      ? "A signed transaction reference is saved in this browser. Reconcile its on-chain status before preparing another token."
      : "A signed transaction reference could not be verified in browser storage. Token Studio will not submit it.";
  } catch {
    devnetRecoveryStatus.textContent = "A signed transaction exists, but this browser could not persist the recovery reference. Token Studio will not submit it.";
  }
  devnetRecoveryStatus.dataset.tone = "warning";
  renderDevnetRecoveryLinks(record);
  renderDevnetPendingRecovery();
  return persisted;
}
function hasDevnetCrossTabLockSupport() {
  return Boolean(navigator.locks && typeof navigator.locks.request === "function");
}
async function withExclusiveDevnetIssuanceLock(task) {
  if (!hasDevnetCrossTabLockSupport()) {
    throw new Error("This browser does not support secure cross-tab transaction locking. Use an up-to-date browser with the Web Locks API before enabling token creation.");
  }
  return navigator.locks.request("astrocrown-token-studio-devnet-issuance", {
    mode: "exclusive",
    ifAvailable: true
  }, async (lock) => {
    if (!lock) {
      throw new Error("Another Token Studio tab is preparing or submitting a DevNet token. Close the other issuance flow or reconcile its pending transaction first.");
    }
    restorePendingDevnetIssuance();
    if (devnetSubmissionLocked || pendingDevnetIssuance) {
      throw new Error("A previous DevNet transaction is pending reconciliation. No second token will be created.");
    }
    return task();
  });
}
function ensureDevnetRecoveryStorageAvailable() {
  const probeKey = PENDING_DEVNET_ISSUANCE_KEY + ".probe";
  const probeValue = "token-studio-recovery-check";
  try {
    localStorage.setItem(probeKey, probeValue);
    const available = localStorage.getItem(probeKey) === probeValue;
    localStorage.removeItem(probeKey);
    if (!available) throw new Error("The browser could not read back the recovery test value.");
    return true;
  } catch {
    try { localStorage.removeItem(probeKey); } catch { /* storage may be unavailable */ }
    return false;
  }
}
function clearPendingDevnetIssuance() {
  pendingDevnetIssuance = null;
  devnetSubmissionLocked = false;
  lastDevnetSignature = null;
  lastDevnetMintAddress = null;
  try { localStorage.removeItem(PENDING_DEVNET_ISSUANCE_KEY); } catch { /* local storage may be unavailable */ }
  renderDevnetPendingRecovery();
}
function restorePendingDevnetIssuance() {
  let raw;
  try { raw = localStorage.getItem(PENDING_DEVNET_ISSUANCE_KEY); } catch {
    devnetSubmissionLocked = true;
    pendingDevnetIssuance = null;
    devnetRecoveryStatus.dataset.tone = "error";
    devnetRecoveryStatus.textContent = "This browser cannot read the DevNet recovery store. Token creation remains blocked until the previous transaction status can be safely checked.";
    renderDevnetPendingRecovery();
    return;
  }
  if (!raw) {
    if (!devnetCreationInProgress) {
      pendingDevnetIssuance = null;
      devnetSubmissionLocked = false;
      lastDevnetSignature = null;
      lastDevnetMintAddress = null;
      renderDevnetPendingRecovery();
    }
    return;
  }
  try {
    const record = JSON.parse(raw);
    if (!record || record.version !== 1 || record.network !== "solana-devnet"
      || typeof record.signature !== "string"
      || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(record.signature)
      || typeof record.mintAddress !== "string"
      || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(record.mintAddress)
      || typeof record.lastValidBlockHeight !== "string"
      || !/^\d{1,20}$/.test(record.lastValidBlockHeight)
      || typeof record.expected?.walletAddress !== "string"
      || !record.expected?.config) {
      throw new Error("Invalid pending transaction record.");
    }
    pendingDevnetIssuance = record;
    devnetSubmissionLocked = true;
    lastDevnetSignature = record.signature;
    lastDevnetMintAddress = record.mintAddress;
    devnetRecoveryStatus.dataset.tone = "warning";
    devnetRecoveryStatus.textContent = "A previous signed DevNet transaction was found in this browser. Verify it before creating another token.";
  } catch {
    devnetSubmissionLocked = true;
    pendingDevnetIssuance = null;
    devnetRecoveryStatus.dataset.tone = "error";
    devnetRecoveryStatus.textContent = "A pending transaction record exists but could not be validated. Token creation remains blocked; inspect the previous DevNet transaction manually before continuing.";
  }
  renderDevnetPendingRecovery();
}
async function reconcilePendingDevnetIssuance() {
  if (!devnetIdentityVerified || currentMode() !== "devnet" || !pendingDevnetIssuance || devnetRecoveryInProgress) return;
  devnetRecoveryInProgress = true;
  reconcileDevnetTransactionButton.disabled = true;
  devnetRecoveryStatus.dataset.tone = "neutral";
  devnetRecoveryStatus.textContent = "Rechecking official DevNet identity, transaction finality, and the mint account. This is read-only; no wallet prompt or transaction will be sent.";
  try {
    const result = await inspectSolanaDevnetSubmission(pendingDevnetIssuance);
    if (result.status === "signed-not-submitted") {
      devnetSubmissionLocked = true;
      devnetCreationStatus.dataset.tone = "warning";
      devnetCreationStatus.textContent = "The wallet signed the transaction, but the DevNet mode or wallet session changed before Token Studio could submit it. The transaction was deliberately not broadcast. Keep creation blocked and use read-only reconciliation after the blockhash expires. Signature: " + result.signature;
      renderDevnetPendingRecovery();
    } else if (result.status === "verified") {
      clearPendingDevnetIssuance();
      devnetRecoveryStatus.dataset.tone = "success";
      devnetRecoveryStatus.textContent = "The previous DevNet transaction is finalized and the mint, metadata, supply and recipient account match the saved intended configuration. No retry is needed. Mint: " + result.mintAddress;
    } else if (result.status === "failed") {
      clearPendingDevnetIssuance();
      devnetRecoveryStatus.dataset.tone = "error";
      devnetRecoveryStatus.textContent = "The previous transaction was recorded with an on-chain error. No token was created by that transaction. Review the fee charged, then prepare a fresh transaction only when ready.";
    } else if (result.status === "expired-unlanded") {
      clearPendingDevnetIssuance();
      devnetRecoveryStatus.dataset.tone = "success";
      devnetRecoveryStatus.textContent = "The signed transaction passed its blockhash expiry and its mint account does not exist. It can no longer land; a fresh transaction may now be prepared.";
    } else if (result.status === "pending") {
      devnetRecoveryStatus.dataset.tone = "warning";
      devnetRecoveryStatus.textContent = "The transaction is known to the network but is not finalized yet. Do not submit another token. Check again after confirmation progresses.";
    } else if (result.status === "verification-failed") {
      devnetRecoveryStatus.dataset.tone = "error";
      devnetRecoveryStatus.textContent = "The transaction is finalized, but its on-chain accounts do not all match the saved configuration. Creation remains blocked. Inspect the mint and metadata before taking another action.";
    } else {
      devnetRecoveryStatus.dataset.tone = "warning";
      devnetRecoveryStatus.textContent = "The network cannot yet prove whether this transaction landed. Creation remains blocked; check again later or inspect the saved signature and mint links.";
    }
  } catch (error) {
    devnetRecoveryStatus.dataset.tone = "error";
    devnetRecoveryStatus.textContent = "Could not reconcile the previous transaction: " + (error instanceof Error ? error.message : "The read-only status check failed.") + " Creation remains blocked.";
  } finally {
    devnetRecoveryInProgress = false;
    renderDevnetPendingRecovery();
  }
}
function invalidatePreparedDevnetCreation(message = "Configuration changed. Prepare and review a new transaction before signing.") {
  devnetPreparationSequence += 1;
  preparedDevnetCreation = null;
  devnetTransactionReview.hidden = true;
  createDevnetTokenButton.disabled = true;
  acknowledgeMintRevocation.checked = false;
  if (devnetSubmissionLocked) {
    prepareDevnetTokenButton.disabled = true;
    devnetCreationStatus.dataset.tone = "warning";
    devnetCreationStatus.textContent = "A previous DevNet transaction still needs verification. Do not create another token. " + message;
    renderDevnetExplorerLinks(lastDevnetSignature, lastDevnetMintAddress);
    return;
  }
  devnetIssuanceLinks.replaceChildren();
  prepareDevnetTokenButton.disabled = !devnetTransactionClient || currentMode() !== "devnet";
  devnetCreationStatus.dataset.tone = "neutral";
  devnetCreationStatus.textContent = message;
}
function disposeDevnetTransactionClient() {
  const client = devnetTransactionClient;
  devnetTransactionClient = null;
  stopDevnetTransactionSubscription?.();
  stopDevnetTransactionSubscription = null;
  invalidatePreparedDevnetCreation("Transaction-signing session closed. Connect again to prepare another DevNet token.");
  devnetTransactionControls.hidden = true;
  enableDevnetSigningButton.disabled = true;
  enableDevnetSigningButton.textContent = "Enable DevNet transaction signing";
  setDevnetSigningStatus("Transaction signing is not enabled.");
  if (client) {
    try {
      const result = client.wallet.disconnect();
      Promise.resolve(result).catch(() => {}).finally(() => client[Symbol.dispose]?.());
    } catch {
      client[Symbol.dispose]?.();
    }
  }
}
function renderDevnetIssuanceGate() {
  const connected = devnetWalletClient?.wallet.getState().connected;
  devnetIssuancePanel.hidden = !connected || !devnetIdentityVerified || currentMode() !== "devnet";
  if (!connected || !devnetIdentityVerified || currentMode() !== "devnet") {
    devnetTransactionControls.hidden = true;
    enableDevnetSigningButton.disabled = true;
    prepareDevnetTokenButton.disabled = true;
    return;
  }
  const transactionConnected = devnetTransactionClient?.wallet.getState().connected;
  const signerMatches = transactionConnected?.account.address === connected.account.address;
  if (devnetTransactionClient && !signerMatches) disposeDevnetTransactionClient();
  const activeSigner = Boolean(devnetTransactionClient?.wallet.getState().connected?.account.address === connected.account.address);
  devnetTransactionControls.hidden = !activeSigner;
  enableDevnetSigningButton.disabled = activeSigner || devnetCreationInProgress;
  enableDevnetSigningButton.textContent = activeSigner ? "DevNet transaction signing enabled" : "Enable DevNet transaction signing";
  prepareDevnetTokenButton.disabled = !activeSigner || devnetCreationInProgress || devnetSubmissionLocked;
  if (!activeSigner && !devnetCreationInProgress) {
    setDevnetSigningStatus("Public address connected. Enable transaction signing separately; no transaction will be signed by that action.", "neutral");
  }
}
function updateDevnetCreationButton() {
  const requiresRevocationAck = preparedDevnetCreation?.config.mintAuthorityPolicy === "revoke-after-initial-mint";
  const acknowledged = !requiresRevocationAck || acknowledgeMintRevocation.checked;
  createDevnetTokenButton.disabled = !preparedDevnetCreation
    || preparedDevnetCreation.status !== "prepared"
    || preparedDevnetCreation.quote.sufficientFunds !== true
    || !acknowledged
    || devnetCreationInProgress
    || devnetSubmissionLocked
    || pendingDevnetIssuance;
}
function renderDevnetExplorerLinks(signature, mintAddress) {
  devnetIssuanceLinks.replaceChildren();
  const addLink = (label, href) => {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label;
    devnetIssuanceLinks.append(link);
  };
  if (signature) addLink("Open transaction in Solana Explorer", "https://explorer.solana.com/tx/" + encodeURIComponent(signature) + "?cluster=devnet");
  if (mintAddress) addLink("Open mint account in Solana Explorer", "https://explorer.solana.com/address/" + encodeURIComponent(mintAddress) + "?cluster=devnet");
}
function renderDevnetCreationReview(prepared) {
  const { config, walletAddress, supply, quote } = prepared;
  const text = (id, value) => { document.querySelector("#" + id).textContent = String(value); };
  text("review-network", "Solana DevNet · official genesis hash verified");
  text("review-identity", config.name + " (" + config.symbol + ")");
  text("review-decimals", config.decimals);
  text("review-supply", config.initialSupply + " " + config.symbol + " · " + supply.toString() + " base units");
  text("review-wallet", walletAddress);
  text("review-metadata-uri", config.metadataUri || "None · on-chain name and symbol only");
  text("review-mint-authority", config.mintAuthorityPolicy === "revoke-after-initial-mint" ? "None · revoked in this transaction" : "Creator wallet · retained");
  text("review-freeze-authority", config.freezeAuthority === "creator" ? "Creator wallet · retained" : "None");
  text("review-mint-rent", formatSolFromLamports(quote.mintAccountRent));
  text("review-metadata-rent", formatSolFromLamports(quote.metadataAccountRent));
  text("review-ata-rent", quote.associatedTokenAccountRent > 0n ? formatSolFromLamports(quote.associatedTokenAccountRent) : "0 SOL · no recipient token account created");
  text("review-network-fee", formatSolFromLamports(quote.networkFee));
  text("review-wallet-balance", formatSolFromLamports(quote.walletBalance));
  text("review-balance-status", quote.sufficientFunds
    ? "Sufficient for the quoted rent and fee"
    : "Insufficient · short by " + formatSolFromLamports(quote.totalRequired - quote.walletBalance));
  text("review-total", formatSolFromLamports(quote.totalRequired));
  text("review-expiry", "Exact fee is for this prepared legacy transaction. Quote valid through DevNet block " + prepared.lastValidBlockHeight + ". If it expires, prepare a new quote; no stale transaction will be signed.");
  mintRevocationAcknowledgement.hidden = config.mintAuthorityPolicy !== "revoke-after-initial-mint";
  acknowledgeMintRevocation.checked = false;
  devnetTransactionReview.hidden = false;
  updateDevnetCreationButton();
}
async function enableDevnetTransactionSigning() {
  if (currentMode() !== "devnet" || !devnetIdentityVerified || !devnetWalletClient || devnetCreationInProgress) return;
  if (!hasDevnetCrossTabLockSupport()) {
    setDevnetSigningStatus("This browser does not support secure cross-tab transaction locking. Use an up-to-date browser with the Web Locks API before enabling token creation.", "error");
    return;
  }
  restorePendingDevnetIssuance();
  if (devnetSubmissionLocked || pendingDevnetIssuance) {
    setDevnetSigningStatus("A previous DevNet transaction is still awaiting reconciliation. Check it before enabling transaction signing.", "warning");
    return;
  }
  if (!ensureDevnetRecoveryStorageAvailable()) {
    setDevnetSigningStatus("This browser cannot safely store the public transaction recovery reference. Enable browser local storage before authorizing transaction signing.", "error");
    return;
  }
  const publicConnection = devnetWalletClient.wallet.getState().connected;
  if (!publicConnection) {
    setDevnetSigningStatus("Connect a public DevNet wallet before enabling transaction signing.", "error");
    return;
  }
  if (devnetTransactionClient?.wallet.getState().connected?.account.address === publicConnection.account.address) {
    renderDevnetIssuanceGate();
    return;
  }
  disposeDevnetTransactionClient();
  enableDevnetSigningButton.disabled = true;
  enableDevnetSigningButton.textContent = "Requesting transaction-signing connection…";
  setDevnetSigningStatus("Rechecking the DevNet genesis identity, then asking the selected wallet to expose its explicit transaction-signing capability. No transaction is being signed or sent.");
  try {
    const client = await createSolanaDevnetTransactionClient(publicConnection.wallet, publicConnection.account.address);
    if (currentMode() !== "devnet" || !devnetIdentityVerified
      || devnetWalletClient?.wallet.getState().connected?.account.address !== publicConnection.account.address) {
      try { await client.wallet.disconnect(); } catch { /* stale connection is discarded */ }
      client[Symbol.dispose]?.();
      throw new Error("The selected network or wallet changed while the transaction-signing connection was being approved.");
    }
    devnetTransactionClient = client;
    stopDevnetTransactionSubscription = client.wallet.subscribe(() => {
      const currentAddress = devnetWalletClient?.wallet.getState().connected?.account.address;
      const signerAddress = client.wallet.getState().connected?.account.address;
      if (!signerAddress || signerAddress !== currentAddress || currentMode() !== "devnet") {
        disposeDevnetTransactionClient();
        setDevnetSigningStatus("The wallet account changed or disconnected. No pending transaction was sent; reconnect and prepare a new quote.", "warning");
      } else {
        renderDevnetIssuanceGate();
      }
    });
    setDevnetSigningStatus("Transaction signing is enabled for this DevNet session only. No message or transaction has been signed; prepare and review a quote next.", "success");
    renderDevnetIssuanceGate();
  } catch (error) {
    enableDevnetSigningButton.disabled = false;
    setDevnetSigningStatus("Transaction-signing connection was not enabled: " + (error instanceof Error ? error.message : "Transaction-signing connection was not completed."), "error");
  } finally {
    if (!devnetTransactionClient) {
      enableDevnetSigningButton.textContent = "Enable DevNet transaction signing";
      enableDevnetSigningButton.disabled = !devnetWalletClient?.wallet.getState().connected || currentMode() !== "devnet";
    }
  }
}
async function prepareDevnetToken() {
  if (!devnetTransactionClient || currentMode() !== "devnet" || !devnetIdentityVerified) return;
  restorePendingDevnetIssuance();
  if (devnetSubmissionLocked || pendingDevnetIssuance) {
    devnetCreationStatus.dataset.tone = "warning";
    devnetCreationStatus.textContent = "A token creation transaction has already been submitted in this page session. Do not create another token until the existing signature and mint result have been verified.";
    return;
  }
  const validation = validateTokenConfiguration(configFromForm());
  if (!validation.ok) {
    devnetCreationStatus.dataset.tone = "error";
    devnetCreationStatus.textContent = "Correct the token configuration errors before preparing a transaction: " + validation.errors.join(" ");
    return;
  }
  const sequence = ++devnetPreparationSequence;
  const inputSnapshot = JSON.stringify(validation.config);
  prepareDevnetTokenButton.disabled = true;
  devnetTransactionReview.hidden = true;
  devnetIssuanceLinks.replaceChildren();
  devnetCreationStatus.dataset.tone = "neutral";
  devnetCreationStatus.textContent = "Building the exact DevNet mint, metadata, recipient-account and authority instructions. Fetching account rent and the network fee. No wallet signature or transaction submission occurs during preparation.";
  try {
    const prepared = await prepareSolanaDevnetTokenCreation(devnetTransactionClient, configFromForm(), devnetWalletClient.wallet.getState().connected?.account.address);
    const latestConfig = validateTokenConfiguration(configFromForm());
    if (sequence !== devnetPreparationSequence || currentMode() !== "devnet"
      || !devnetIdentityVerified || !latestConfig.ok
      || JSON.stringify(latestConfig.config) !== inputSnapshot
      || devnetWalletClient?.wallet.getState().connected?.account.address !== prepared.walletAddress) {
      prepared.status = "invalidated";
      devnetCreationStatus.dataset.tone = "warning";
      devnetCreationStatus.textContent = "The selected network, wallet or token settings changed during preparation. The quote was discarded; prepare again.";
      return;
    }
    preparedDevnetCreation = prepared;
    renderDevnetCreationReview(prepared);
    devnetCreationStatus.dataset.tone = prepared.quote.sufficientFunds ? "success" : "warning";
    devnetCreationStatus.textContent = prepared.quote.sufficientFunds
      ? "Transaction prepared. Review every token setting, your available DevNet SOL balance and the live fee/rent breakdown. No wallet signature has been requested and nothing has been sent."
      : "The transaction is prepared, but the connected wallet does not have enough DevNet SOL to cover the quoted rent and network fee. Create token remains disabled. Add test SOL and prepare a fresh quote.";
  } catch (error) {
    devnetCreationStatus.dataset.tone = "error";
    devnetCreationStatus.textContent = "Could not prepare the DevNet transaction: " + (error instanceof Error ? error.message : "The transaction quote failed.") + " No transaction was signed or sent.";
  } finally {
    if (sequence === devnetPreparationSequence) {
      prepareDevnetTokenButton.disabled = !devnetTransactionClient || devnetSubmissionLocked || currentMode() !== "devnet";
    }
  }
}
async function createDevnetToken() {
  restorePendingDevnetIssuance();
  const prepared = preparedDevnetCreation;
  if (!prepared || prepared.status !== "prepared" || currentMode() !== "devnet"
    || !devnetIdentityVerified || devnetCreationInProgress || devnetSubmissionLocked || pendingDevnetIssuance) return;
  const latest = validateTokenConfiguration(configFromForm());
  if (!latest.ok || JSON.stringify(latest.config) !== JSON.stringify(prepared.config)) {
    invalidatePreparedDevnetCreation("The configuration no longer matches the quoted transaction. Prepare and review a new transaction.");
    return;
  }
  if (prepared.config.mintAuthorityPolicy === "revoke-after-initial-mint" && !acknowledgeMintRevocation.checked) {
    devnetCreationStatus.dataset.tone = "warning";
    devnetCreationStatus.textContent = "Acknowledge the irreversible mint-authority revocation before creating this token.";
    updateDevnetCreationButton();
    return;
  }
  devnetCreationInProgress = true;
  createDevnetTokenButton.disabled = true;
  prepareDevnetTokenButton.disabled = true;
  enableDevnetSigningButton.disabled = true;
  devnetCreationStatus.dataset.tone = "warning";
  devnetCreationStatus.textContent = "The wallet will now be asked to sign the reviewed transaction. A public signature reference will be saved before RPC submission. Do not repeat the action while confirmation is in progress.";
  try {
    const result = await withExclusiveDevnetIssuanceLock(() => executeSolanaDevnetTokenCreation(prepared, {
      onSigned: (record) => {
        const persisted = savePendingDevnetIssuance({
          version: 1,
          ...record
        });
        if (persisted) renderDevnetExplorerLinks(record.signature, record.mintAddress);
        return persisted;
      },
      isAuthorized: ({ requireRecoveryRecord = false } = {}) => {
        const sessionAuthorized = currentMode() === "devnet"
          && devnetIdentityVerified
          && devnetTransactionClient === prepared.client
          && preparedDevnetCreation === prepared
          && JSON.stringify(validateTokenConfiguration(configFromForm()).config) === JSON.stringify(prepared.config)
          && (prepared.config.mintAuthorityPolicy !== "revoke-after-initial-mint" || acknowledgeMintRevocation.checked)
          && devnetWalletClient?.wallet.getState().connected?.account.address === prepared.walletAddress
          && prepared.client.wallet.getState().connected?.account.address === prepared.walletAddress;
        if (!sessionAuthorized) return false;
        let storageValue;
        try {
          storageValue = localStorage.getItem(PENDING_DEVNET_ISSUANCE_KEY);
        } catch {
          return false;
        }
        return isDevnetIssuanceRecoveryAuthorized({
          requireRecoveryRecord,
          storageValue,
          pendingRecord: pendingDevnetIssuance,
          signature: prepared.signature,
          mintAddress: prepared.mintAddress
        });
      }
    }));
    if (result.signature) {
      lastDevnetSignature = result.signature;
      lastDevnetMintAddress = result.mintAddress;
      renderDevnetExplorerLinks(result.signature, result.mintAddress);
    }
    if (result.status === "signed-not-submitted") {
      if (result.reason === "recovery-record-not-saved") {
        clearPendingDevnetIssuance();
        devnetCreationStatus.dataset.tone = "error";
        devnetCreationStatus.textContent = "The wallet signed the transaction, but Token Studio did not broadcast it because the recovery reference could not be safely saved. No network transaction was submitted and no network fee was incurred. Enable browser local storage, prepare a fresh quote and review it again.";
      } else {
        devnetSubmissionLocked = true;
        devnetCreationStatus.dataset.tone = "warning";
        devnetCreationStatus.textContent = "The wallet signed the reviewed transaction, but the selected mode, form or wallet session changed before submission. Token Studio did not broadcast it. Its public signature is saved; keep creation blocked and reconcile after the blockhash expiry.";
        renderDevnetPendingRecovery();
      }
    } else if (result.status === "verified") {
      clearPendingDevnetIssuance();
      devnetCreationStatus.dataset.tone = "success";
      devnetCreationStatus.textContent = "Success: the Solana DevNet transaction is finalized and the mint, metadata, configured authorities, supply and recipient token account were read back and verified. Mint: " + result.mintAddress;
    } else if (result.status === "pending") {
      devnetSubmissionLocked = true;
      devnetCreationStatus.dataset.tone = "warning";
      devnetCreationStatus.textContent = "The transaction signature is known, but finality has not yet been confirmed. Do not submit again. Use Check previous transaction when ready. Signature: " + result.signature;
      renderDevnetPendingRecovery();
    } else if (result.status === "failed") {
      clearPendingDevnetIssuance();
      devnetCreationStatus.dataset.tone = "error";
      devnetCreationStatus.textContent = "The DevNet network reports an on-chain transaction error. No token should be treated as created. The network fee may still have been charged. Review the explorer result before preparing another attempt. Signature: " + result.signature;
    } else {
      devnetSubmissionLocked = true;
      devnetCreationStatus.dataset.tone = "warning";
      devnetCreationStatus.textContent = "The transaction is finalized, but the expected on-chain mint/metadata/supply readback could not be fully verified. Do not create another token. Use Check previous transaction to reconcile the existing mint. " + (result.verificationError ? result.verificationError : JSON.stringify(result.verification?.checks ?? {}));
      renderDevnetPendingRecovery();
    }
  } catch (error) {
    if (prepared.signature) {
      devnetSubmissionLocked = true;
      lastDevnetSignature = prepared.signature;
      lastDevnetMintAddress = prepared.mintAddress;
      devnetCreationStatus.dataset.tone = "warning";
      devnetCreationStatus.textContent = "A signature was produced. The submission/confirmation outcome needs read-only reconciliation before any retry. Do not create another token. " + (error instanceof Error ? error.message : "Status is uncertain.") + " Signature: " + prepared.signature;
      renderDevnetExplorerLinks(prepared.signature, prepared.mintAddress);
      renderDevnetPendingRecovery();
    } else {
      if (error?.code === "INSUFFICIENT_DEVNET_BALANCE") {
        devnetCreationStatus.dataset.tone = "warning";
        devnetCreationStatus.textContent = "The wallet balance changed after the quote and is now insufficient. No wallet signature or transaction submission occurred. Prepare a fresh quote after adding DevNet SOL.";
        renderDevnetCreationReview(prepared);
      } else {
        devnetCreationStatus.dataset.tone = "error";
        devnetCreationStatus.textContent = "The transaction was not signed or submitted. " + (error instanceof Error ? error.message : "The wallet declined or could not sign.");
      }
      if (prepared.status === "prepared") updateDevnetCreationButton();
    }
  } finally {
    devnetCreationInProgress = false;
    if (devnetSubmissionLocked) {
      prepareDevnetTokenButton.disabled = true;
      createDevnetTokenButton.disabled = true;
    } else {
      prepareDevnetTokenButton.disabled = !devnetTransactionClient || currentMode() !== "devnet";
      updateDevnetCreationButton();
    }
    renderDevnetIssuanceGate();
    renderDevnetPendingRecovery();
  }
}
function renderDevnetWalletState() {
  if (!devnetWalletClient || !devnetIdentityVerified || currentMode() !== "devnet") return;
  const state = devnetWalletClient.wallet.getState();
  const connected = state.connected;
  renderDevnetIssuanceGate();
  devnetWalletList.replaceChildren();
  devnetWalletConnected.hidden = !connected;
  if (connected) {
    devnetWalletName.textContent = connected.wallet.name;
    devnetWalletAddress.textContent = connected.account.address;
    devnetWalletList.hidden = true;
    devnetWalletDisconnect.disabled = state.status === "disconnecting";
    setDevnetWalletStatus("Wallet connected for Solana DevNet. Only the public address is available; no message or transaction has been signed.", "success");
    return;
  }
  devnetWalletList.hidden = false;
  devnetWalletDisconnect.disabled = true;
  if (state.wallets.length === 0) {
    setDevnetWalletStatus("No compatible Solana DevNet Wallet Standard provider is currently detected. Install or open a supported wallet, then reload Token Studio. No connection prompt was opened.");
    return;
  }
  if (state.status === "connecting") {
    setDevnetWalletStatus("Waiting for the selected wallet to approve or reject the connection.");
  } else {
    setDevnetWalletStatus("Choose a wallet explicitly. Token Studio will request a public-address connection only.");
  }
  for (const wallet of state.wallets) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button secondary";
    button.textContent = "Connect " + wallet.name;
    button.addEventListener("click", () => connectDevnetWallet(wallet));
    devnetWalletList.append(button);
  }
}
function disposeDevnetWalletClient() {
  disposeDevnetTransactionClient();
  const client = devnetWalletClient;
  devnetWalletClient = null;
  stopDevnetWalletSubscription?.();
  stopDevnetWalletSubscription = null;
  devnetIdentityVerified = false;
  devnetWalletSequence += 1;
  devnetWalletPanel.hidden = true;
  devnetWalletList.replaceChildren();
  devnetWalletList.hidden = false;
  devnetWalletConnected.hidden = true;
  devnetWalletDisconnect.disabled = true;
  devnetWalletName.textContent = "—";
  devnetWalletAddress.textContent = "";
  setDevnetWalletStatus("Wallet connection is not active.");
  if (client) {
    try {
      const result = client.wallet.disconnect();
      Promise.resolve(result).catch(() => {}).finally(() => client[Symbol.dispose]?.());
    } catch {
      client[Symbol.dispose]?.();
    }
  }
}
async function connectDevnetWallet(wallet) {
  const client = devnetWalletClient;
  if (!client || !devnetIdentityVerified || currentMode() !== "devnet") return;
  const sequence = ++devnetWalletSequence;
  for (const button of devnetWalletList.querySelectorAll("button")) button.disabled = true;
  setDevnetWalletStatus("Waiting for " + wallet.name + " to approve the public-address connection.");
  try {
    await client.wallet.connect(wallet);
    if (sequence !== devnetWalletSequence || !devnetIdentityVerified || currentMode() !== "devnet") {
      await client.wallet.disconnect();
      return;
    }
    renderDevnetWalletState();
  } catch (error) {
    if (sequence !== devnetWalletSequence || !devnetIdentityVerified || currentMode() !== "devnet") return;
    renderDevnetWalletState();
    const message = error instanceof Error ? error.message : "The wallet connection was not approved.";
    setDevnetWalletStatus("Wallet connection was not completed: " + message, "error");
  }
}
function initializeDevnetWalletClient() {
  if (!devnetIdentityVerified || currentMode() !== "devnet") return;
  try {
    devnetWalletClient = createSolanaDevnetWalletClient();
    devnetWalletPanel.hidden = false;
    stopDevnetWalletSubscription = devnetWalletClient.wallet.subscribe(renderDevnetWalletState);
    renderDevnetWalletState();
  } catch {
    devnetWalletPanel.hidden = false;
    setDevnetWalletStatus("The Solana DevNet wallet layer could not be initialized. No wallet was connected.", "error");
  }
}
function resetDevnetIdentityCheck() {
  devnetCheckSequence += 1;
  devnetCheckInProgress = false;
  disposeDevnetWalletClient();
  verifyDevnetButton.disabled = currentMode() !== "devnet";
  devnetNetworkStatus.dataset.tone = "neutral";
  devnetNetworkStatus.textContent = currentMode() === "devnet"
    ? "No identity check has been run. Choose Verify DevNet network identity to perform one read-only request."
    : "Select DevNet to enable the identity check. No network request runs automatically.";
}
async function verifySelectedDevnet() {
  if (currentMode() !== "devnet" || devnetCheckInProgress) return;
  disposeDevnetWalletClient();
  const sequence = ++devnetCheckSequence;
  devnetCheckInProgress = true;
  verifyDevnetButton.disabled = true;
  verifyDevnetButton.textContent = "Checking DevNet identity…";
  devnetNetworkStatus.dataset.tone = "neutral";
  devnetNetworkStatus.textContent = "Checking the fixed Solana DevNet RPC endpoint using getGenesisHash. No transaction will be created or sent.";
  try {
    const result = await verifySolanaDevnetEndpoint();
    if (sequence !== devnetCheckSequence || currentMode() !== "devnet") return;
    devnetNetworkStatus.dataset.tone = "success";
    devnetNetworkStatus.textContent = "Verified: the endpoint identifies as Solana DevNet. Read-only check completed at "
      + new Date(result.checkedAt).toLocaleString() + ". You may now choose a wallet for a public-address-only connection.";
    devnetIdentityVerified = true;
    renderDevnetPendingRecovery();
    initializeDevnetWalletClient();
  } catch (error) {
    if (sequence !== devnetCheckSequence || currentMode() !== "devnet") return;
    devnetNetworkStatus.dataset.tone = "error";
    devnetNetworkStatus.textContent = "DevNet identity check failed: "
      + (error instanceof Error ? error.message : "The endpoint could not be verified.")
      + " No transaction was created or sent.";
  } finally {
    if (sequence === devnetCheckSequence) {
      devnetCheckInProgress = false;
      verifyDevnetButton.disabled = currentMode() !== "devnet";
      verifyDevnetButton.textContent = "Verify DevNet network identity";
    }
  }
}
function renderMessages(target, messages, kind) {
  target.replaceChildren();
  if (!messages.length) {
    const item = document.createElement("li");
    item.textContent = kind === "error" ? "No validation errors." : "No additional authority warnings.";
    target.append(item);
    return;
  }
  for (const message of messages) {
    const item = document.createElement("li");
    item.textContent = message;
    target.append(item);
  }
}
function renderPlan(plan) {
  planList.replaceChildren();
  if (!plan.ok) {
    const item = document.createElement("li");
    item.className = "plan-empty";
    item.textContent = "A valid configuration is required before NOVA can compose the instruction plan.";
    planList.append(item);
    return;
  }
  for (const [index, step] of plan.steps.entries()) {
    const item = document.createElement("li");
    item.className = "plan-step";
    item.dataset.stepId = step.id;
    item.setAttribute("aria-current", "false");
    const number = document.createElement("span");
    number.className = "step-number";
    number.textContent = String(index + 1).padStart(2, "0");
    const body = document.createElement("span");
    body.className = "step-copy";
    const title = document.createElement("strong");
    title.textContent = step.title;
    const detail = document.createElement("small");
    detail.textContent = step.detail;
    body.append(title, detail);
    item.append(number, body);
    planList.append(item);
  }
  rawSupply.textContent = plan.rawSupply;
}
function highlightStep(index) {
  const items = [...planList.querySelectorAll(".plan-step")];
  items.forEach((item, itemIndex) => {
    const current = itemIndex === index;
    item.classList.toggle("is-active", current);
    item.classList.toggle("is-complete", index >= 0 && itemIndex < index);
    item.setAttribute("aria-current", current ? "step" : "false");
  });
  activeStep = index;
  const total = items.length;
  const completed = index < 0 ? 0 : Math.min(index + 1, total);
  progress.value = total ? completed / total : 0;
  progressLabel.textContent = total ? completed + " / " + total + " local composition steps" : "No composition steps";
  if (index >= 0 && items[index]) liveRegion.textContent = "NOVA step " + (index + 1) + " of " + total + ": " + items[index].querySelector("strong").textContent;
}
function selectedModeNetworkLabel(mode) {
  return mode === "mainnet" ? "Solana Mainnet Beta" : mode === "testnet" ? "Solana Testnet" : "Solana DevNet";
}
function renderChainOptions() {
  const container = document.querySelector("#chain-list");
  container.replaceChildren();
  const addChain = (chain, selectable) => {
    const item = document.createElement("div");
    item.className = "chain-item" + (selectable ? " selected" : "");
    item.setAttribute("role", "listitem");
    item.setAttribute("aria-label", chain.label + ": " + (selectable ? "configuration preview" : "not qualified"));
    const name = document.createElement("strong");
    name.textContent = chain.label;
    const status = document.createElement("span");
    status.className = "chain-status";
    status.textContent = selectable ? "CONFIGURATION PREVIEW" : chain.status === "research-required" ? "RESEARCH REQUIRED" : "CANDIDATE · NOT QUALIFIED";
    item.append(name, status);
    container.append(item);
  };
  getSelectableChains().forEach((chain) => addChain(chain, true));
  getCandidateChains().forEach((chain) => addChain(chain, false));
}
function renderModeAndChain() {
  const mode = currentMode();
  const networkLabel = selectedModeNetworkLabel(mode);
  document.querySelector("#header-mode").textContent = mode === "devnet"
    ? "DEVNET MODE · GATED TOKEN ISSUANCE"
    : mode.toUpperCase() + " MODE · CONFIGURATION ONLY";
  document.querySelector("#selected-network-label").textContent = networkLabel;
  document.querySelector("#viewer-network-label").textContent = networkLabel + " · instruction plan";
  document.querySelector("#mode-explanation").textContent = mode === "mainnet"
    ? "Mainnet is the default configuration target only. Token Studio does not authorize or perform Mainnet transactions."
    : mode === "testnet"
      ? "Testnet is a separate configuration target. Token issuance remains unavailable until its own identity, wallet, fee, transaction and recovery path is qualified."
      : "DevNet is the only live issuance environment currently enabled. Verify the official cluster, connect a wallet, separately enable transaction signing, review the quote and explicitly confirm token creation.";
  document.querySelector("#deployment-mode-title").textContent = mode === "devnet"
    ? "DevNet token creation"
    : mode[0].toUpperCase() + mode.slice(1) + " deployment";
  document.querySelector("#deployment-mode-copy").textContent = mode === "mainnet"
    ? "Mainnet remains configuration-only. No wallet transaction signing, network fee quote, token creation or deployment is enabled."
    : mode === "testnet"
      ? "Testnet remains configuration-only. It does not create or convert a Mainnet token; a dedicated Testnet adapter and independent qualification are still required."
      : "Solana DevNet supports gated Classic SPL fungible-token creation with Metaplex metadata. It requires explicit cluster verification, public-wallet connection, a separate transaction-signing setup step, an exact live fee/rent/balance review and a final Create token confirmation. The wallet's actual transaction-signature prompt appears only after that final confirmation. DevNet assets have no real-world value.";
  document.querySelector("#selected-chain-label").textContent = getSelectableChains().map((item) => item.label).join(", ") + " · Solana DevNet issuance only";
}
function renderDeclaredPrice() {
  const enabled = declaredPriceToggle.checked;
  declaredPriceFields.hidden = !enabled;
  declaredPriceInput.disabled = !enabled;
  declaredCurrency.disabled = !enabled;
  if (!enabled) {
    declaredPriceExplanation.textContent = "No reference price has been declared. You can create a token without setting one.";
    return;
  }
  try {
    const decimals = declaredCurrency.value === "SOL" ? 9 : 6;
    const baseUnits = parseAssetAmount(declaredPriceInput.value, decimals);
    declaredPriceExplanation.textContent = "Creator-declared reference: " + declaredPriceInput.value + " " + declaredCurrency.value + " per token (" + baseUnits + " base units at " + decimals + " decimals). This is not a market quote, redemption promise or executable trading price.";
  } catch (error) {
    declaredPriceExplanation.textContent = "Reference price needs attention: " + error.message;
  }
}
function replaceFormatOptions(select, formats) {
  const current = select.value;
  select.replaceChildren();
  if (!formats.length) {
    const unavailable = document.createElement("option");
    unavailable.value = "";
    unavailable.textContent = "Not supported by this profile";
    select.append(unavailable);
    select.disabled = true;
    return;
  }
  for (const format of formats) {
    const option = document.createElement("option");
    option.value = format;
    option.textContent = format;
    select.append(option);
  }
  select.disabled = false;
  select.value = formats.includes(current) ? current : formats[0];
}

function renderAssetCompatibility() {
  const compatibility = getAssetFormatCompatibility({
    chainId: "solana",
    tokenProgram: "classic-spl",
    metadataProgram: "metaplex-token-metadata",
    decimals: Number(fields.decimals.value)
  });
  const logoFeature = featureInputs.find((input) => input.dataset.feature === "logo-generation");
  const animationFeature = featureInputs.find((input) => input.dataset.feature === "animation-generation");

  logoFeature.disabled = !compatibility.logo.available;
  if (logoFeature.disabled) logoFeature.checked = false;
  animationFeature.disabled = !compatibility.animation.available;
  if (animationFeature.disabled) animationFeature.checked = false;

  replaceFormatOptions(logoFormatInput, compatibility.logo.formats);
  // The current priced animation provider candidate produces MP4. MOV conversion
  // is a separate, unqualified provider operation and is not offered yet.
  replaceFormatOptions(animationFormatInput, compatibility.animation.formats.filter((format) => format === "MP4"));

  assetCompatibilityDetails.replaceChildren();
  if (!compatibility.standard) {
    assetCompatibilitySummary.textContent = "Media options are unavailable until a qualified chain, token program, metadata program and valid decimals profile are selected.";
    assetCompatibilityCaveat.textContent = compatibility.reason + " No format is enabled by assumption.";
    logoFormatNote.textContent = compatibility.reason;
    animationFormatNote.textContent = compatibility.reason;
    return;
  }

  assetCompatibilitySummary.textContent = "Solana Classic SPL + Metaplex · " + compatibility.standard
    + " · Phantom surface: " + compatibility.phantomSurface
    + " · decimals: " + compatibility.decimals;

  const appendEvidence = (title, detail) => {
    const item = document.createElement("div");
    item.className = "asset-compatibility-item";
    const heading = document.createElement("strong");
    heading.textContent = title;
    const paragraph = document.createElement("p");
    paragraph.textContent = detail;
    item.append(heading, paragraph);
    assetCompatibilityDetails.append(item);
  };

  appendEvidence(
    "Token metadata fields",
    compatibility.metadataFields.join(", ") + ". The selected token standard is derived from decimals by the current DevNet adapter."
  );
  appendEvidence(
    "Logo image formats",
    compatibility.logo.available
      ? compatibility.logo.formats.join(", ") + " · metadata field: image."
      : "No documented image field is available for this configuration."
  );
  appendEvidence(
    "Animated identity",
    compatibility.animation.available
      ? compatibility.animation.formats.join(", ") + " · metadata field: animation_url. Phantom places FungibleAsset tokens in Collectibles."
      : compatibility.animation.reason
  );

  for (const platform of compatibility.platforms) {
    const level = platform.status === "documented" ? "OFFICIAL DOCUMENTATION" : "PARTIAL DOCUMENTATION";
    const animationText = platform.animationFormats.length
      ? " Animation: " + platform.animationFormats.join(", ") + "."
      : " Animation field: not documented for this metadata profile.";
    appendEvidence(
      platform.name + " · " + level,
      platform.tokenSurface + ". Logo formats: " + platform.logoFormats.join(", ") + "." + animationText + " " + platform.caveat
    );
  }

  appendEvidence(
    "Other wallet/platform support",
    "Not yet verified. Token Studio will not infer compatibility from Wallet Standard connectivity or from another wallet's documentation."
  );

  logoFormatNote.textContent = "Filtered to documented image formats for the current Metaplex profile. This format choice is stored locally only.";
  animationFormatNote.textContent = compatibility.animation.available
    ? "The current video provider candidate returns MP4. MOV conversion has no qualified provider/cost yet. Zero decimals makes token units indivisible; do not change decimals solely to enable animation."
    : "Disabled: " + compatibility.animation.reason + " The current token remains a standard Fungible profile.";

  const standardNote = compatibility.standard === "FungibleAsset"
    ? " Zero decimals means indivisible token units; Phantom documents this profile in Collectibles, not the ordinary Fungible Home list."
    : " The current Fungible profile supports an image field but has no animation_url field.";
  assetCompatibilityCaveat.textContent = compatibility.reason + standardNote
    + " Platform evidence is documentation-based, not a live wallet UI test. Trust/safety filters can still hide or warn on a token; visibility and verification are never guaranteed. Other wallets remain unverified. Selecting a format does not generate, upload, host or publish media.";

  const sourceLinks = document.createElement("span");
  sourceLinks.className = "candidate-note";
  sourceLinks.textContent = "Evidence sources recorded in the compatibility registry: " + ASSET_COMPATIBILITY_SOURCES.map((source) => source.title).join(" · ") + ".";
  assetCompatibilityDetails.append(sourceLinks);
}

function providerCostDetail(featureId, summary) {
  const item = summary.providers.find((entry) => entry.featureId === featureId);
  if (!item) return "No provider or internal cost model is qualified.";
  if (item.id === "openai-gpt-image-2-6") {
    const r = item.rates;
    return "Standard metered rates: $" + r.textInputUsdPerMillionTokens + " / 1M text input tokens, $"
      + r.imageInputUsdPerMillionTokens + " / 1M image input tokens, and $" + r.imageOutputUsdPerMillionTokens
      + " / 1M image output tokens. Final cost varies with token usage, image size, quality and reference inputs; this is not a fixed price per logo.";
  }
  if (item.id === "replicate-minimax-h3-lite") {
    const r = item.rates;
    return "50% promotional rates through " + item.promotionalThrough + ": $"
      + r.output480pUsdPerSecond + " / output or reference-video second at 480P; $"
      + r.output768pUsdPerSecond + " / second at 768P. Output duration is 4–15 seconds. MP4 output is the qualified candidate; re-quote after the promotion and before any order.";
  }
  if (item.id === "ario-turbo-permanent-publication") {
    return "Live per-upload byte quote + $" + item.rates.perItemFeeUsd
      + " per-item fee + a variable top-up infrastructure fee. Each quote must match exact file bytes, enforce the 105 KiB per-item limit, and check both wallet remaining bytes and the separate deployment/network cap from /info. Wallet free status is advisory; the upload service makes the authoritative decision. Crypto JIT payments include USDC on Solana; no payment is connected.";
  }
  if (item.id === "cloudflare-r2-standard-mirror") {
    const r = item.rates, f = item.freeTier;
    return "Standard mirror rates: $" + r.standardStorageExistingBefore2027UsdPerGbMonth
      + " / GB-month for eligible pre-2027 subscriptions until March 14, then $"
      + r.standardStorageNewFrom2027UsdPerGbMonth + " / GB-month; $"
      + r.standardClassAUsdPerMillion + " / million Class A and $" + r.standardClassBUsdPerMillion
      + " / million Class B operations; egress free. Shared monthly free allowance: " + f.storageGbMonth
      + " GB-month, " + f.classARequests + " Class A and " + f.classBRequests
      + " Class B. Account usage and plan start date are required.";
  }
  if (item.id === "cloudflare-workers-standard") {
    const r = item.rates, f = item.freeTier;
    return "Workers Free: " + f.requestsPerDay + " requests/day and " + f.maximumCpuMillisecondsPerInvocation
      + " ms CPU per invocation. Optional Paid minimum: $" + r.paidMinimumUsdPerMonth
      + " / account-month, including " + r.includedRequestsPerMonth + " requests and "
      + r.includedCpuMillisecondsPerMonth + " CPU-ms; only actual overages are added. No plan change is authorized.";
  }
  if (item.id === "pinata-ipfs-pinning-benchmark") {
    const r = item.rates;
    return "Alternative benchmark only: Free tier " + r.freeMonthly + " / month, Picnic $"
      + r.picnicMonthly + " / month (" + r.picnicStorageGb + " GB storage, " + r.picnicBandwidthGb
      + " GB bandwidth), Fiesta $" + r.fiestaMonthly + " / month. Pinning/gateway service is not a permanent-publication guarantee.";
  }
  return item.notes;
}

function renderProviderCostCatalogue() {
  const summary = getProviderCostCatalogueSummary({ asOf:new Date() });
  const readiness = summary.readiness;
  providerCostCatalogue.replaceChildren();

  const append = (tag, textValue, className) => {
    const node = document.createElement(tag);
    node.textContent = textValue;
    if (className) node.className = className;
    return node;
  };

  for (const row of readiness) {
    const item = document.createElement("article");
    item.className = "provider-cost-item";
    const heading = document.createElement("div");
    heading.className = "provider-cost-heading";
    heading.append(
      append("strong", FEATURE_LABELS[row.featureId] || row.featureId),
      append("span", row.providerRateStatus.replaceAll("-", " ").toUpperCase(), "provider-cost-status")
    );
    item.append(heading);
    if (row.providerCandidate) {
      item.append(append("p", "Provider candidate: " + row.providerCandidate, "provider-cost-provider"));
    }
    item.append(append("p", row.reason, "provider-cost-reason"));

    for (const provider of summary.providers.filter((candidate) => candidate.featureId === row.featureId)) {
      if (row.sourceReviewStatus === "review-required") {
        item.append(append(
          "p",
          "Published provider-rate details are hidden until the source review is completed. Revalidate the linked source records before relying on those rates.",
          "provider-cost-detail"
        ));
      } else {
        item.append(append("p", providerCostDetail(row.featureId, summary), "provider-cost-detail"));
      }
      for (const sourceId of provider.sourceIds) {
        const source = summary.sources.find((entry) => entry.id === sourceId);
        if (!source) continue;
        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title + " · checked " + source.verifiedAt + " · review by " + source.reviewBy;
        item.append(link);
      }
    }
    providerCostCatalogue.append(item);
  }

  providerCostCatalogue.append(append(
    "p",
    "These are provider-cost inputs, not AstroCrown customer prices. Provider integration, exact usage/live quotes, internal delivery cost, fair shared-cost allocation, a reviewed modest surcharge and live crypto conversion are still required. The customer price book remains empty; checkout and payments are unavailable.",
    "provider-cost-footer"
  ));
}

function simulationInteger(input, label, maximum) {
  const value = input.value.trim();
  if (!/^\d+$/.test(value)) throw new Error(label + " must be a whole number.");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) {
    throw new Error(label + " must be between 0 and " + maximum + ".");
  }
  return parsed;
}

function simulationSymbol(input, label) {
  const value = input.value.trim().toUpperCase();
  if (!/^[A-Z0-9._-]{1,12}$/.test(value)) {
    throw new Error(label + " must be 1–12 letters, numbers, dots, underscores or hyphens.");
  }
  return value;
}

function renderLiquiditySimulationRow(labelText, valueText) {
  const row = document.createElement("div");
  row.className = "quote-total";
  const label = document.createElement("span");
  label.textContent = labelText;
  const value = document.createElement("strong");
  value.textContent = valueText;
  row.append(label, value);
  liquiditySimulationResult.append(row);
}

function runLiquiditySimulation() {
  liquiditySimulationResult.replaceChildren();
  try {
    const symbolA = simulationSymbol(document.querySelector("#sim-asset-a-symbol"), "Asset A symbol");
    const symbolB = simulationSymbol(document.querySelector("#sim-asset-b-symbol"), "Asset B symbol");
    const decimalsA = simulationInteger(document.querySelector("#sim-decimals-a"), "Asset A decimals", 18);
    const decimalsB = simulationInteger(document.querySelector("#sim-decimals-b"), "Asset B decimals", 18);
    const feeBps = simulationInteger(document.querySelector("#sim-pool-fee-bps"), "Model pool fee", 9_999);
    const slippageBps = simulationInteger(document.querySelector("#sim-slippage-bps"), "Slippage cap", 9_999);
    const direction = document.querySelector("#sim-direction").value;
    const reserveA = parseTokenUnits(document.querySelector("#sim-reserve-a").value, decimalsA);
    const reserveB = parseTokenUnits(document.querySelector("#sim-reserve-b").value, decimalsB);
    const amount = document.querySelector("#sim-amount-in").value;
    const inputIsA = direction === "a-to-b";
    const inputSymbol = inputIsA ? symbolA : symbolB;
    const outputSymbol = inputIsA ? symbolB : symbolA;
    const inputDecimals = inputIsA ? decimalsA : decimalsB;
    const outputDecimals = inputIsA ? decimalsB : decimalsA;
    const result = simulateConstantProductSwap({
      reserveIn: inputIsA ? reserveA : reserveB,
      reserveOut: inputIsA ? reserveB : reserveA,
      amountIn: parseTokenUnits(amount, inputDecimals),
      feeBps,
      slippageBps
    });

    renderLiquiditySimulationRow(
      "Model output",
      formatTokenUnits(result.outputAmountUnits, outputDecimals) + " " + outputSymbol
    );
    renderLiquiditySimulationRow(
      "Pool fee retained in the model reserve",
      formatTokenUnits(result.poolFeeUnits, inputDecimals) + " " + inputSymbol
    );
    renderLiquiditySimulationRow(
      "Curve price impact (excluding the fee)",
      formatBasisPoints(result.priceImpactBps)
    );
    renderLiquiditySimulationRow(
      "Minimum output at the configured slippage cap",
      formatTokenUnits(result.minimumOutputUnits, outputDecimals) + " " + outputSymbol
    );
    renderLiquiditySimulationRow(
      "Input reserve after the simulated swap",
      formatTokenUnits(result.inputReserveAfterUnits, inputDecimals) + " " + inputSymbol
    );
    renderLiquiditySimulationRow(
      "Output reserve after the simulated swap",
      formatTokenUnits(result.outputReserveAfterUnits, outputDecimals) + " " + outputSymbol
    );
    const note = document.createElement("p");
    note.className = "candidate-note";
    note.textContent = "Calculated locally from the virtual reserves you entered. This is a constant-product model, not an external DEX quote or observed market price. No wallet, RPC, real token or transaction was used.";
    liquiditySimulationResult.append(note);
  } catch (error) {
    const message = document.createElement("p");
    message.className = "quote-note";
    message.setAttribute("role", "alert");
    message.textContent = error instanceof Error ? error.message : "The local liquidity simulation could not be calculated.";
    liquiditySimulationResult.append(message);
  }
}

function renderQuote() {
  const quote = buildFeatureQuote({
    optionalSelections:selectedFeatures(),
    priceBook:VERIFIED_PRICE_BOOK
  });
  for (const input of featureInputs) {
    const row = quote.rows.find((item) => item.id === input.dataset.feature);
    const badge = input.closest(".feature-choice").querySelector(".feature-price");
    if (!row?.selected) badge.textContent = "NOT SELECTED";
    else if (row.priced) badge.textContent = row.amount + " " + row.currency;
    else badge.textContent = row.cadence === "annual" ? "ANNUAL · QUOTE PENDING" : "QUOTE PENDING";
  }
  quoteSummary.replaceChildren();
  const appendLine = (label, value, pending = false, detailText = "") => {
    const row = document.createElement("div");
    row.className = "quote-total";
    const title = document.createElement("span");
    title.textContent = label;
    const amount = document.createElement("strong");
    amount.textContent = value;
    if (pending) amount.className = "quote-pending";
    row.append(title, amount);
    quoteSummary.append(row);
    if (detailText) {
      const detail = document.createElement("p");
      detail.className = "candidate-note";
      detail.textContent = detailText;
      quoteSummary.append(detail);
    }
  };
  for (const item of quote.rows) {
    if (item.group === "conditional") {
      appendLine(item.label, "Only if required for this order");
      continue;
    }
    if (item.group === "optional" && !item.selected) continue;
    const value = item.priced
      ? item.amount + " " + item.currency + (item.status === "estimate" ? " · estimate" : " · fixed quote")
      : "Quote pending";
    const provenance = item.priced
      ? "Source: " + item.source + " · Quoted: " + item.quotedAt + " · Expires: " + item.expiresAt
      : item.reason;
    appendLine(item.label + (item.cadence === "annual" ? " · annual" : " · one-time"), value, !item.priced, provenance);
  }
  for (const cadence of ["once", "annual"]) {
    const totals = quote.totals.filter((item) => item.cadence === cadence);
    const title = cadence === "once" ? "One-time total" : "Annual recurring total";
    if (!totals.length) {
      const selectedInCadence = quote.rows.some((item) => item.selected && item.cadence === cadence);
      appendLine(title, selectedInCadence ? "Quote pending" : "No feature selected", selectedInCadence);
      continue;
    }
    for (const total of totals) appendLine(title + " · " + total.currency, total.amount + " " + total.currency);
  }
  appendLine("Quote readiness", quote.complete ? "All selected lines priced · checkout unavailable in this preview" : quote.missing.length + " required/selected quote(s) pending", !quote.complete);
  const note = document.createElement("p");
  note.className = "candidate-note";
  note.textContent = "The conditional shared infrastructure contribution is excluded until trusted order logic determines it is required. Totals stay separated by payment asset and cadence.";
  quoteSummary.append(note);
}
function render() {
  clearPlayback();
  renderDevnetPendingRecovery();
  renderChainOptions();
  renderModeAndChain();
  renderDeclaredPrice();
  renderAssetCompatibility();
  const input = configFromForm();
  const validation = validateTokenConfiguration(input);
  renderMessages(errorList, validation.errors, "error");
  renderMessages(warningList, validation.warnings, "warning");
  composeButton.disabled = !validation.ok;
  nextButton.disabled = !validation.ok;
  replayButton.disabled = !validation.ok;
  currentPlan = validation.ok ? buildSolanaInstructionPlan(input) : null;
  if (currentPlan) {
    renderPlan(currentPlan);
    highlightStep(-1);
    updateStatus(input.network === "solana-devnet"
      ? "Configuration valid · live DevNet issuance is available after identity, wallet, signing and transaction review gates"
      : "Configuration valid · local configuration preview only · no transaction created", "success");
  } else {
    renderPlan({ok:false});
    rawSupply.textContent = "—";
    progress.value = 0;
    progressLabel.textContent = "Resolve validation issues to continue";
    updateStatus("Configuration requires attention", "warning");
  }
  renderQuote();
}
function advanceStep() {
  if (!currentPlan?.ok) return;
  const total = currentPlan.steps.length;
  if (activeStep + 1 >= total) {
    clearPlayback();
    updateStatus("Local composition preview complete · no transaction created", "success");
    return;
  }
  highlightStep(activeStep + 1);
}
function startPlayback() {
  if (!currentPlan?.ok) return;
  clearPlayback();
  if (activeStep >= currentPlan.steps.length - 1) highlightStep(-1);
  composeButton.textContent = "Pause composition";
  composeButton.setAttribute("aria-pressed", "true");
  advanceStep();
  if (activeStep < currentPlan.steps.length - 1) playbackTimer = window.setInterval(advanceStep, 1050);
}
function saveLocally() {
  const snapshot = {
    version:2,
    savedAt:new Date().toISOString(),
    mode:currentMode(),
    chain:"solana",
    token:configFromForm(),
    declaredPrice:declaredPriceToggle.checked ? { amount:declaredPriceInput.value, currency:declaredCurrency.value } : null,
    optionalFeatures:selectedFeatures(),
    mediaSelections:{
      logoFormat:logoFormatInput.value,
      animationFormat:animationFormatInput.value
    }
  };
  try {
    window.localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(snapshot));
    saveStatus.textContent = "Saved locally in this browser at " + snapshot.savedAt + ". No account or server record was created.";
  } catch {
    saveStatus.textContent = "This browser could not save the configuration locally. No server copy was created.";
  }
}
function restoreLocalSnapshot() {
  try {
    const raw = window.localStorage.getItem(LOCAL_SAVE_KEY);
    if (!raw) return;
    const snapshot = JSON.parse(raw);
    if (!snapshot || ![1,2].includes(snapshot.version) || snapshot.chain !== "solana") return;
    if (OPERATING_MODES.some((item) => item.id === snapshot.mode)) {
      modeInputs.forEach((input) => { input.checked = input.value === snapshot.mode; });
    }
    const token = snapshot.token ?? {};
    for (const key of ["name","symbol","initialSupply","mintAuthorityPolicy","freezeAuthority","metadataUri"]) {
      if (typeof token[key] === "string" && fields[key]) fields[key].value = token[key];
    }
    if (Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 9) fields.decimals.value = String(token.decimals);
    if (snapshot.declaredPrice && typeof snapshot.declaredPrice.amount === "string" && ["USDT","USDC","SOL"].includes(snapshot.declaredPrice.currency)) {
      declaredPriceToggle.checked = true;
      declaredPriceInput.value = snapshot.declaredPrice.amount;
      declaredCurrency.value = snapshot.declaredPrice.currency;
    }
    for (const input of featureInputs) input.checked = snapshot.optionalFeatures?.[input.dataset.feature] === true;
    if (typeof snapshot.mediaSelections?.logoFormat === "string") logoFormatInput.value = snapshot.mediaSelections.logoFormat;
    if (typeof snapshot.mediaSelections?.animationFormat === "string") animationFormatInput.value = snapshot.mediaSelections.animationFormat;
    saveStatus.textContent = "Restored a configuration previously saved in this browser. Review it before continuing.";
  } catch {
    saveStatus.textContent = "A previously saved configuration could not be read; the current defaults are unchanged.";
  }
}

form.addEventListener("input", () => { invalidatePreparedDevnetCreation(); render(); });
form.addEventListener("change", () => { invalidatePreparedDevnetCreation(); render(); });
modeInputs.forEach((input) => input.addEventListener("change", () => { resetDevnetIdentityCheck(); render(); }));
verifyDevnetButton.addEventListener("click", verifySelectedDevnet);
window.addEventListener("storage", (event) => {
  if (event.key !== PENDING_DEVNET_ISSUANCE_KEY || event.storageArea !== window.localStorage) return;
  if (devnetCreationInProgress) {
    devnetSubmissionLocked = true;
    devnetRecoveryStatus.dataset.tone = "warning";
    devnetRecoveryStatus.textContent = "Another Token Studio tab changed the DevNet transaction recovery record while this tab was creating a token. Keep creation locked and reconcile the saved transaction.";
  }
  restorePendingDevnetIssuance();
});
reconcileDevnetTransactionButton.addEventListener("click", reconcilePendingDevnetIssuance);
enableDevnetSigningButton.addEventListener("click", enableDevnetTransactionSigning);
prepareDevnetTokenButton.addEventListener("click", prepareDevnetToken);
createDevnetTokenButton.addEventListener("click", createDevnetToken);
acknowledgeMintRevocation.addEventListener("change", updateDevnetCreationButton);
devnetWalletDisconnect.addEventListener("click", async () => {
  const client = devnetWalletClient;
  if (!client || !devnetIdentityVerified || currentMode() !== "devnet") return;
  devnetWalletSequence += 1;
  disposeDevnetTransactionClient();
  try {
    await client.wallet.disconnect();
    renderDevnetWalletState();
  } catch {
    setDevnetWalletStatus("The wallet could not complete disconnection. You can revoke this site in the wallet extension.", "error");
  }
});
declaredPriceToggle.addEventListener("change", render);
declaredPriceInput.addEventListener("input", render);
declaredCurrency.addEventListener("change", render);
featureInputs.forEach((input) => input.addEventListener("change", render));
simulateSwapButton.addEventListener("click", runLiquiditySimulation);
logoFormatInput.addEventListener("change", render);
animationFormatInput.addEventListener("change", render);
composeButton.addEventListener("click", () => playbackTimer !== null ? clearPlayback() : startPlayback());
nextButton.addEventListener("click", () => {
  clearPlayback();
  if (!currentPlan?.ok) return;
  if (activeStep >= currentPlan.steps.length - 1) highlightStep(-1);
  advanceStep();
});
replayButton.addEventListener("click", () => {
  if (!currentPlan?.ok) return;
  highlightStep(-1);
  startPlayback();
});
saveButton.addEventListener("click", saveLocally);
restoreLocalSnapshot();
restorePendingDevnetIssuance();
resetDevnetIdentityCheck();
render();
renderProviderCostCatalogue();
