import { buildSolanaInstructionPlan, isValidSolanaPublicKey, validateTokenConfiguration } from "./solana-token-config.mjs";
import { getNetworkId, getSelectableChains, getCandidateChains, OPERATING_MODES } from "./chain-capabilities.mjs";
import { buildFeatureQuote, parseAssetAmount } from "./pricing.mjs";
import { getAssetFormatCompatibility, ASSET_COMPATIBILITY_SOURCES } from "./asset-compatibility.mjs";
import { simulateConstantProductSwap, parseTokenUnits, formatTokenUnits, formatBasisPoints } from "./liquidity-simulator.mjs";
import { verifySolanaDevnetEndpoint } from "./solana-devnet-rpc.mjs";
import { verifySolanaMainnetEndpoint } from "./solana-mainnet-rpc.mjs";
import { createSolanaWalletSessionRegistry, readAccountSessionContext, readAccountWorkspaceId, accountSupportsLegacySolanaTransactions } from "./solana-wallet-session.mjs";
import { readAccountSessionContextWithDeadline } from "./account-session-deadline.mjs";
import {
  supportsLegacySolanaTransactions,
  prepareSolanaDevnetTokenCreation,
  executeSolanaDevnetTokenCreation,
  inspectSolanaDevnetSubmission,
  isDevnetIssuanceRecoveryAuthorized
} from "./solana-devnet-token-creation.mjs";
import { buildSolanaSourcePreview } from "./source-preview.mjs";
import { inspectSolanaDevnetMint, formatSolanaTokenAmount } from "./solana-devnet-asset-inspector.mjs";
import { inspectSolanaMainnetMint } from "./solana-mainnet-asset-inspector.mjs";
import { inspectSolanaDevnetOwnerTokenBalance } from "./solana-devnet-owner-token-balance.mjs";
import { inspectSolanaMainnetOwnerTokenBalance } from "./solana-mainnet-owner-token-balance.mjs";
import {
  executeSolanaDevnetAdditionalMint,
  inspectSolanaDevnetAdditionalMintSubmission,
  prepareSolanaDevnetAdditionalMint,
  validateAdditionalMintRecoveryRecord
} from "./solana-devnet-token-management.mjs";
import {
  deleteTokenStudioAsset,
  exportTokenStudioAssetLibrary,
  importTokenStudioAssetLibrary,
  listTokenStudioAssets,
  saveTokenStudioAsset,
  setTokenStudioAssetProject,
  TOKEN_STUDIO_ASSETS_STORAGE_KEY
} from "./asset-workspace.mjs";
import { initializeSharedSiteHeader } from "./site-header.mjs";
import { initializeTokenStudioHelp } from "./help-assistant.mjs";
import { initializeTokenStudioAccountSync } from "./token-studio-account-sync.mjs";
import {
  archiveTokenStudioProject,
  assertTokenStudioDeploymentCapacity,
  deleteTokenStudioProject,
  duplicateTokenStudioProject,
  exportTokenStudioBlueprint,
  getTokenStudioProject,
  listTokenStudioProjects,
  parseTokenStudioBlueprint,
  recordVerifiedTokenStudioDeployment,
  restoreTokenStudioProject,
  saveTokenStudioProject,
  TOKEN_STUDIO_PROJECTS_STORAGE_KEY
} from "./project-workspace.mjs";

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
const sourcePanel = document.querySelector("#source-panel");
const sourceLinesElement = document.querySelector("#source-lines");
const sourceRevision = document.querySelector("#source-revision");
const sourcePreviewStatus = document.querySelector("#source-preview-status");
const sourceTab = document.querySelector("#source-tab");
const planTab = document.querySelector("#plan-tab");
const planPanel = document.querySelector("#plan-panel");
let previousSourceLines = null;

const resultStatus = document.querySelector("#composer-status");
const rawSupply = document.querySelector("#raw-supply");
const composeButton = document.querySelector("#compose-button");
const nextButton = document.querySelector("#next-step-button");
const replayButton = document.querySelector("#replay-button");
const progress = document.querySelector("#composer-progress");
const progressLabel = document.querySelector("#composer-progress-label");
const liveRegion = document.querySelector("#composer-live");
const modeInputs = [...document.querySelectorAll('input[name="operating-mode"]')];
const tokenPurposeInput = document.querySelector("#token-purpose");
const guidedFlow = document.querySelector("#guided-flow");
const guidedStepPanels = [...document.querySelectorAll("[data-guided-step-panel]")];
const guidedNavButtons = [...document.querySelectorAll("[data-guided-nav-step]")];
const guidedStepNumber = document.querySelector("#guided-step-number");
const guidedNetworkSummary = document.querySelector("#guided-network-summary");
const guidedStepDescription = document.querySelector("#guided-step-description");
const guidedStepProgress = document.querySelector("#guided-step-progress");
const guidedStepFeedback = document.querySelector("#guided-step-feedback");
const guidedPreviousButton = document.querySelector("#guided-previous-step");
const guidedNextButton = document.querySelector("#guided-next-step");
const initialRecipientToggle = document.querySelector("#use-custom-initial-recipient");
const initialRecipientField = document.querySelector("#custom-initial-recipient-field");
const initialRecipientAddressInput = document.querySelector("#initial-recipient-address");
let guidedCurrentStep = 1;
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
const simulateSwapButton = document.querySelector("#simulate-swap-button");
const liquiditySimulationResult = document.querySelector("#liquidity-simulation-result");
const saveButton = document.querySelector("#save-project-button");
const newProjectButton = document.querySelector("#new-project-button");
const projectNameInput = document.querySelector("#project-name");
const savedProjectsSelect = document.querySelector("#saved-projects");
const openProjectButton = document.querySelector("#open-project-button");
const deleteProjectButton = document.querySelector("#delete-project-button");
const duplicateProjectButton = document.querySelector("#duplicate-project-button");
const archiveProjectButton = document.querySelector("#archive-project-button");
const exportProjectButton = document.querySelector("#export-project-button");
const importProjectInput = document.querySelector("#import-project-input");
const saveStatus = document.querySelector("#save-status");
const projectLinkedAssetsNote = document.querySelector("#project-linked-assets-note");
const projectLinkedAssetsList = document.querySelector("#project-linked-assets-list");
const assetMintAddressInput = document.querySelector("#asset-mint-address");
const savedTokenAssetsSelect = document.querySelector("#saved-token-assets");
const inspectTokenAssetButton = document.querySelector("#inspect-token-asset");
const saveTokenAssetButton = document.querySelector("#save-token-asset");
const openTokenAssetButton = document.querySelector("#open-token-asset");
const linkTokenAssetProjectButton = document.querySelector("#link-token-asset-project");
const unlinkTokenAssetProjectButton = document.querySelector("#unlink-token-asset-project");
const deleteTokenAssetButton = document.querySelector("#delete-token-asset");
const exportTokenAssetsButton = document.querySelector("#export-token-assets");
const importTokenAssetsInput = document.querySelector("#import-token-assets");
const assetInspectionStatus = document.querySelector("#asset-inspection-status");
const assetInspectionResult = document.querySelector("#asset-inspection-result");
const assetExplorerLink = document.querySelector("#asset-explorer-link");
const assetOwnerAddressInput = document.querySelector("#asset-owner-address");
const inspectTokenBalanceButton = document.querySelector("#inspect-token-balance");
const assetBalanceTokenLabel = document.querySelector("#asset-balance-token-label");
const assetBalanceStatus = document.querySelector("#asset-balance-status");
const assetBalanceResult = document.querySelector("#asset-balance-result");
const assetBalanceAccounts = document.querySelector("#asset-balance-accounts");
const assetOwnerExplorerLink = document.querySelector("#asset-owner-explorer-link");
const additionalMintPanel = document.querySelector("#additional-mint-management");
const additionalMintEligibility = document.querySelector("#additional-mint-eligibility");
const additionalMintAmountInput = document.querySelector("#additional-mint-amount");
const additionalMintRecipientInput = document.querySelector("#additional-mint-recipient");
const prepareAdditionalMintButton = document.querySelector("#prepare-additional-mint");
const additionalMintStatus = document.querySelector("#additional-mint-status");
const additionalMintReview = document.querySelector("#additional-mint-review");
const confirmAdditionalMintButton = document.querySelector("#confirm-additional-mint");
const additionalMintRecovery = document.querySelector("#additional-mint-recovery");
const additionalMintRecoveryStatus = document.querySelector("#additional-mint-recovery-status");
const additionalMintRecoveryLinks = document.querySelector("#additional-mint-recovery-links");
const reconcileAdditionalMintButton = document.querySelector("#reconcile-additional-mint");

const preferredDomainInput = document.querySelector("#preferred-domain");
const domainConfig = document.querySelector("#domain-config");
const verifyDevnetButton = document.querySelector("#verify-devnet-button");
const devnetNetworkStatus = document.querySelector("#devnet-network-status");
const mainnetNetworkCheck = document.querySelector("#mainnet-network-check");
const verifyMainnetButton = document.querySelector("#verify-mainnet-button");
const mainnetNetworkStatus = document.querySelector("#mainnet-network-status");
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
const prepareDevnetTokenButton = document.querySelector("#prepare-devnet-token");
const devnetTransactionReview = document.querySelector("#devnet-transaction-review");
const createDevnetTokenButton = document.querySelector("#create-devnet-token");
const devnetCreationStatus = document.querySelector("#devnet-creation-status");
const devnetIssuanceLinks = document.querySelector("#devnet-issuance-links");
const mintRevocationAcknowledgement = document.querySelector("#mint-revocation-acknowledgement");
const acknowledgeMintRevocation = document.querySelector("#acknowledge-mint-revocation");
const LOCAL_SAVE_KEY = "astrocrown.token-generator.configuration.v1";
const VERIFIED_SERVICE_PRICE_BOOK = Object.freeze({});

let activeLocalProjectId = null;
let inspectedDevnetAsset = null;
let inspectedMainnetAsset = null;
let assetInspectionController = null;
let assetInspectionSequence = 0;
let inspectedDevnetBalance = null;
let inspectedMainnetBalance = null;
let assetBalanceController = null;
let assetBalanceInspectionSequence = 0;
let preparedDevnetAdditionalMint = null;
let additionalMintPreparationSequence = 0;
let additionalMintInProgress = false;
let additionalMintSubmissionLocked = false;
let pendingDevnetAdditionalMint = null;
let additionalMintRecoveryInProgress = false;
let currentPlan = null;
let activeStep = -1;
let playbackTimer = null;
let mainnetCheckSequence = 0;
let mainnetCheckInProgress = false;
let mainnetIdentityVerified = false;
let mainnetVerifiedWorkspaceId = null;
let devnetCheckSequence = 0;
let devnetCheckInProgress = false;
let devnetIdentityVerified = false;
let devnetWalletClient = null;
let devnetWalletSession = null;
let devnetWalletRegistry = null;
let accountSessionContext = Object.freeze({ authenticated: false, primaryIdentityWallet: null });
let stopDevnetWalletSubscription = null;
let devnetWalletSequence = 0;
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
    initialRecipientAddress: initialRecipientToggle.checked ? initialRecipientAddressInput.value.trim() : "",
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
const PENDING_DEVNET_ISSUANCE_KEY = "astrocrown.token-studio.devnet-pending-issuance.v1";
const PENDING_DEVNET_ADDITIONAL_MINT_KEY = "astrocrown.token-studio.devnet-pending-additional-mint.v1";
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
function renderAdditionalMintRecoveryLinks(record) {
  additionalMintRecoveryLinks.replaceChildren();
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
    additionalMintRecoveryLinks.append(link);
  }
}
function renderAdditionalMintRecovery() {
  additionalMintRecovery.hidden = !additionalMintSubmissionLocked;
  reconcileAdditionalMintButton.disabled = !devnetIdentityVerified
    || currentMode() !== "devnet"
    || !pendingDevnetAdditionalMint
    || additionalMintRecoveryInProgress;
  if (additionalMintSubmissionLocked) renderAdditionalMintRecoveryLinks(pendingDevnetAdditionalMint);
  else additionalMintRecoveryLinks.replaceChildren();
}
function savePendingDevnetAdditionalMint(record) {
  let validated;
  try { validated = validateAdditionalMintRecoveryRecord(record); } catch {
    additionalMintStatus.dataset.tone = "error";
    additionalMintStatus.textContent = "The signed mint-management recovery record was invalid. The transaction will not be submitted.";
    return false;
  }
  const previousRecord = pendingDevnetAdditionalMint;
  const previousLock = additionalMintSubmissionLocked;
  let persisted = false;
  try {
    const serialized = JSON.stringify(validated);
    localStorage.setItem(PENDING_DEVNET_ADDITIONAL_MINT_KEY, serialized);
    persisted = localStorage.getItem(PENDING_DEVNET_ADDITIONAL_MINT_KEY) === serialized;
  } catch {
    persisted = false;
  }
  if (persisted) {
    pendingDevnetAdditionalMint = validated;
    additionalMintSubmissionLocked = validated.submissionDisposition !== "not-submitted";
    additionalMintRecoveryStatus.dataset.tone = validated.submissionDisposition === "not-submitted" ? "success" : "warning";
    additionalMintRecoveryStatus.textContent = validated.submissionDisposition === "not-submitted"
      ? "The signed transaction is recorded as never submitted to RPC. No on-chain mint occurred."
      : "A signed additional-mint transaction reference is saved. Reconcile it before creating or managing another token.";
  } else {
    // Do not let an unverified in-memory marker release the original lock.
    pendingDevnetAdditionalMint = previousRecord ?? (validated.submissionDisposition === "not-submitted" ? null : validated);
    additionalMintSubmissionLocked = previousLock || Boolean(pendingDevnetAdditionalMint);
    additionalMintRecoveryStatus.dataset.tone = "error";
    additionalMintRecoveryStatus.textContent = "The signed transaction recovery disposition could not be verified in browser storage. Keep token writes locked until the same record can be safely recovered.";
  }
  renderAdditionalMintRecovery();
  renderAdditionalMintManagementGate();
  return persisted;
}
function clearPendingDevnetAdditionalMint() {
  pendingDevnetAdditionalMint = null;
  additionalMintSubmissionLocked = false;
  try { localStorage.removeItem(PENDING_DEVNET_ADDITIONAL_MINT_KEY); } catch { /* storage may be unavailable */ }
  renderAdditionalMintRecovery();
  renderAdditionalMintManagementGate();
}
function releaseKnownNotSubmittedAdditionalMint() {
  // Retain the durable disposition until the next signed action overwrites it.
  // This lets every tab and later reload observe the same safe no-broadcast result.
  pendingDevnetAdditionalMint = null;
  additionalMintSubmissionLocked = false;
  renderAdditionalMintRecovery();
  renderAdditionalMintManagementGate();
}
function restorePendingDevnetAdditionalMint() {
  let raw;
  try {
    raw = localStorage.getItem(PENDING_DEVNET_ADDITIONAL_MINT_KEY);
  } catch {
    additionalMintSubmissionLocked = true;
    pendingDevnetAdditionalMint = null;
    additionalMintRecoveryStatus.dataset.tone = "error";
    additionalMintRecoveryStatus.textContent = "This browser cannot read the additional-mint recovery store. Mint management and token creation remain blocked until the previous transaction can be reconciled.";
    renderAdditionalMintRecovery();
    renderAdditionalMintManagementGate();
    return;
  }
  if (!raw) {
    if (additionalMintSubmissionLocked && pendingDevnetAdditionalMint) {
      additionalMintRecoveryStatus.dataset.tone = "warning";
      additionalMintRecoveryStatus.textContent = "The stored recovery reference disappeared from this browser, but this tab retains the previously signed transaction details. Management and token creation remain blocked; reconcile the same signature before proceeding.";
      renderAdditionalMintRecovery();
      renderAdditionalMintManagementGate();
      return;
    }
    if (!additionalMintInProgress) {
      pendingDevnetAdditionalMint = null;
      additionalMintSubmissionLocked = false;
      renderAdditionalMintRecovery();
      renderAdditionalMintManagementGate();
    }
    return;
  }
  try {
    const validated = validateAdditionalMintRecoveryRecord(JSON.parse(raw));
    if (validated.submissionDisposition === "not-submitted") {
      // Keep the disposition in storage so other open tabs and reloads can
      // distinguish this known non-submission from an unresolved signature.
      pendingDevnetAdditionalMint = null;
      additionalMintSubmissionLocked = false;
      additionalMintRecoveryStatus.dataset.tone = "success";
      additionalMintRecoveryStatus.textContent = "The previous signed transaction was confirmed as never submitted to RPC. No additional mint was made.";
    } else {
      pendingDevnetAdditionalMint = validated;
      additionalMintSubmissionLocked = true;
      additionalMintRecoveryStatus.dataset.tone = "warning";
      additionalMintRecoveryStatus.textContent = "A previous signed additional-mint transaction was found in this browser. Verify it before another token write.";
    }
  } catch (error) {
    pendingDevnetAdditionalMint = null;
    additionalMintSubmissionLocked = true;
    additionalMintRecoveryStatus.dataset.tone = "error";
    additionalMintRecoveryStatus.textContent = error instanceof Error
      ? "A pending additional-mint recovery record is invalid. Management remains blocked: " + error.message
      : "A pending additional-mint recovery record is invalid. Management remains blocked.";
  }
  renderAdditionalMintRecovery();
  renderAdditionalMintManagementGate();
}
async function reconcilePendingDevnetAdditionalMint() {
  if (!devnetIdentityVerified || currentMode() !== "devnet"
    || !pendingDevnetAdditionalMint || additionalMintRecoveryInProgress) return;
  additionalMintRecoveryInProgress = true;
  reconcileAdditionalMintButton.disabled = true;
  additionalMintRecoveryStatus.dataset.tone = "neutral";
  additionalMintRecoveryStatus.textContent = "Checking the saved signature, finalized mint instruction and recipient token account. This is read-only; no wallet prompt or transaction is sent.";
  try {
    const result = await inspectSolanaDevnetAdditionalMintSubmission(pendingDevnetAdditionalMint);
    if (result.status === "not-submitted") {
      releaseKnownNotSubmittedAdditionalMint();
      additionalMintRecoveryStatus.dataset.tone = "success";
      additionalMintRecoveryStatus.textContent = "The signed transaction was confirmed as never submitted to RPC. No on-chain mint occurred; select the live authority wallet and prepare a fresh review.";
    } else if (result.status === "verified") {
      clearPendingDevnetAdditionalMint();
      additionalMintRecoveryStatus.dataset.tone = "success";
      additionalMintRecoveryStatus.textContent = "The finalized mint instruction and recipient account are verified. Additional supply: "
        + result.additionalSupply + " base units; current total supply: " + result.finalSupply + ".";
      if (assetMintAddressInput.value.trim() === result.mintAddress) {
        const refreshed = await inspectSolanaDevnetMint(result.mintAddress);
        if (refreshed.status === "verified") {
          renderAssetInspectionResult(refreshed);
          assetInspectionStatus.dataset.tone = "success";
          assetInspectionStatus.textContent = "Mint details refreshed from finalized DevNet state after management reconciliation.";
        }
      }
    } else if (result.status === "failed") {
      clearPendingDevnetAdditionalMint();
      additionalMintRecoveryStatus.dataset.tone = "error";
      additionalMintRecoveryStatus.textContent = "The saved additional-mint transaction finalized with an on-chain error. No additional supply from this transaction should be treated as created. Review its explorer result before preparing another action.";
    } else if (result.status === "pending") {
      additionalMintRecoveryStatus.dataset.tone = "warning";
      additionalMintRecoveryStatus.textContent = "The transaction is not finalized. Do not submit it again; check the same signature later.";
    } else if (result.status === "verification-failed") {
      additionalMintRecoveryStatus.dataset.tone = "error";
      additionalMintRecoveryStatus.textContent = "The transaction is finalized but the reviewed instruction or recipient readback could not be verified. Management remains blocked: "
        + (result.error ?? "inspect the mint and recipient account manually.");
    } else {
      additionalMintRecoveryStatus.dataset.tone = "warning";
      additionalMintRecoveryStatus.textContent = "The network cannot yet prove whether this transaction landed. Management remains blocked; reconcile the same signature again later.";
    }
  } catch (error) {
    additionalMintRecoveryStatus.dataset.tone = "error";
    additionalMintRecoveryStatus.textContent = "Could not reconcile the previous mint-management transaction: "
      + (error instanceof Error ? error.message : "the read-only status check failed.")
      + " Management and creation remain blocked.";
  } finally {
    additionalMintRecoveryInProgress = false;
    renderAdditionalMintRecovery();
    renderAdditionalMintManagementGate();
  }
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
    restorePendingDevnetAdditionalMint();
    if (devnetSubmissionLocked || pendingDevnetIssuance
      || additionalMintSubmissionLocked || pendingDevnetAdditionalMint) {
      throw new Error("A previous DevNet token transaction is pending reconciliation. No second token write will be submitted.");
    }
    return task();
  });
}
function ensureDevnetRecoveryStorageAvailable() {
  const probeKeys = [
    PENDING_DEVNET_ISSUANCE_KEY + ".probe",
    PENDING_DEVNET_ADDITIONAL_MINT_KEY + ".probe"
  ];
  const probeValue = "token-studio-recovery-check";
  try {
    for (const probeKey of probeKeys) {
      localStorage.setItem(probeKey, probeValue);
      if (localStorage.getItem(probeKey) !== probeValue) {
        throw new Error("The browser could not read back a recovery test value.");
      }
    }
    for (const probeKey of probeKeys) localStorage.removeItem(probeKey);
    return true;
  } catch {
    for (const probeKey of probeKeys) {
      try { localStorage.removeItem(probeKey); } catch { /* storage may be unavailable */ }
    }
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
function saveVerifiedDevnetAssetReference(mintAddress, projectId = null) {
  const assetInput = {
    network: "solana-devnet",
    mintAddress,
    origin: "created-here"
  };
  if (typeof projectId === "string") assetInput.projectId = projectId;
  const reference = saveTokenStudioAsset(window.localStorage, assetInput);
  renderSavedTokenAssets();
  return reference;
}
function linkVerifiedDevnetDeployment(projectId, {
  signature,
  mintAddress,
  finalizedSlot,
  config,
  walletAddress,
  recipientAddress,
  supplyBaseUnits,
  metadataAddress,
  associatedTokenAddress
}) {
  if (!projectId) return null;
  recordVerifiedTokenStudioDeployment(window.localStorage, projectId, {
    network: "solana-devnet",
    mintAddress,
    signature,
    finalizedSlot,
    name: config.name,
    symbol: config.symbol,
    decimals: config.decimals,
    supplyBaseUnits,
    transactionSigner: walletAddress,
    recipientAddress,
    mintAuthorityAddress: config.mintAuthorityPolicy === "revoke-after-initial-mint" ? null : walletAddress,
    freezeAuthorityAddress: config.freezeAuthority === "creator" ? walletAddress : null,
    metadataAddress,
    associatedTokenAddress
  });
  const project = getTokenStudioProject(window.localStorage, projectId);
  if (!project) throw new Error("The project was removed before the verified deployment could be linked.");
  renderSavedProjects();
  return project;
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
      || !record.expected?.config
      || (record.projectId !== undefined && record.projectId !== null
        && (typeof record.projectId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(record.projectId)))) {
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
      const recoveredRecord = pendingDevnetIssuance;
      let projectLinkFailed = false;
      const recoveryMessages = [];
      if (recoveredRecord?.projectId) {
        try {
          const linkedProject = linkVerifiedDevnetDeployment(recoveredRecord.projectId, {
            signature: result.signature,
            mintAddress: result.mintAddress,
            finalizedSlot: result.slot,
            config: recoveredRecord.expected.config,
            walletAddress: recoveredRecord.expected.walletAddress,
            recipientAddress: result.recipientAddress,
            supplyBaseUnits: result.mintSupply,
            metadataAddress: result.metadataAddress,
            associatedTokenAddress: result.associatedTokenAddress
          });
          recoveryMessages.push("Linked to saved project “" + linkedProject.name + "”.");
        } catch (projectError) {
          projectLinkFailed = true;
          recoveryMessages.push("The verified mint could not yet be linked to its saved project: "
            + (projectError instanceof Error ? projectError.message : "browser storage is unavailable.")
            + " The signed recovery reference has been retained so linking can be retried.");
        }
      }
      if (projectLinkFailed) {
        devnetSubmissionLocked = true;
        devnetRecoveryStatus.dataset.tone = "warning";
        devnetRecoveryStatus.textContent = "The transaction is finalized and verified, but the project link is not yet saved. Resolve the local project/storage issue and use Check previous transaction to retry. Mint: "
          + result.mintAddress + " " + recoveryMessages.join(" ");
      } else {
        try {
          saveVerifiedDevnetAssetReference(result.mintAddress, recoveredRecord.projectId ?? null);
          recoveryMessages.push("The public mint reference is saved in the local Asset Workspace.");
        } catch (assetError) {
          recoveryMessages.push("The mint is verified, but its local Asset Workspace reference could not be saved: "
            + (assetError instanceof Error ? assetError.message : "browser storage is unavailable."));
        }
        clearPendingDevnetIssuance();
        devnetRecoveryStatus.dataset.tone = "success";
        devnetRecoveryStatus.textContent = "The previous DevNet transaction is finalized and the mint, metadata, supply and recipient account match the saved intended configuration. No retry is needed. Mint: "
          + result.mintAddress + " " + recoveryMessages.join(" ");
      }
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
  renderDevnetIssuanceGate();
  devnetCreationStatus.dataset.tone = "neutral";
  devnetCreationStatus.textContent = message;
}
function renderDevnetIssuanceGate() {
  const session = devnetWalletSession;
  const sessionReady = Boolean(
    session && devnetWalletClient && devnetWalletRegistry?.isSessionCurrent(session)
    && devnetIdentityVerified && currentMode() === "devnet"
  );
  devnetIssuancePanel.hidden = !sessionReady;
  if (!sessionReady) {
    prepareDevnetTokenButton.disabled = true;
    return;
  }
  const supported = supportsLegacySolanaTransactions(session.wallet, session.account, "solana:devnet");
  const payerAvailable = devnetWalletClient.payer?.address === session.address;
  const canPrepare = supported && payerAvailable;
  prepareDevnetTokenButton.disabled = !canPrepare || devnetCreationInProgress
    || devnetSubmissionLocked || Boolean(pendingDevnetIssuance)
    || additionalMintInProgress || additionalMintSubmissionLocked || Boolean(pendingDevnetAdditionalMint);
  if (!canPrepare && !devnetCreationInProgress) {
    setDevnetWalletStatus(
      "The selected Wallet Standard account is no longer available for Solana DevNet legacy transaction signing. Select it again after checking the network in your wallet.",
      "warning"
    );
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
    || pendingDevnetIssuance
    || additionalMintInProgress
    || additionalMintSubmissionLocked
    || pendingDevnetAdditionalMint;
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
  const { config, walletAddress, recipientAddress, supply, quote } = prepared;
  const text = (id, value) => { document.querySelector("#" + id).textContent = String(value); };
  text("review-network", "Solana DevNet · official genesis hash verified");
  text("review-identity", config.name + " (" + config.symbol + ")");
  text("review-decimals", config.decimals);
  text("review-supply", config.initialSupply + " " + config.symbol + " · " + supply.toString() + " base units");
  text("review-wallet", walletAddress);
  text("review-recipient", recipientAddress);
  text("review-metadata-uri", config.metadataUri || "None · on-chain name and symbol only");
  text("review-mint-authority", config.mintAuthorityPolicy === "revoke-after-initial-mint" ? "None · revoked in this transaction" : "Transaction signer · retained");
  text("review-freeze-authority", config.freezeAuthority === "creator" ? "Transaction signer · retained" : "None");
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
async function prepareDevnetToken() {
  const session = devnetWalletSession;
  if (!session || !devnetWalletClient || !devnetWalletRegistry?.isSessionCurrent(session)
    || !supportsLegacySolanaTransactions(session.wallet, session.account, "solana:devnet")
    || currentMode() !== "devnet" || !devnetIdentityVerified) return;
  restorePendingDevnetIssuance();
  restorePendingDevnetAdditionalMint();
  if (devnetCreationInProgress || additionalMintInProgress
    || devnetSubmissionLocked || pendingDevnetIssuance
    || additionalMintSubmissionLocked || pendingDevnetAdditionalMint) {
    devnetCreationStatus.dataset.tone = "warning";
    devnetCreationStatus.textContent = "A DevNet token transaction is awaiting reconciliation. Do not create another token or additional supply until the saved signature has been verified.";
    return;
  }
  if (!hasDevnetCrossTabLockSupport()) {
    devnetCreationStatus.dataset.tone = "error";
    devnetCreationStatus.textContent = "This browser does not support secure cross-tab transaction locking. Use an up-to-date browser with the Web Locks API before preparing or creating a token.";
    return;
  }
  if (!ensureDevnetRecoveryStorageAvailable()) {
    devnetCreationStatus.dataset.tone = "error";
    devnetCreationStatus.textContent = "This browser cannot safely store the public transaction recovery reference. Enable browser local storage before preparing or creating a token.";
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
  devnetCreationStatus.textContent = "Building the exact DevNet mint, metadata, recipient-account and authority instructions. Fetching account rent and the network fee. The selected Wallet Standard account is reused; no connection or signature prompt occurs during preparation.";
  try {
    const prepared = await prepareSolanaDevnetTokenCreation(session.client, configFromForm(), session.address);
    prepared.walletSession = session;
    const latestConfig = validateTokenConfiguration(configFromForm());
    if (sequence !== devnetPreparationSequence || currentMode() !== "devnet"
      || !devnetIdentityVerified || !latestConfig.ok
      || JSON.stringify(latestConfig.config) !== inputSnapshot
      || devnetWalletSession !== session
      || !devnetWalletRegistry?.isSessionCurrent(session)) {
      prepared.status = "invalidated";
      devnetCreationStatus.dataset.tone = "warning";
      devnetCreationStatus.textContent = "The selected network, wallet account or token settings changed during preparation. The quote was discarded; select the account and prepare again.";
      return;
    }
    preparedDevnetCreation = prepared;
    renderDevnetCreationReview(prepared);
    devnetCreationStatus.dataset.tone = prepared.quote.sufficientFunds ? "success" : "warning";
    devnetCreationStatus.textContent = prepared.quote.sufficientFunds
      ? "Transaction prepared. Review every token setting, the selected signer, available DevNet SOL and the live fee/rent breakdown. No wallet signature has been requested and nothing has been sent."
      : "The transaction is prepared, but the selected wallet does not have enough DevNet SOL to cover the quoted rent and network fee. Create token remains disabled. Add test SOL and prepare a fresh quote.";
  } catch (error) {
    devnetCreationStatus.dataset.tone = "error";
    devnetCreationStatus.textContent = "Could not prepare the DevNet transaction: " + (error instanceof Error ? error.message : "The transaction quote failed.") + " No transaction was signed or sent.";
  } finally {
    if (sequence === devnetPreparationSequence) renderDevnetIssuanceGate();
  }
}
async function createDevnetToken() {
  restorePendingDevnetIssuance();
  const prepared = preparedDevnetCreation;
  const session = prepared?.walletSession;
  if (!prepared || prepared.status !== "prepared" || currentMode() !== "devnet"
    || !devnetIdentityVerified || devnetCreationInProgress || devnetSubmissionLocked || pendingDevnetIssuance
    || additionalMintInProgress || additionalMintSubmissionLocked || pendingDevnetAdditionalMint
    || !session || session !== devnetWalletSession || !devnetWalletRegistry?.isSessionCurrent(session)) return;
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
  let sourceProjectId = activeLocalProjectId;
  if (sourceProjectId) {
    try {
      assertTokenStudioDeploymentCapacity(window.localStorage, sourceProjectId);
      const savedProject = saveTokenStudioProject(window.localStorage, {
        id: sourceProjectId,
        name: projectNameInput.value,
        snapshot: captureLocalSnapshot()
      });
      activeLocalProjectId = savedProject.id;
      projectNameInput.value = savedProject.name;
      sourceProjectId = savedProject.id;
      renderSavedProjects();
      saveStatus.textContent = "Saved the current Token Studio settings to “" + savedProject.name
        + "” before the transaction review was signed. The verified deployment will link to this exact draft.";
    } catch (projectSaveError) {
      devnetCreationStatus.dataset.tone = "error";
      devnetCreationStatus.textContent = "The current project could not be saved safely, so Token Studio did not request a wallet signature or submit a transaction: "
        + (projectSaveError instanceof Error ? projectSaveError.message : "browser storage is unavailable.");
      updateDevnetCreationButton();
      return;
    }
  }
  devnetCreationInProgress = true;
  renderAdditionalMintManagementGate();
  createDevnetTokenButton.disabled = true;
  prepareDevnetTokenButton.disabled = true;
  devnetCreationStatus.dataset.tone = "warning";
  devnetCreationStatus.textContent = "The selected Wallet Standard account will now be asked to sign the reviewed transaction. A public signature reference will be saved before RPC submission. Do not repeat the action while confirmation is in progress.";
  try {
    const result = await withExclusiveDevnetIssuanceLock(() => {
      if (sourceProjectId) assertTokenStudioDeploymentCapacity(window.localStorage, sourceProjectId);
      return executeSolanaDevnetTokenCreation(prepared, {
      onSigned: (record) => {
        const persisted = savePendingDevnetIssuance({
          version: 1,
          ...record,
          projectId: sourceProjectId
        });
        if (persisted) renderDevnetExplorerLinks(record.signature, record.mintAddress);
        return persisted;
      },
      isAuthorized: ({ requireRecoveryRecord = false } = {}) => {
        const sessionAuthorized = currentMode() === "devnet"
          && devnetIdentityVerified
          && devnetWalletSession === session
          && devnetWalletClient === session.client
          && preparedDevnetCreation === prepared
          && devnetWalletRegistry?.isSessionCurrent(session) === true
          && JSON.stringify(validateTokenConfiguration(configFromForm()).config) === JSON.stringify(prepared.config)
          && (prepared.config.mintAuthorityPolicy !== "revoke-after-initial-mint" || acknowledgeMintRevocation.checked)
          && session.client.payer?.address === prepared.walletAddress;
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
      });
    });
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
    } else if (result.status === "verified" && result.verification?.verified === true) {
      let assetReferenceSaved = false;
      let projectDeploymentLinked = false;
      let projectLinkFailed = false;
      let linkedProjectName = "";
      if (sourceProjectId) {
        try {
          const linkedProject = linkVerifiedDevnetDeployment(sourceProjectId, {
            signature: result.signature,
            mintAddress: result.mintAddress,
            finalizedSlot: result.finality.slot,
            config: prepared.config,
            walletAddress: prepared.walletAddress,
            recipientAddress: result.verification.recipientAddress,
            supplyBaseUnits: result.verification.mintSupply,
            metadataAddress: result.verification.metadataAddress,
            associatedTokenAddress: result.verification.mintSupply === "0"
              ? null
              : result.verification.associatedTokenAddress
          });
          linkedProjectName = linkedProject.name;
          projectDeploymentLinked = true;
        } catch (projectError) {
          projectLinkFailed = true;
          devnetSubmissionLocked = true;
          saveStatus.textContent = "The token was verified on-chain, but its deployment could not yet be linked to the saved project: "
            + (projectError instanceof Error ? projectError.message : "browser storage is unavailable.")
            + " The signed recovery reference has been retained so linking can be retried.";
        }
      }
      if (!projectLinkFailed) {
        try {
          saveVerifiedDevnetAssetReference(result.mintAddress, sourceProjectId);
          assetReferenceSaved = true;
        } catch (assetError) {
          assetInspectionStatus.dataset.tone = "warning";
          assetInspectionStatus.textContent = "The token was verified on-chain, but its local asset reference could not be saved: "
            + (assetError instanceof Error ? assetError.message : "browser storage is unavailable.");
        }
        clearPendingDevnetIssuance();
      } else {
        devnetRecoveryStatus.dataset.tone = "warning";
        devnetRecoveryStatus.textContent = "The transaction is finalized and verified, but the originating project link is not yet saved. The signed recovery reference has been retained; resolve the local project/storage issue and use Check previous transaction to retry.";
        renderDevnetPendingRecovery();
      }
      devnetCreationStatus.dataset.tone = "success";
      const assetMessage = assetReferenceSaved
        ? "Added to the local Token Asset Workspace; inspect again for fresh chain state."
        : projectLinkFailed
          ? "The project link is being retained for recovery before the secondary asset-list update."
          : "The verified mint remains available in the explorer result.";
      const projectMessage = projectDeploymentLinked
        ? " Linked to saved project “" + linkedProjectName + "”; this records the verified public reference, not a live chain cache."
        : sourceProjectId
          ? " The token was not yet linked to its originating local project; see the recovery status."
          : " No saved project was active, so no project link was created.";
      devnetCreationStatus.textContent = "Success: the Solana DevNet transaction is finalized and the mint, metadata, configured authorities, supply and recipient token account were read back and verified. Mint: "
        + result.mintAddress + " · " + assetMessage + projectMessage;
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
    renderAdditionalMintManagementGate();
    if (devnetSubmissionLocked) {
      prepareDevnetTokenButton.disabled = true;
      createDevnetTokenButton.disabled = true;
    } else {
      prepareDevnetTokenButton.disabled = !devnetWalletSession || !devnetWalletRegistry?.isSessionCurrent(devnetWalletSession)
        || !devnetIdentityVerified || currentMode() !== "devnet";
      updateDevnetCreationButton();
    }
    renderDevnetIssuanceGate();
    renderDevnetPendingRecovery();
  }
}
function renderDevnetWalletState() {
  renderAdditionalMintManagementGate();
  renderAdditionalMintRecovery();
  if (!devnetWalletRegistry || !devnetWalletPanel) return;
  const enabled = devnetIdentityVerified && currentMode() === "devnet";
  devnetWalletPanel.hidden = !enabled;
  const ownerContext = document.querySelector("#token-account-wallet-context");
  if (ownerContext) {
    if (accountSessionContext.authenticated && accountSessionContext.primaryIdentityWallet) {
      const owner = accountSessionContext.primaryIdentityWallet;
      ownerContext.textContent = "AstroCrown Account owner (immutable): " + owner.address
        + " · " + (owner.chainNamespace || "network not reported") + ":" + (owner.chainReference || "unknown")
        + ". This identifies the Account owner; it is not automatically the token transaction signer.";
    } else if (accountSessionContext.workspaceAvailable) {
      ownerContext.textContent = "No authenticated AstroCrown Account owner is present in this tab's workspace. You may still select a live wallet account, but Account owner identity has not been confirmed here.";
    } else {
      ownerContext.textContent = "No AstroCrown Account workspace is present in this tab. Wallet permissions are checked separately and are not inferred from saved metadata.";
    }
  }

  if (!enabled) return;

  if (devnetWalletSession && !devnetWalletRegistry.isSessionCurrent(devnetWalletSession)) {
    clearDevnetWalletSelection("The wallet account or network changed. Select the intended DevNet account again and prepare a fresh quote.");
  }



  const entries = devnetWalletRegistry.getWallets();
  devnetWalletList.replaceChildren();
  const selected = devnetWalletSession;
  devnetWalletConnected.hidden = !selected;
  if (selected) {
    devnetWalletName.textContent = selected.wallet.name;
    devnetWalletAddress.textContent = selected.address;
    devnetWalletDisconnect.disabled = false;
    setDevnetWalletStatus(
      "Selected for this token operation. This reuses the live Wallet Standard account already authorized for this website. No additional connection request or signature is made until you confirm token creation.",
      "success"
    );
    renderDevnetIssuanceGate();
    return;
  }

  devnetWalletDisconnect.disabled = true;
  let visibleWallets = 0;
  let incompatibleAccounts = 0;
  for (const entry of entries) {
    const liveAccounts = entry.accounts || [];
    const compatible = liveAccounts.filter((item) =>
      accountSupportsLegacySolanaTransactions(entry.wallet, item.walletAccount, "solana:devnet")
    );
    if (compatible.length > 0) {
      visibleWallets += 1;
      for (const item of compatible) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "button secondary";
        const ownerWallet = accountSessionContext.authenticated
          && accountSessionContext.primaryIdentityWallet?.chainNamespace === "solana"
          && accountSessionContext.primaryIdentityWallet.address === item.address;
        const ownerLabel = ownerWallet ? " · immutable Account owner wallet" : "";
        const priorSiteLabel = item.previouslyConnectedOnSite ? " · previously connected on this site" : "";
        button.textContent = "Use " + entry.name + " · " + shortenAddress(item.address) + ownerLabel + priorSiteLabel;
        button.addEventListener("click", () => selectDevnetWalletAccount(entry.wallet, item.walletAccount));
        devnetWalletList.append(button);
      }
    } else if (Array.isArray(entry.wallet.chains) && entry.wallet.chains.includes("solana:devnet")) {
      if (liveAccounts.length === 0) {
        visibleWallets += 1;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "button secondary";
        button.textContent = "Connect " + entry.name;
        button.addEventListener("click", () => connectDevnetWallet(entry.wallet));
        devnetWalletList.append(button);
      } else {
        incompatibleAccounts += liveAccounts.length;
      }
    }
  }

  if (visibleWallets === 0) {
    if (entries.length === 0) {
      setDevnetWalletStatus("No compatible Wallet Standard transaction-signing wallet is detected. Install or open a supported Solana wallet, then refresh this page. No connection prompt was opened.");
    } else if (incompatibleAccounts > 0) {
      setDevnetWalletStatus("A Solana wallet is detected, but no live account currently advertises Solana DevNet legacy transaction signing. Switch to DevNet inside the wallet, then return. Token Studio will not switch networks automatically.", "warning");
    } else {
      setDevnetWalletStatus("No detected wallet currently exposes Solana DevNet. Open a supported wallet and refresh Token Studio.");
    }
  } else {
    setDevnetWalletStatus("Choose an existing live wallet account above to reuse its current site permission. A new connection is requested only when you explicitly press Connect. The transaction-signature prompt is reserved for the final reviewed Create token action.");
  }
  renderDevnetIssuanceGate();
}

function selectDevnetWalletAccount(wallet, account) {
  if (!devnetWalletRegistry || !devnetIdentityVerified || currentMode() !== "devnet") return;
  try {
    const session = devnetWalletRegistry.createSignerSession(wallet, account, "solana:devnet");
    devnetWalletSession = session;
    devnetWalletClient = session.client;
    clearPreparedAdditionalMintReview("A Wallet Standard account was selected. Prepare a fresh management review if it is the current mint authority.");
    invalidatePreparedDevnetCreation("A Wallet Standard account was selected. Prepare and review the exact transaction before signing.");
    setDevnetWalletStatus(
      "Selected " + wallet.name + " · " + shortenAddress(session.address)
      + ". The existing website connection has been reused; no message or transaction signature was requested.",
      "success"
    );
    renderDevnetWalletState();
  } catch (error) {
    setDevnetWalletStatus("This account could not be selected: " + (error instanceof Error ? error.message : "The Wallet Standard signer could not be created."), "error");
  }
}

function clearDevnetWalletSelection(message = "Token Studio is no longer using a wallet account. The website-level wallet permission has not been disconnected or revoked.") {
  devnetWalletSequence += 1;
  devnetWalletSession = null;
  devnetWalletClient = null;
  clearPreparedAdditionalMintReview(message);
  invalidatePreparedDevnetCreation(message);
  devnetWalletConnected.hidden = true;
  renderAdditionalMintManagementGate();
  devnetWalletName.textContent = "—";
  devnetWalletAddress.textContent = "";
  devnetWalletDisconnect.disabled = true;
  setDevnetWalletStatus(message);
}

async function connectDevnetWallet(wallet) {
  if (!devnetWalletRegistry || !devnetIdentityVerified || currentMode() !== "devnet") return;
  const sequence = ++devnetWalletSequence;
  for (const button of devnetWalletList.querySelectorAll("button")) button.disabled = true;
  setDevnetWalletStatus("Waiting for " + wallet.name + " to approve the explicit website connection. This is not a transaction signature.");
  try {
    await devnetWalletRegistry.connect(wallet);
    if (sequence !== devnetWalletSequence || !devnetIdentityVerified || currentMode() !== "devnet") return;
    renderDevnetWalletState();
    setDevnetWalletStatus("Wallet connection is available. Choose the exact account from the updated list; no transaction has been signed.");
  } catch (error) {
    if (sequence !== devnetWalletSequence || !devnetIdentityVerified || currentMode() !== "devnet") return;
    renderDevnetWalletState();
    const message = error instanceof Error ? error.message : "The connection was not approved.";
    setDevnetWalletStatus("Wallet connection was not completed: " + message, "error");
  }
}

async function initializeSolanaWalletRegistry() {
  if (devnetWalletRegistry) return;
  try {
    devnetWalletRegistry = createSolanaWalletSessionRegistry({
      onError: () => setDevnetWalletStatus("A Wallet Standard provider event could not be processed. Refresh wallet detection before continuing.", "warning"),
    });
    devnetWalletRegistry.subscribe(renderDevnetWalletState);
    const accountContextPromise = readAccountSessionContext();
    await devnetWalletRegistry.start();
    accountSessionContext = await accountContextPromise;
    renderDevnetWalletState();
  } catch (error) {
    setDevnetWalletStatus("Wallet Standard discovery could not be initialized. No wallet connection was attempted. "
      + (error instanceof Error ? error.message : "The wallet session bridge is unavailable."), "error");
  }
}

function disposeDevnetWalletClient() {
  // Clear only Token Studio's local signer selection. Never call
  // standard:disconnect here: wallet permissions are shared with Account.
  clearDevnetWalletSelection();
}
function resetMainnetIdentityCheck() {
  mainnetCheckSequence += 1;
  mainnetCheckInProgress = false;
  mainnetIdentityVerified = false;
  mainnetVerifiedWorkspaceId = null;
  verifyMainnetButton.disabled = currentMode() !== "mainnet";
  mainnetNetworkStatus.dataset.tone = "neutral";
  mainnetNetworkStatus.textContent = currentMode() === "mainnet"
    ? "No Mainnet identity check has been run. Sign in to Account first; no network request runs automatically."
    : "Select Mainnet to enable the read-only identity check. No network request runs automatically.";
}
async function verifySelectedMainnet() {
  if (currentMode() !== "mainnet" || mainnetCheckInProgress) return;
  const sequence = ++mainnetCheckSequence;
  mainnetIdentityVerified = false;
  mainnetVerifiedWorkspaceId = null;
  clearAssetBalanceResult();
  inspectTokenBalanceButton.disabled = true;
  mainnetCheckInProgress = true;
  verifyMainnetButton.disabled = true;
  verifyMainnetButton.textContent = "Checking Mainnet identity…";
  mainnetNetworkStatus.dataset.tone = "neutral";
  mainnetNetworkStatus.textContent = "Confirming the current Account session before making one read-only request to AstroCrown's Mainnet gateway. No wallet or transaction action will be requested.";
  try {
    const workspaceId = readAccountWorkspaceId();
    if (!workspaceId) {
      throw new Error("An AstroCrown Account workspace is not available in this tab. Open Account and sign in; no provider request was sent.");
    }
    const accountContext = await readAccountSessionContextWithDeadline();
    if (sequence !== mainnetCheckSequence || currentMode() !== "mainnet") return;
    if (!accountContext.authenticated) {
      throw new Error("An authenticated AstroCrown Account session could not be confirmed. Open Account and sign in; no provider request was sent.");
    }
    if (readAccountWorkspaceId() !== workspaceId) {
      throw new Error("The active Account workspace changed during verification. Retry from the current workspace.");
    }
    const result = await verifySolanaMainnetEndpoint({ workspaceId });
    if (sequence !== mainnetCheckSequence || currentMode() !== "mainnet") return;
    mainnetIdentityVerified = result?.verified === true
      && result.network === "solana-mainnet-beta";
    if (!mainnetIdentityVerified) {
      throw new Error("The authenticated gateway did not verify the expected Solana Mainnet Beta identity.");
    }
    mainnetVerifiedWorkspaceId = workspaceId;
    mainnetNetworkStatus.dataset.tone = "success";
    mainnetNetworkStatus.textContent = "Verified: AstroCrown's authenticated gateway identifies as Solana Mainnet Beta. Read-only checks completed at "
      + new Date(result.checkedAt).toLocaleString()
      + ". Mainnet token issuance, signing and submission remain unavailable.";
  } catch (error) {
    if (sequence !== mainnetCheckSequence || currentMode() !== "mainnet") return;
    mainnetIdentityVerified = false;
    mainnetVerifiedWorkspaceId = null;
    mainnetNetworkStatus.dataset.tone = "error";
    mainnetNetworkStatus.textContent = "Mainnet identity check unavailable: "
      + (error instanceof Error ? error.message : "The authenticated gateway could not verify the cluster.")
      + " No wallet connection, signature or transaction was requested.";
  } finally {
    if (sequence === mainnetCheckSequence) {
      mainnetCheckInProgress = false;
      verifyMainnetButton.disabled = currentMode() !== "mainnet";
      verifyMainnetButton.textContent = "Verify Mainnet network identity";
    }
  }
}
function resetDevnetIdentityCheck() {
  devnetCheckSequence += 1;
  devnetCheckInProgress = false;
  devnetIdentityVerified = false;
  disposeDevnetWalletClient();
  verifyDevnetButton.disabled = currentMode() !== "devnet";
  devnetNetworkStatus.dataset.tone = "neutral";
  devnetNetworkStatus.textContent = currentMode() === "devnet"
    ? "No identity check has been run. Choose Verify DevNet network identity to perform one read-only request."
    : "Select DevNet to enable the identity check. No network request runs automatically.";
  renderDevnetWalletState();
}
async function verifySelectedDevnet() {
  if (currentMode() !== "devnet" || devnetCheckInProgress) return;
  devnetIdentityVerified = false;
  clearDevnetWalletSelection("Verifying Solana DevNet identity. Select a live wallet account again after the read-only check.");
  renderDevnetWalletState();
  const sequence = ++devnetCheckSequence;
  devnetCheckInProgress = true;
  verifyDevnetButton.disabled = true;
  verifyDevnetButton.textContent = "Checking DevNet identity…";
  devnetNetworkStatus.dataset.tone = "neutral";
  devnetNetworkStatus.textContent = "Checking the fixed Solana DevNet RPC endpoint using getGenesisHash. No wallet connection or transaction will be requested.";
  try {
    const result = await verifySolanaDevnetEndpoint();
    if (sequence !== devnetCheckSequence || currentMode() !== "devnet") return;
    devnetNetworkStatus.dataset.tone = "success";
    devnetNetworkStatus.textContent = "Verified: the endpoint identifies as Solana DevNet. Read-only check completed at "
      + new Date(result.checkedAt).toLocaleString() + ". You may now select an existing Wallet Standard account.";
    devnetIdentityVerified = true;
    renderDevnetPendingRecovery();
    renderDevnetWalletState();
  } catch (error) {
    if (sequence !== devnetCheckSequence || currentMode() !== "devnet") return;
    devnetNetworkStatus.dataset.tone = "error";
    devnetNetworkStatus.textContent = "DevNet identity check failed: "
      + (error instanceof Error ? error.message : "The endpoint could not be verified.")
      + " No wallet or transaction action was attempted.";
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
function setComposerView(view) {
  const showSource = view !== "plan";
  sourcePanel.hidden = !showSource;
  planPanel.hidden = showSource;
  sourceTab.setAttribute("aria-selected", String(showSource));
  planTab.setAttribute("aria-selected", String(!showSource));
}
function renderSourcePreview(input) {
  const preview = buildSolanaSourcePreview(input);
  const isProtectedPreview = input.network === "solana-mainnet-beta";
  sourcePanel.classList.toggle("is-protected", isProtectedPreview);
  sourceLinesElement.replaceChildren();
  const sourceChanged = previousSourceLines !== null
    && (previousSourceLines.length !== preview.lines.length
      || preview.lines.some((line, index) => previousSourceLines[index] !== line));
  sourceRevision.textContent = previousSourceLines === null
    ? "GENERATED PREVIEW"
    : sourceChanged ? "LIVE · SOURCE UPDATED" : "LIVE · NO SOURCE CHANGE";

  if (!preview.ok) {
    const empty = document.createElement("span");
    empty.className = "source-empty";
    empty.textContent = "Resolve the configuration issues to generate the source blueprint.";
    sourceLinesElement.append(empty);
    previousSourceLines = [];
    sourcePreviewStatus.textContent = "NOVA does not generate source from an invalid token configuration.";
    return;
  }

  for (const [index, value] of preview.lines.entries()) {
    const line = document.createElement("span");
    line.className = "source-line";
    if (previousSourceLines !== null && previousSourceLines[index] !== value) {
      line.classList.add("is-changing");
      line.style.setProperty("--line-delay", Math.min(index, 16) * 24 + "ms");
    }

    const number = document.createElement("span");
    number.className = "source-line-number";
    number.textContent = String(index + 1).padStart(2, "0");

    const text = document.createElement("span");
    text.className = "source-line-text";
    text.textContent = value;

    line.append(number, text);
    sourceLinesElement.append(line);
  }

  previousSourceLines = [...preview.lines];
  sourcePreviewStatus.textContent = isProtectedPreview
    ? "Mainnet source view is a configuration-only reference. No Mainnet transaction can be signed or submitted. Solana's deployed standard programs execute the described instructions."
    : preview.note;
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
    item.setAttribute("aria-label", chain.label + ": " + (selectable ? chain.statusLabel : chain.status === "research-required" ? "research required" : "candidate, not qualified"));
    const name = document.createElement("strong");
    name.textContent = chain.label;
    const status = document.createElement("span");
    status.className = "chain-status";
    status.textContent = selectable ? chain.statusLabel : chain.status === "research-required" ? "RESEARCH REQUIRED" : "CANDIDATE · NOT QUALIFIED";
    item.append(name, status);
    container.append(item);
  };
  getSelectableChains().forEach((chain) => addChain(chain, true));
  getCandidateChains().forEach((chain) => addChain(chain, false));
}
function renderModeAndChain() {
  const mode = currentMode();
  const networkLabel = selectedModeNetworkLabel(mode);
  mainnetNetworkCheck.hidden = mode !== "mainnet";
  verifyMainnetButton.disabled = mode !== "mainnet" || mainnetCheckInProgress;
  document.querySelector("#header-mode").textContent = mode === "devnet"
    ? "DEVNET MODE · GATED TOKEN ISSUANCE"
    : mode.toUpperCase() + " MODE · CONFIGURATION ONLY";
  document.querySelector("#selected-network-label").textContent = networkLabel;
  document.querySelector("#viewer-network-label").textContent = networkLabel + " · instruction plan";
  document.querySelector("#source-network-label").textContent = networkLabel + " · source blueprint";
  document.querySelector("#mode-explanation").textContent = mode === "mainnet"
    ? "A Mainnet identity check is a separate, explicit read-only action through AstroCrown’s authenticated gateway after Account sign-in. It does not authorize or perform a Mainnet transaction."
    : mode === "testnet"
      ? "Testnet is a separate configuration target. Token issuance remains unavailable until its own identity, wallet, fee, transaction and recovery path is qualified."
      : "DevNet is the only live issuance environment currently enabled. Verify the official cluster, select a compatible wallet, review the exact quote and explicitly confirm token creation. The wallet requests a transaction signature only for that final action.";
  document.querySelector("#deployment-mode-title").textContent = mode === "devnet"
    ? "DevNet token creation"
    : mode[0].toUpperCase() + mode.slice(1) + " deployment";
  document.querySelector("#deployment-mode-copy").textContent = mode === "mainnet"
    ? "Mainnet token issuance remains disabled. The optional identity check only reads the cluster genesis hash through the authenticated Worker gateway; it does not connect a wallet, sign, submit or enable a token transaction."
    : mode === "testnet"
      ? "Testnet remains configuration-only. It does not create or convert a Mainnet token; a dedicated Testnet adapter and independent qualification are still required."
      : "Solana DevNet supports gated Classic SPL fungible-token creation with Metaplex metadata. It requires explicit cluster verification, one compatible wallet connection, an exact live fee/rent/balance review and a final Create token confirmation. The wallet's transaction-signature prompt appears only after that final confirmation. DevNet assets have no real-world value.";
  const capabilityLabel = mode === "devnet"
    ? "DevNet · gated Classic SPL issuance and conditional additional minting"
    : mode === "testnet"
      ? "Testnet · configuration only"
      : "Mainnet · read-only gateway pending private provider qualification";
  document.querySelector("#selected-chain-label").textContent = "Solana · " + capabilityLabel;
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
  const selections = selectedFeatures();
  const quote = buildFeatureQuote({
    optionalSelections:selections,
    servicePriceBook:VERIFIED_SERVICE_PRICE_BOOK
  });
  domainConfig.hidden = selections["logo-hosting"] !== true;
  for (const input of featureInputs) {
    const row = quote.rows.find((item) => item.id === input.dataset.feature);
    const badge = input.closest(".feature-choice").querySelector(".feature-price");
    if (!row?.selected) badge.textContent = "NOT SELECTED";
    else if (row.priced) badge.textContent = row.amount + " " + row.currency;
    else badge.textContent = row.cadence === "annual" ? "ANNUAL · PRICE PENDING" : "PRICE PENDING";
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
    if (item.group === "optional" && !item.selected) continue;
    const value = item.priced ? item.amount + " " + item.currency : "Price pending";
    const cadenceLabel = item.cadence === "annual" ? " · annual service" : " · one-time service";
    const detail = item.priced
      ? "AstroCrown fixed service price · effective " + item.quotedAt + " · review by " + item.expiresAt
      : item.reason;
    appendLine(item.label + cadenceLabel, value, !item.priced, detail);
  }
  for (const cadence of ["once", "annual"]) {
    const totals = quote.totals.filter((item) => item.cadence === cadence);
    const title = cadence === "once" ? "One-time service total" : "Annual service total";
    if (!totals.length) {
      const selectedInCadence = quote.rows.some((item) => item.selected && item.cadence === cadence);
      appendLine(title, selectedInCadence ? "Price pending" : "No feature selected", selectedInCadence);
      continue;
    }
    for (const total of totals) appendLine(title + " · " + total.currency, total.amount + " " + total.currency);
  }
  appendLine("Price readiness", quote.complete
    ? "All selected AstroCrown service prices configured · checkout unavailable in this preview"
    : quote.missing.length + " required/selected service price(s) pending", !quote.complete);
  const note = document.createElement("p");
  note.className = "candidate-note";
  note.textContent = "These are fixed AstroCrown service prices, not provider-cost line items. AstroCrown receives your payment first and then completes procurement and setup. For Logo Hosting, one eligible standard domain registration is included in that service price. Provider selection and fallback are handled internally, and only one hosting service is purchased. Blockchain rent and network fees are shown separately in the wallet transaction review and paid directly by your wallet.";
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
      ? "Configuration valid · DevNet issuance is available after identity verification, wallet selection, exact transaction review and explicit confirmation"
      : "Configuration valid · local configuration preview only · no transaction created", "success");
  } else {
    renderPlan({ok:false});
    rawSupply.textContent = "—";
    progress.value = 0;
    progressLabel.textContent = "Resolve validation issues to continue";
    updateStatus("Configuration requires attention", "warning");
  }
  renderSourcePreview(input);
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
  setComposerView("plan");
  clearPlayback();
  if (activeStep >= currentPlan.steps.length - 1) highlightStep(-1);
  composeButton.textContent = "Pause composition";
  composeButton.setAttribute("aria-pressed", "true");
  advanceStep();
  if (activeStep < currentPlan.steps.length - 1) playbackTimer = window.setInterval(advanceStep, 1050);
}
const GUIDED_STEP_DETAILS = [
  { title:"Network and purpose", description:"Choose the blockchain environment and record the intended use for this project." },
  { title:"Wallet session", description:"Wallet access is optional while you configure. You may open the shared Wallet dialog or continue without connecting." },
  { title:"Token identity and supply", description:"Define the token name, symbol, decimals and initial supply. These values are validated before you move on." },
  { title:"Token behaviour and authorities", description:"Choose which powers remain after deployment. Review irreversible changes before signing." },
  { title:"Artwork, metadata and services", description:"Review metadata compatibility and choose optional artwork or service features. Nothing is purchased by selecting an option." },
  { title:"Review and create", description:"Inspect the chain-specific plan, wallet roles, network status and exact transaction costs before any signing action." }
];
function canAdvanceGuidedStep(step) {
  if (step === 2 && initialRecipientToggle.checked
    && !isValidSolanaPublicKey(initialRecipientAddressInput.value.trim())) {
    guidedStepFeedback.textContent = "Enter a valid 32-byte Solana public address, or turn off the separate-recipient option to use the transaction signer.";
    initialRecipientAddressInput.focus();
    return false;
  }
  if (step === 1 && !modeInputs.some((input) => input.checked)) {
    guidedStepFeedback.textContent = "Choose a blockchain environment before continuing.";
    return false;
  }
  if ([3, 4, 5].includes(step)) {
    const config = { ...configFromForm(), metadataUri: step === 5 ? fields.metadataUri.value.trim() : "" };
    const validation = validateTokenConfiguration(config);
    if (!validation.ok) {
      render();
      guidedStepFeedback.textContent = "Resolve the configuration issues shown below before continuing.";
      errorList.setAttribute("tabindex", "-1");
      errorList.focus();
      return false;
    }
  }
  return true;
}
function setGuidedStep(step, focusPanel = false) {
  if (!Number.isInteger(step) || step < 1 || step > GUIDED_STEP_DETAILS.length) return;
  guidedCurrentStep = step;
  guidedFlow.dataset.currentStep = String(step);
  guidedStepPanels.forEach((panel) => {
    panel.hidden = Number(panel.dataset.guidedStepPanel) !== step;
  });
  guidedNavButtons.forEach((button) => {
    const buttonStep = Number(button.dataset.guidedNavStep);
    button.disabled = buttonStep > step;
    button.dataset.state = buttonStep < step ? "complete" : buttonStep === step ? "active" : "pending";
    if (buttonStep === step) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  const details = GUIDED_STEP_DETAILS[step - 1];
  guidedStepNumber.textContent = "Step " + step + " of " + GUIDED_STEP_DETAILS.length + " · " + details.title;
  const modeLabel = currentMode().charAt(0).toUpperCase() + currentMode().slice(1);
  guidedNetworkSummary.textContent = "Solana · " + modeLabel;
  guidedStepDescription.textContent = details.description;
  guidedStepProgress.value = step;
  guidedPreviousButton.disabled = step === 1;
  guidedNextButton.hidden = step === GUIDED_STEP_DETAILS.length;
  guidedNextButton.textContent = step === 5 ? "Review token" : "Continue";
  const workspace = document.querySelector("#guided-workspace");
  if (workspace) {
    workspace.hidden = ![3, 4, 6].includes(step);
    workspace.classList.toggle("guided-single-column", step !== 6);
  }
  const configurationCard = document.querySelector("#configuration-card");
  if (configurationCard) configurationCard.hidden = ![3, 4].includes(step);
  if (focusPanel) {
    const panel = guidedStepPanels.find((item) => Number(item.dataset.guidedStepPanel) === step);
    const heading = panel?.querySelector("h2, h3");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll:true });
      heading.scrollIntoView({ block:"start" });
    }
  }
}
function moveGuidedStep(targetStep) {
  if (targetStep < guidedCurrentStep) {
    setGuidedStep(targetStep, true);
    return;
  }
  if (targetStep !== guidedCurrentStep + 1 || !canAdvanceGuidedStep(guidedCurrentStep)) return;
  setGuidedStep(targetStep, true);
  guidedStepFeedback.textContent = targetStep === 2
    ? "You may open the shared Wallet dialog now, or continue without a connection. No signer is selected for a token transaction yet."
    : "Continue when you have reviewed this step. Going back never clears your entries.";
}

function captureLocalSnapshot() {
  return {
    version:5,
    savedAt:new Date().toISOString(),
    mode:currentMode(),
    purpose:tokenPurposeInput.value,
    chain:"solana",
    token:configFromForm(),
    declaredPrice:declaredPriceToggle.checked ? { amount:declaredPriceInput.value, currency:declaredCurrency.value } : null,
    optionalFeatures:selectedFeatures(),
    preferredDomain:preferredDomainInput.value.trim(),
    mediaSelections:{
      logoFormat:logoFormatInput.value,
      animationFormat:animationFormatInput.value
    }
  };
}
function applyLocalSnapshot(snapshot, statusMessage) {
  if (!snapshot || ![1,2,3,4,5].includes(snapshot.version) || snapshot.chain !== "solana") {
    throw new Error("This local project uses an unsupported configuration format.");
  }
  if (OPERATING_MODES.some((item) => item.id === snapshot.mode)) {
    modeInputs.forEach((input) => { input.checked = input.value === snapshot.mode; });
  }
  tokenPurposeInput.value = typeof snapshot.purpose === "string" ? snapshot.purpose : "";
  const token = snapshot.token ?? {};
  for (const key of ["name","symbol","initialSupply","mintAuthorityPolicy","freezeAuthority","metadataUri"]) {
    if (typeof token[key] === "string" && fields[key]) fields[key].value = token[key];
  }
  initialRecipientAddressInput.value = typeof token.initialRecipientAddress === "string" ? token.initialRecipientAddress : "";
  initialRecipientToggle.checked = Boolean(initialRecipientAddressInput.value);
  initialRecipientAddressInput.disabled = !initialRecipientToggle.checked;
  initialRecipientField.hidden = !initialRecipientToggle.checked;
  if (Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 9) fields.decimals.value = String(token.decimals);
  declaredPriceToggle.checked = Boolean(snapshot.declaredPrice);
  declaredPriceInput.disabled = !declaredPriceToggle.checked;
  declaredCurrency.disabled = !declaredPriceToggle.checked;
  if (snapshot.declaredPrice && typeof snapshot.declaredPrice.amount === "string" && ["USDT","USDC","SOL"].includes(snapshot.declaredPrice.currency)) {
    declaredPriceInput.value = snapshot.declaredPrice.amount;
    declaredCurrency.value = snapshot.declaredPrice.currency;
  }
  for (const input of featureInputs) input.checked = snapshot.optionalFeatures?.[input.dataset.feature] === true;
  if (typeof snapshot.preferredDomain === "string") preferredDomainInput.value = snapshot.preferredDomain;
  if (typeof snapshot.mediaSelections?.logoFormat === "string") logoFormatInput.value = snapshot.mediaSelections.logoFormat;
  if (typeof snapshot.mediaSelections?.animationFormat === "string") animationFormatInput.value = snapshot.mediaSelections.animationFormat;
  resetMainnetIdentityCheck();
  resetDevnetIdentityCheck();
  clearAssetInspectionResult();
  assetInspectionStatus.dataset.tone = "neutral";
  assetInspectionStatus.textContent = "A local project was opened. Inspect a mint again to confirm fresh chain state for the selected network.";
  assetBalanceStatus.dataset.tone = "neutral";
  assetBalanceStatus.textContent = "A local project was opened. Re-verify network identity and inspect a mint before checking an owner balance.";
  invalidatePreparedDevnetCreation("A local project was opened. Review the configuration and prepare a fresh transaction before signing.");
  render();
  renderDevnetWalletState();
  setGuidedStep(3);
  saveStatus.textContent = statusMessage;
}
function updateProjectSelectionControls() {
  let selectedProject = null;
  try {
    selectedProject = getTokenStudioProject(window.localStorage, savedProjectsSelect.value);
  } catch {
    // renderSavedProjects reports storage errors; keep destructive actions disabled here.
  }
  const hasSelection = Boolean(selectedProject);
  openProjectButton.disabled = !hasSelection;
  deleteProjectButton.disabled = !hasSelection;
  duplicateProjectButton.disabled = !hasSelection;
  archiveProjectButton.disabled = !hasSelection;
  exportProjectButton.disabled = !hasSelection;
  archiveProjectButton.textContent = selectedProject?.archivedAt ? "Restore selected" : "Archive selected";
}
function renderSavedProjects(preferredSelectionId = savedProjectsSelect.value) {
  let projects;
  try {
    projects = listTokenStudioProjects(window.localStorage);
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "Saved local projects could not be read.";
    openProjectButton.disabled = true;
    deleteProjectButton.disabled = true;
    duplicateProjectButton.disabled = true;
    archiveProjectButton.disabled = true;
    exportProjectButton.disabled = true;
    return;
  }
  if (activeLocalProjectId && !projects.some((project) => project.id === activeLocalProjectId)) {
    activeLocalProjectId = null;
    projectNameInput.value = "";
  }
  savedProjectsSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = projects.length ? "Select a saved project" : "No saved projects in this browser";
  savedProjectsSelect.append(placeholder);
  for (const project of projects) {
    const option = document.createElement("option");
    option.value = project.id;
    const deploymentSummary = project.deploymentCount
      ? " · " + project.deploymentCount + " DevNet deployment reference" + (project.deploymentCount === 1 ? "" : "s")
      : "";
    option.textContent = (project.archivedAt ? "Archived · " : "") + project.name + deploymentSummary
      + " · " + new Date(project.updatedAt).toLocaleString();
    savedProjectsSelect.append(option);
  }
  savedProjectsSelect.value = projects.some((project) => project.id === preferredSelectionId)
    ? preferredSelectionId
    : "";
  updateProjectSelectionControls();
  renderSavedTokenAssets();
}
function renderProjectLinkedAssets() {
  projectLinkedAssetsList.replaceChildren();
  if (!activeLocalProjectId) {
    projectLinkedAssetsNote.textContent = "Open or save a local project to view its linked asset references.";
    return;
  }

  let project = null;
  let assets = [];
  try {
    project = getTokenStudioProject(window.localStorage, activeLocalProjectId);
    assets = listTokenStudioAssets(window.localStorage)
      .filter((asset) => asset.projectId === activeLocalProjectId);
  } catch (error) {
    projectLinkedAssetsNote.textContent = error instanceof Error
      ? error.message
      : "Linked local asset references could not be read.";
    return;
  }
  if (!project) {
    projectLinkedAssetsNote.textContent = "The active local project no longer exists. Open another saved project to view its linked asset references.";
    return;
  }
  if (assets.length === 0) {
    projectLinkedAssetsNote.textContent = "No asset references are linked to “" + project.name
      + "” yet. Save or inspect a public mint, then use Link to active project in the Asset Workspace.";
    return;
  }

  projectLinkedAssetsNote.textContent = assets.length + " local Asset Workspace reference"
    + (assets.length === 1 ? " is" : "s are") + " linked to “" + project.name
    + "”. This is organizational metadata only; it does not establish ownership or management authority.";
  for (const asset of assets) {
    const row = document.createElement("div");
    row.className = "project-linked-asset";
    const detail = document.createElement("div");
    detail.className = "project-linked-asset-main";
    const title = document.createElement("strong");
    title.textContent = asset.network === "solana-mainnet-beta" ? "Solana Mainnet Beta" : "Solana DevNet";
    const address = document.createElement("code");
    address.textContent = asset.mintAddress;
    const provenance = document.createElement("small");
    provenance.textContent = asset.origin === "created-here"
      ? "Local creation marker · not proof of creation or ownership"
      : "External token reference · no ownership or authority implied";
    detail.append(title, address, provenance);

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "button secondary";
    openButton.textContent = "Open in Asset Workspace";
    openButton.addEventListener("click", () => {
      try {
        const current = listTokenStudioAssets(window.localStorage)
          .find((item) => item.id === asset.id);
        if (!current || current.projectId !== activeLocalProjectId) {
          renderProjectLinkedAssets();
          throw new Error("This asset reference is no longer linked to the active project. Refresh the workspace.");
        }
        savedTokenAssetsSelect.value = current.id;
        savedTokenAssetsSelect.dispatchEvent(new Event("change", { bubbles: true }));
        loadSelectedTokenAsset();
        const assetWorkspace = document.querySelector("#token-assets-workspace");
        assetWorkspace.open = true;
        assetWorkspace.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } catch (error) {
        saveStatus.textContent = error instanceof Error
          ? error.message
          : "The selected linked asset reference could not be opened.";
      }
    });
    row.append(detail, openButton);
    projectLinkedAssetsList.append(row);
  }
}
function currentInspectedAsset() {
  return currentMode() === "mainnet" ? inspectedMainnetAsset : inspectedDevnetAsset;
}
function renderSavedTokenAssets() {
  let assets;
  try {
    assets = listTokenStudioAssets(window.localStorage);
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error
      ? error.message
      : "The local token asset references could not be read.";
    assets = [];
  }
  const previous = savedTokenAssetsSelect.value;
  savedTokenAssetsSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = assets.length
    ? "Select a saved Solana mint reference"
    : "No saved token references in this browser";
  savedTokenAssetsSelect.append(placeholder);
  for (const asset of assets) {
    const option = document.createElement("option");
    option.value = asset.id;
    const networkLabel = asset.network === "solana-mainnet-beta"
      ? "Solana Mainnet Beta"
      : "Solana DevNet";
    const originLabel = asset.origin === "created-here" ? "Local creation marker" : "External token";
    let linkedProject = null;
    if (asset.projectId) {
      try {
        linkedProject = getTokenStudioProject(window.localStorage, asset.projectId);
      } catch {
        linkedProject = null;
      }
    }
    const projectLabel = asset.projectId
      ? " · Project: " + (linkedProject ? linkedProject.name : "missing local project")
      : "";
    option.textContent = asset.mintAddress.slice(0, 8) + "…" + asset.mintAddress.slice(-8)
      + " · " + networkLabel + " · " + originLabel + projectLabel;
    savedTokenAssetsSelect.append(option);
  }
  if (assets.some((asset) => asset.id === previous)) savedTokenAssetsSelect.value = previous;
  const hasSelection = Boolean(savedTokenAssetsSelect.value);
  openTokenAssetButton.disabled = !hasSelection;
  deleteTokenAssetButton.disabled = !hasSelection;
  exportTokenAssetsButton.disabled = assets.length === 0;
  const inspected = currentInspectedAsset();
  saveTokenAssetButton.disabled = inspected?.status !== "verified"
    || assets.some((asset) =>
      asset.network === inspected.network && asset.mintAddress === inspected.mintAddress
    );
  updateTokenAssetProjectControls();
  renderProjectLinkedAssets();
}
function updateTokenAssetProjectControls() {
  let asset = null;
  let activeProject = null;
  try {
    asset = listTokenStudioAssets(window.localStorage)
      .find((item) => item.id === savedTokenAssetsSelect.value) ?? null;
  } catch {
    asset = null;
  }
  try {
    activeProject = activeLocalProjectId
      ? getTokenStudioProject(window.localStorage, activeLocalProjectId)
      : null;
  } catch {
    activeProject = null;
  }
  const canLink = Boolean(asset && activeProject && !activeProject.archivedAt);
  linkTokenAssetProjectButton.disabled = !canLink || asset.projectId === activeProject?.id;
  linkTokenAssetProjectButton.textContent = asset?.projectId && asset.projectId !== activeProject?.id
    ? "Move to active project"
    : "Link to active project";
  unlinkTokenAssetProjectButton.disabled = !asset?.projectId;
}
function setAssetInspectionText(id, value) {
  const element = document.querySelector("#" + id);
  if (element) element.textContent = value === null || value === undefined || value === "" ? "Not available" : String(value);
}
function clearAssetBalanceResult() {
  assetBalanceInspectionSequence += 1;
  if (assetBalanceController) {
    assetBalanceController.abort();
    assetBalanceController = null;
  }
  inspectedDevnetBalance = null;
  inspectedMainnetBalance = null;
  assetBalanceResult.hidden = true;
  assetBalanceAccounts.replaceChildren();
  assetOwnerExplorerLink.hidden = true;
  const asset = currentInspectedAsset();
  inspectTokenBalanceButton.disabled = asset?.status !== "verified"
    || (asset.network === "solana-mainnet-beta" && !mainnetIdentityVerified);
}
function renderAssetBalanceResult(result) {
  setAssetInspectionText("asset-balance-owner", result.ownerAddress);
  setAssetInspectionText("asset-balance-mint", result.mintAddress);
  setAssetInspectionText("asset-balance-total", result.balance + " (base units: " + result.balanceBaseUnits + ")");
  setAssetInspectionText("asset-balance-account-count", result.tokenAccountCount);
  setAssetInspectionText("asset-balance-frozen-count", result.frozenAccountCount);
  setAssetInspectionText("asset-balance-slot", result.slot);
  setAssetInspectionText("asset-balance-checked-at", new Date(result.checkedAt).toLocaleString());
  assetBalanceAccounts.replaceChildren();
  if (result.tokenAccounts.length === 0) {
    const empty = document.createElement("p");
    empty.className = "candidate-note";
    empty.textContent = "No Classic SPL token account exists for this owner and mint at the finalized read slot.";
    assetBalanceAccounts.append(empty);
  } else {
    for (const account of result.tokenAccounts) {
      const row = document.createElement("div");
      row.className = "asset-balance-account";
      const address = document.createElement("code");
      address.textContent = account.address;
      const amount = document.createElement("strong");
      amount.textContent = account.amount + " tokens";
      const state = document.createElement("span");
      state.textContent = account.state === "frozen" ? "Frozen account" : "Initialized account";
      row.append(address, amount, state);
      assetBalanceAccounts.append(row);
    }
  }
  assetOwnerExplorerLink.href = result.explorerUrl;
  assetOwnerExplorerLink.hidden = false;
  assetBalanceResult.hidden = false;
  if (result.network === "solana-mainnet-beta") inspectedMainnetBalance = result;
  else inspectedDevnetBalance = result;
  assetBalanceStatus.dataset.tone = result.status === "zero-balance" ? "neutral" : "success";
  assetBalanceStatus.textContent = result.status === "zero-balance"
    ? "Verified finalized state: this address has zero of the selected token. Token accounts found: " + result.tokenAccountCount + "."
    : "Verified finalized state: " + result.tokenAccountCount + " token account(s), including " + result.frozenAccountCount + " frozen account(s), at slot " + result.slot + ". Frozen balances are included in the total and are not transferable while frozen.";
}
async function inspectTokenOwnerBalance() {
  const owner = assetOwnerAddressInput.value.trim();
  const mode = currentMode();
  const asset = currentInspectedAsset();
  clearAssetBalanceResult();
  if ((mode !== "devnet" && mode !== "mainnet") ||
      asset?.status !== "verified" ||
      asset.network !== (mode === "mainnet" ? "solana-mainnet-beta" : "solana-devnet")) {
    assetBalanceStatus.dataset.tone = "warning";
    assetBalanceStatus.textContent = mode === "mainnet"
      ? "Inspect and verify a Classic SPL mint on Solana Mainnet Beta before checking an owner's balance. No balance request was made."
      : "Inspect a supported Classic SPL mint on Solana DevNet before checking an owner's balance. No balance request was made.";
    return;
  }
  if (mode === "mainnet" && !mainnetIdentityVerified) {
    assetBalanceStatus.dataset.tone = "warning";
    assetBalanceStatus.textContent = "Verify Solana Mainnet Beta identity before checking an owner's balance. No balance request was made.";
    return;
  }
  if (!isValidSolanaPublicKey(owner)) {
    assetBalanceStatus.dataset.tone = "warning";
    assetBalanceStatus.textContent = "Enter a valid 32-byte Solana owner address in Base58.";
    assetOwnerAddressInput.focus();
    return;
  }

  const sequence = ++assetBalanceInspectionSequence;
  const controller = mode === "mainnet" ? new AbortController() : null;
  assetBalanceController = controller;
  inspectTokenBalanceButton.disabled = true;
  assetBalanceStatus.dataset.tone = "neutral";
  assetBalanceStatus.textContent = mode === "mainnet"
    ? "Confirming the current Account session, then checking this public Mainnet address for the selected mint at finalized commitment. No wallet connection or signature is requested."
    : "Checking this public DevNet address for the selected mint at finalized commitment. No wallet connection or signature is requested.";

  try {
    let result;
    let mainnetWorkspaceId = null;
    if (mode === "devnet") {
      result = await inspectSolanaDevnetOwnerTokenBalance(owner, asset);
    } else {
      mainnetWorkspaceId = readAccountWorkspaceId();
      if (!mainnetWorkspaceId) {
        throw new Error("An AstroCrown Account workspace is not available in this tab. Open Account and sign in; no Mainnet balance request was sent.");
      }
      const accountContext = await readAccountSessionContextWithDeadline();
      if (sequence !== assetBalanceInspectionSequence || currentMode() !== mode) return;
      if (!accountContext.authenticated) {
        throw new Error("An authenticated AstroCrown Account session could not be confirmed. Open Account and sign in; no Mainnet balance request was sent.");
      }
      if (!mainnetIdentityVerified || mainnetVerifiedWorkspaceId !== mainnetWorkspaceId
          || readAccountWorkspaceId() !== mainnetWorkspaceId) {
        throw new Error("The Mainnet identity or active Account workspace changed. Verify identity again before checking a balance.");
      }
      result = await inspectSolanaMainnetOwnerTokenBalance(owner, asset, {
        workspaceId: mainnetWorkspaceId,
        signal: controller.signal
      });
      if (sequence !== assetBalanceInspectionSequence || currentMode() !== mode) return;

      // Re-check the signed-in Account state after the read, not just the public
      // workspace hint. A result is discarded if the user signed out or changed
      // workspaces while the provider request was in flight.
      const refreshedAccountContext = await readAccountSessionContextWithDeadline();
      if (sequence !== assetBalanceInspectionSequence || currentMode() !== mode) return;
      if (!refreshedAccountContext.authenticated ||
          readAccountWorkspaceId() !== mainnetWorkspaceId ||
          !mainnetIdentityVerified ||
          mainnetVerifiedWorkspaceId !== mainnetWorkspaceId) {
        throw new Error("The Account session, workspace or Mainnet identity changed during the balance read. The result was discarded.");
      }
    }
    if (sequence !== assetBalanceInspectionSequence ||
        currentInspectedAsset() !== asset ||
        currentMode() !== mode ||
        assetOwnerAddressInput.value.trim() !== owner) return;
    renderAssetBalanceResult(result);
  } catch (error) {
    if (sequence !== assetBalanceInspectionSequence) return;
    assetBalanceStatus.dataset.tone = "error";
    assetBalanceStatus.textContent = error instanceof Error
      ? error.message
      : "The finalized token balance could not be verified. No partial or cached balance is displayed.";
  } finally {
    if (sequence === assetBalanceInspectionSequence) {
      assetBalanceController = null;
      const currentAsset = currentInspectedAsset();
      inspectTokenBalanceButton.disabled = currentAsset?.status !== "verified"
        || (currentMode() === "mainnet" && !mainnetIdentityVerified);
    }
  }
}

function clearPreparedAdditionalMintReview(message = "Mint details or wallet state changed. Prepare and review a fresh additional-mint transaction.") {
  additionalMintPreparationSequence += 1;
  preparedDevnetAdditionalMint = null;
  additionalMintReview.hidden = true;
  confirmAdditionalMintButton.disabled = true;
  if (message) {
    additionalMintStatus.dataset.tone = "neutral";
    additionalMintStatus.textContent = message;
  }
  renderAdditionalMintManagementGate();
}
function renderAdditionalMintManagementGate() {
  const asset = inspectedDevnetAsset;
  const provenance = asset?.status === "verified" ? getTokenAssetProvenance(asset) : null;
  const externalAsset = provenance?.origin !== "created-here";
  const session = devnetWalletSession;
  const sessionCurrent = Boolean(session
    && devnetWalletClient === session.client
    && devnetWalletRegistry?.isSessionCurrent(session)
    && currentMode() === "devnet"
    && devnetIdentityVerified);
  const pendingWrite = devnetSubmissionLocked || Boolean(pendingDevnetIssuance)
    || additionalMintSubmissionLocked || Boolean(pendingDevnetAdditionalMint);
  additionalMintPanel.hidden = asset?.status !== "verified";
  const hasAuthority = Boolean(asset?.status === "verified" && asset.mintAuthority
    && sessionCurrent && asset.mintAuthority === session.address);
  const busy = devnetCreationInProgress || additionalMintInProgress;
  additionalMintAmountInput.disabled = !hasAuthority || pendingWrite || busy;
  additionalMintRecipientInput.disabled = !hasAuthority || pendingWrite || busy;
  prepareAdditionalMintButton.disabled = !hasAuthority || pendingWrite || busy
    || !additionalMintAmountInput.value.trim();
  if (asset?.status !== "verified") {
    additionalMintEligibility.dataset.tone = "neutral";
    additionalMintEligibility.textContent = "Inspect and verify a Classic SPL mint on Solana DevNet before checking management authority.";
  } else if (currentMode() !== "devnet" || !devnetIdentityVerified) {
    additionalMintEligibility.dataset.tone = "warning";
    additionalMintEligibility.textContent = "Verify the fixed Solana DevNet network identity before managing this mint.";
  } else if (pendingWrite) {
    additionalMintEligibility.dataset.tone = "warning";
    additionalMintEligibility.textContent = "Another DevNet token write is awaiting reconciliation. Additional minting is blocked until it is resolved.";
  } else if (busy) {
    additionalMintEligibility.dataset.tone = "neutral";
    additionalMintEligibility.textContent = "A DevNet token operation is in progress. No second write can be prepared.";
  } else if (!sessionCurrent) {
    additionalMintEligibility.dataset.tone = "neutral";
    additionalMintEligibility.textContent = externalAsset
      ? "External token reference: select a live Wallet Standard DevNet account to check whether it currently controls this mint authority. The reference itself grants no permission."
      : "Select a live Wallet Standard DevNet account using the site's shared Wallet control. No wallet connection is requested automatically.";
  } else if (!asset.mintAuthority) {
    additionalMintEligibility.dataset.tone = "warning";
    additionalMintEligibility.textContent = "This mint's authority has been revoked. Additional supply cannot be minted.";
  } else if (asset.mintAuthority !== session.address) {
    additionalMintEligibility.dataset.tone = "warning";
    additionalMintEligibility.textContent = externalAsset
      ? "External token remains read-only for this signer. The current finalized mint state names a different authority; only that authority wallet can enable this operation."
      : "The selected signer is not the mint's current authority. Select the wallet shown as mint authority to enable this action.";
  } else {
    additionalMintEligibility.dataset.tone = "success";
    additionalMintEligibility.textContent = externalAsset
      ? "External token: the selected live signer matches the current mint authority from this finalized read. This enables only the reviewed additional-supply operation; the reference is not proof of broader ownership."
      : "The selected live DevNet signer matches this mint's currently verified mint authority. Prepare a quote before deciding whether to mint more.";
  }
  if (!preparedDevnetAdditionalMint || preparedDevnetAdditionalMint.status !== "prepared"
    || preparedDevnetAdditionalMint.walletSession !== session) {
    confirmAdditionalMintButton.disabled = true;
  } else {
    confirmAdditionalMintButton.disabled = !preparedDevnetAdditionalMint.quote.sufficientFunds
      || pendingWrite || busy || !hasAuthority;
  }
}
function renderAdditionalMintReview(prepared) {
  const set = (id, value) => {
    document.querySelector("#" + id).textContent = String(value);
  };
  const decimals = prepared.decimals;
  set("additional-mint-network", "Solana DevNet · fixed endpoint verified");
  set("additional-mint-mint", prepared.mintAddress);
  set("additional-mint-authority", prepared.walletAddress);
  set("additional-mint-signer", prepared.walletAddress);
  set("additional-mint-recipient-review", prepared.recipientAddress);
  set("additional-mint-decimals", decimals);
  set("additional-mint-current-supply", formatSolanaTokenAmount(prepared.currentSupply.toString(), decimals));
  set("additional-mint-amount-review", prepared.additionalAmount + " (" + prepared.additionalSupply.toString() + " base units)");
  set("additional-mint-expected-supply", formatSolanaTokenAmount(prepared.expectedSupply.toString(), decimals));
  set("additional-mint-ata-state", prepared.recipientAccountExisted
    ? "Existing initialized account · no ATA rent"
    : "New associated token account · rent required");
  set("additional-mint-recipient-balance", formatSolanaTokenAmount(prepared.currentRecipientBalance.toString(), decimals));
  set("additional-mint-expiry", "DevNet block " + String(prepared.lastValidBlockHeight));
  set("additional-mint-ata-rent", formatSolFromLamports(prepared.quote.associatedTokenAccountRent));
  set("additional-mint-fee", formatSolFromLamports(prepared.quote.networkFee));
  set("additional-mint-wallet-balance", formatSolFromLamports(prepared.quote.walletBalance));
  set("additional-mint-balance-status", prepared.quote.sufficientFunds
    ? "Sufficient for the quoted rent and fee"
    : "Insufficient · add DevNet SOL and prepare a fresh quote");
  set("additional-mint-total", formatSolFromLamports(prepared.quote.totalRequired));
  additionalMintReview.hidden = false;
  renderAdditionalMintManagementGate();
}
async function prepareAdditionalMint() {
  restorePendingDevnetIssuance();
  restorePendingDevnetAdditionalMint();
  const asset = inspectedDevnetAsset;
  const session = devnetWalletSession;
  if (!asset || asset.status !== "verified" || currentMode() !== "devnet"
    || !devnetIdentityVerified || !session
    || !devnetWalletRegistry?.isSessionCurrent(session)
    || session !== devnetWalletSession
    || asset.mintAuthority !== session.address) {
    renderAdditionalMintManagementGate();
    return;
  }
  if (devnetSubmissionLocked || pendingDevnetIssuance
    || additionalMintSubmissionLocked || pendingDevnetAdditionalMint
    || devnetCreationInProgress || additionalMintInProgress) {
    additionalMintStatus.dataset.tone = "warning";
    additionalMintStatus.textContent = "A previous DevNet token write is in progress or awaiting reconciliation. Do not prepare another write.";
    return;
  }
  if (!hasDevnetCrossTabLockSupport() || !ensureDevnetRecoveryStorageAvailable()) {
    additionalMintStatus.dataset.tone = "error";
    additionalMintStatus.textContent = "This browser cannot guarantee cross-tab locking and recovery persistence. Update the browser and enable local storage before preparing a mint-management transaction.";
    return;
  }
  const amount = additionalMintAmountInput.value.trim();
  const recipientInput = additionalMintRecipientInput.value.trim();
  const recipient = recipientInput || session.address;
  const sequence = ++additionalMintPreparationSequence;
  const snapshot = JSON.stringify({ mint: asset.mintAddress, amount, recipient, signer: session.address });
  prepareAdditionalMintButton.disabled = true;
  additionalMintReview.hidden = true;
  preparedDevnetAdditionalMint = null;
  additionalMintStatus.dataset.tone = "neutral";
  additionalMintStatus.textContent = "Verifying the current mint authority, recipient token account, exact rent, network fee and signer balance. No signature or transaction is requested during preparation.";
  try {
    const prepared = await prepareSolanaDevnetAdditionalMint(session.client, {
      mintAddress: asset.mintAddress,
      recipientAddress: recipient,
      amount
    }, session.address);
    prepared.walletSession = session;
    prepared.mintInspection = asset;
    prepared.inputAmount = amount;
    prepared.inputRecipientAddress = recipientInput;
    const latestRecipient = additionalMintRecipientInput.value.trim() || session.address;
    const latestSnapshot = JSON.stringify({
      mint: inspectedDevnetAsset?.mintAddress,
      amount: additionalMintAmountInput.value.trim(),
      recipient: latestRecipient,
      signer: devnetWalletSession?.address
    });
    if (sequence !== additionalMintPreparationSequence
      || latestSnapshot !== snapshot
      || inspectedDevnetAsset !== asset
      || currentMode() !== "devnet"
      || !devnetIdentityVerified
      || devnetWalletSession !== session
      || !devnetWalletRegistry?.isSessionCurrent(session)
      || asset.mintAuthority !== session.address) {
      prepared.status = "invalidated";
      additionalMintStatus.dataset.tone = "warning";
      additionalMintStatus.textContent = "The mint, amount, recipient, selected signer or network changed during preparation. The quote was discarded; prepare and review again.";
      return;
    }
    preparedDevnetAdditionalMint = prepared;
    renderAdditionalMintReview(prepared);
    additionalMintStatus.dataset.tone = prepared.quote.sufficientFunds ? "success" : "warning";
    additionalMintStatus.textContent = prepared.quote.sufficientFunds
      ? "Mint-management transaction prepared. Review current supply, additional amount, resulting supply, recipient, rent and network fee. No wallet signature has been requested."
      : "The signer balance is insufficient for the quoted rent and fee. Add DevNet SOL and prepare a fresh quote; the final mint action remains disabled.";
  } catch (error) {
    additionalMintStatus.dataset.tone = "error";
    additionalMintStatus.textContent = error instanceof Error
      ? error.message
      : "The additional-mint transaction could not be prepared. No signature or transaction was requested.";
  } finally {
    if (sequence === additionalMintPreparationSequence) renderAdditionalMintManagementGate();
  }
}
async function submitAdditionalMint() {
  restorePendingDevnetIssuance();
  restorePendingDevnetAdditionalMint();
  const prepared = preparedDevnetAdditionalMint;
  const session = prepared?.walletSession;
  if (!prepared || prepared.status !== "prepared" || !prepared.quote.sufficientFunds
    || !session || session !== devnetWalletSession
    || !devnetWalletRegistry?.isSessionCurrent(session)
    || !devnetIdentityVerified || currentMode() !== "devnet"
    || inspectedDevnetAsset !== prepared.mintInspection
    || inspectedDevnetAsset?.mintAuthority !== session.address
    || devnetSubmissionLocked || pendingDevnetIssuance
    || additionalMintSubmissionLocked || pendingDevnetAdditionalMint
    || devnetCreationInProgress || additionalMintInProgress) {
    renderAdditionalMintManagementGate();
    return;
  }
  const currentRecipient = additionalMintRecipientInput.value.trim() || session.address;
  if (additionalMintAmountInput.value.trim() !== prepared.inputAmount
    || currentRecipient !== prepared.recipientAddress) {
    clearPreparedAdditionalMintReview("The amount or recipient no longer matches the prepared transaction. Prepare a fresh quote.");
    return;
  }
  additionalMintInProgress = true;
  renderDevnetIssuanceGate();
  renderAdditionalMintManagementGate();
  confirmAdditionalMintButton.disabled = true;
  prepareAdditionalMintButton.disabled = true;
  additionalMintStatus.dataset.tone = "warning";
  additionalMintStatus.textContent = "The selected live wallet will now be asked to sign the exact reviewed mintToChecked transaction. A public recovery record will be saved before RPC submission. Do not repeat the action.";
  try {
    const result = await withExclusiveDevnetIssuanceLock(() => executeSolanaDevnetAdditionalMint(prepared, {
      onSigned: (record) => savePendingDevnetAdditionalMint(record),
      onNotSubmitted: (record) => savePendingDevnetAdditionalMint(record),
      isAuthorized: ({ requireRecoveryRecord = false, record } = {}) => {
        const sessionAuthorized = currentMode() === "devnet"
          && devnetIdentityVerified
          && devnetWalletSession === session
          && devnetWalletClient === session.client
          && devnetWalletRegistry?.isSessionCurrent(session) === true
          && inspectedDevnetAsset === prepared.mintInspection
          && inspectedDevnetAsset?.mintAddress === prepared.mintAddress
          && inspectedDevnetAsset?.mintAuthority === session.address
          && session.client.payer?.address === prepared.walletAddress
          && (additionalMintAmountInput.value.trim() === prepared.inputAmount)
          && ((additionalMintRecipientInput.value.trim() || session.address) === prepared.recipientAddress);
        if (!sessionAuthorized) return false;
        if (!requireRecoveryRecord) return true;
        let stored;
        try { stored = localStorage.getItem(PENDING_DEVNET_ADDITIONAL_MINT_KEY); } catch { return false; }
        return Boolean(stored && record
          && stored === JSON.stringify(record)
          && pendingDevnetAdditionalMint
          && JSON.stringify(pendingDevnetAdditionalMint) === JSON.stringify(record));
      }
    }));
    if (result.status === "verified") {
      clearPendingDevnetAdditionalMint();
      preparedDevnetAdditionalMint = null;
      additionalMintReview.hidden = true;
      additionalMintStatus.dataset.tone = "success";
      additionalMintStatus.textContent = "Success: the exact additional mint instruction is finalized, the recipient token account is verified, and current total supply is "
        + formatSolanaTokenAmount(result.finalSupply, prepared.decimals) + ". Transaction: " + result.signature;
      const refreshed = await inspectSolanaDevnetMint(prepared.mintAddress);
      if (refreshed.status === "verified" && currentMode() === "devnet") {
        renderAssetInspectionResult(refreshed);
        assetInspectionStatus.dataset.tone = "success";
        assetInspectionStatus.textContent = "Mint details refreshed from finalized DevNet state after additional minting.";
      }
    } else if (result.status === "not-submitted") {
      releaseKnownNotSubmittedAdditionalMint();
      preparedDevnetAdditionalMint = null;
      additionalMintReview.hidden = true;
      additionalMintStatus.dataset.tone = "warning";
      additionalMintStatus.textContent = "The wallet signed the reviewed transaction, but the live session changed before broadcast. Token Studio recorded that no RPC submission occurred, so no on-chain mint was made. Re-select the live authority wallet and prepare a fresh review.";
    } else if (result.status === "failed") {
      clearPendingDevnetAdditionalMint();
      additionalMintStatus.dataset.tone = "error";
      additionalMintStatus.textContent = "The DevNet transaction finalized with an on-chain error. No additional supply from this transaction should be treated as created. The network fee may still have been charged. Signature: " + result.signature;
    } else if (result.status === "signed-not-submitted" && result.reason === "recovery-record-not-saved") {
      additionalMintSubmissionLocked = Boolean(pendingDevnetAdditionalMint);
      additionalMintStatus.dataset.tone = "error";
      additionalMintStatus.textContent = "The wallet signed the transaction, but Token Studio could not verify the recovery record or its not-submitted disposition. No RPC submission was made; keep any retained recovery record locked and restore browser storage before another write. Signature: " + result.signature;
    } else {
      additionalMintSubmissionLocked = Boolean(pendingDevnetAdditionalMint);
      additionalMintStatus.dataset.tone = "warning";
      additionalMintStatus.textContent = "The additional-mint transaction is not fully reconciled. Do not prepare another write. Use the recovery panel to check the saved signature. " + (result.signature ?? "");
    }
  } catch (error) {
    if (prepared.signature || pendingDevnetAdditionalMint) {
      additionalMintSubmissionLocked = true;
      additionalMintStatus.dataset.tone = "warning";
      additionalMintStatus.textContent = "A signature or recovery record exists. The transaction outcome must be reconciled before any retry. " + (error instanceof Error ? error.message : "The outcome is uncertain.");
      additionalMintRecoveryStatus.dataset.tone = "warning";
      additionalMintRecoveryStatus.textContent = "A mint-management transaction requires reconciliation. Check the saved signature before another action.";
      renderAdditionalMintRecovery();
    } else {
      additionalMintStatus.dataset.tone = "error";
      additionalMintStatus.textContent = error instanceof Error
        ? error.message
        : "The mint-management transaction was not signed or submitted.";
      if (prepared.status !== "prepared") {
        preparedDevnetAdditionalMint = null;
        additionalMintReview.hidden = true;
      }
    }
  } finally {
    additionalMintInProgress = false;
    renderDevnetIssuanceGate();
    renderAdditionalMintRecovery();
    renderAdditionalMintManagementGate();
    renderDevnetIssuanceGate();
    updateDevnetCreationButton();
  }
}
function clearAssetInspectionResult() {
  assetInspectionSequence += 1;
  if (assetInspectionController) {
    assetInspectionController.abort();
    assetInspectionController = null;
  }
  clearPreparedAdditionalMintReview("The selected mint changed. Prepare a new management review after inspecting the new mint.");
  inspectedDevnetAsset = null;
  inspectedMainnetAsset = null;
  assetInspectionResult.hidden = true;
  saveTokenAssetButton.disabled = true;
  assetExplorerLink.hidden = true;
  assetBalanceTokenLabel.textContent = "Inspect a mint first";
  additionalMintAmountInput.value = "";
  additionalMintRecipientInput.value = "";
  clearAssetBalanceResult();
  renderAdditionalMintManagementGate();
}
function getTokenAssetProvenance(asset) {
  try {
    const reference = listTokenStudioAssets(window.localStorage).find(item =>
      item.network === asset.network && item.mintAddress === asset.mintAddress
    );
    if (asset.network === "solana-devnet" && reference?.origin === "created-here") {
      return { origin: "created-here", label: "Token Studio creation marker (local)" };
    }
  } catch {
    // Missing or corrupt local metadata must never imply AstroCrown provenance.
  }
  return { origin: "external", label: "External token reference" };
}

function renderAssetInspectionResult(asset) {
  const networkLabel = asset.network === "solana-mainnet-beta"
    ? "Solana Mainnet Beta · finalized commitment"
    : "Solana DevNet · finalized commitment";
  setAssetInspectionText("asset-network", networkLabel);
  setAssetInspectionText("asset-mint", asset.mintAddress);
  const provenance = getTokenAssetProvenance(asset);
  const provenanceElement = document.querySelector("#asset-origin");
  if (provenanceElement) {
    provenanceElement.textContent = provenance.label;
    provenanceElement.dataset.origin = provenance.origin;
  }
  setAssetInspectionText("asset-program", asset.programAddress);
  setAssetInspectionText("asset-supply", formatSolanaTokenAmount(asset.supplyBaseUnits, asset.decimals));
  setAssetInspectionText("asset-decimals", asset.decimals);
  setAssetInspectionText("asset-mint-authority", asset.mintAuthority ?? "None · revoked");
  setAssetInspectionText("asset-freeze-authority", asset.freezeAuthority ?? "None");
  const metadata = asset.metadata;
  setAssetInspectionText("asset-metadata-status", {
    verified: "Verified against the Metaplex metadata account",
    missing: "No Metaplex metadata account found",
    unreadable: "Metadata account exists but could not be decoded",
    mismatch: "Metadata mint address did not match this mint"
  }[metadata.status] ?? "Unknown");
  setAssetInspectionText("asset-name", metadata.status === "verified" ? metadata.name : "Not verified");
  setAssetInspectionText("asset-symbol", metadata.status === "verified" ? metadata.symbol : "Not verified");
  setAssetInspectionText("asset-update-authority", metadata.status === "verified" ? metadata.updateAuthority : "Not verified");
  setAssetInspectionText("asset-mutable", metadata.status === "verified" ? (metadata.mutable ? "Mutable" : "Immutable") : "Not verified");
  setAssetInspectionText("asset-slot", asset.slot);
  setAssetInspectionText("asset-checked-at", new Date(asset.checkedAt).toLocaleString());
  const uri = metadata.status === "verified" && metadata.uri
    ? "On-chain metadata URI: " + metadata.uri
    : "No verified metadata URI is available.";
  document.querySelector("#asset-metadata-uri").textContent = uri;
  assetExplorerLink.href = asset.explorerUrl;
  assetExplorerLink.hidden = false;
  assetInspectionResult.hidden = false;
  inspectedDevnetAsset = asset.network === "solana-devnet" ? asset : null;
  inspectedMainnetAsset = asset.network === "solana-mainnet-beta" ? asset : null;
  assetBalanceTokenLabel.textContent = (metadata.status === "verified" && metadata.symbol ? metadata.symbol : "Selected mint")
    + " · " + asset.mintAddress.slice(0, 8) + "…" + asset.mintAddress.slice(-8);
  clearAssetBalanceResult();
  inspectTokenBalanceButton.disabled = asset?.status !== "verified"
    || (asset.network === "solana-mainnet-beta" && !mainnetIdentityVerified);
  renderAdditionalMintManagementGate();
  if (asset.network === "solana-devnet") {
    assetBalanceStatus.dataset.tone = "neutral";
    assetBalanceStatus.textContent = "Enter a public Solana DevNet owner address and explicitly check its balance. No balance is cached or loaded automatically.";
  } else {
    assetBalanceStatus.dataset.tone = "neutral";
    assetBalanceStatus.textContent = "Enter a public Solana Mainnet Beta owner address and explicitly check its balance. The authenticated Account workspace is required; no wallet or signature is requested.";
  }
  renderSavedTokenAssets();
}
async function inspectTokenAsset() {
  const address = assetMintAddressInput.value.trim();
  const mode = currentMode();
  if (mode !== "devnet" && mode !== "mainnet") {
    assetInspectionStatus.dataset.tone = "warning";
    assetInspectionStatus.textContent = "Asset inspection is currently supported only on Solana DevNet and Mainnet Beta. Testnet mint inspection is not yet qualified; no chain request was made.";
    clearAssetInspectionResult();
    return;
  }
  const network = mode === "mainnet" ? "solana-mainnet-beta" : "solana-devnet";
  if (!isValidSolanaPublicKey(address)) {
    assetInspectionStatus.dataset.tone = "warning";
    assetInspectionStatus.textContent = "Enter a valid 32-byte Solana mint address in Base58.";
    clearAssetInspectionResult();
    assetMintAddressInput.focus();
    return;
  }
  if (mode === "mainnet" && !mainnetIdentityVerified) {
    assetInspectionStatus.dataset.tone = "warning";
    assetInspectionStatus.textContent = "Verify Solana Mainnet Beta identity first using the explicit Account-gated identity check in Step 1. No asset request was made.";
    clearAssetInspectionResult();
    return;
  }

  clearAssetInspectionResult();
  const sequence = ++assetInspectionSequence;
  const controller = mode === "mainnet" ? new AbortController() : null;
  assetInspectionController = controller;
  inspectTokenAssetButton.disabled = true;
  assetInspectionStatus.dataset.tone = "neutral";

  try {
    let result;
    if (mode === "devnet") {
      assetInspectionStatus.textContent = "Verifying the fixed Solana DevNet identity, then reading finalized mint and metadata state. No wallet or signature is requested.";
      result = await inspectSolanaDevnetMint(address);
    } else {
      assetInspectionStatus.textContent = "Confirming the current Account session, then inspecting finalized Mainnet mint and metadata state through the private read-only gateway. No wallet or signature is requested.";
      const workspaceId = readAccountWorkspaceId();
      if (!workspaceId) {
        throw new Error("An AstroCrown Account workspace is not available in this tab. Open Account and sign in; no asset request was sent.");
      }
      const accountContext = await readAccountSessionContextWithDeadline();
      if (sequence !== assetInspectionSequence || currentMode() !== mode) return;
      if (!accountContext.authenticated) {
        throw new Error("An authenticated AstroCrown Account session could not be confirmed. Open Account and sign in; no asset request was sent.");
      }
      if (!mainnetIdentityVerified || mainnetVerifiedWorkspaceId !== workspaceId
        || readAccountWorkspaceId() !== workspaceId) {
        throw new Error("The Mainnet identity or active Account workspace changed. Verify identity again before inspecting.");
      }
      result = await inspectSolanaMainnetMint(address, {
        workspaceId,
        signal: controller.signal
      });
      if (sequence !== assetInspectionSequence || currentMode() !== mode) return;
      if (readAccountWorkspaceId() !== workspaceId) {
        throw new Error("The active Account workspace changed during inspection. The result was discarded.");
      }
    }

    if (sequence !== assetInspectionSequence || currentMode() !== mode) return;
    if (result.status === "verified") {
      renderAssetInspectionResult(result);
      assetInspectionStatus.dataset.tone = "success";
      const provenance = getTokenAssetProvenance(result);
      assetInspectionStatus.textContent = "Classic SPL mint verified on "
        + (network === "solana-mainnet-beta" ? "Solana Mainnet Beta" : "Solana DevNet")
        + " finalized state at slot " + result.slot + ". "
        + (provenance.origin === "created-here"
          ? "A local Token Studio creation marker exists; it is not tamper-resistant proof of creation, ownership or authority. "
          : "This is an external token reference; no Token Studio creation record is asserted. ")
        + "Metadata status is shown separately.";
    } else if (result.status === "not-found") {
      assetInspectionStatus.dataset.tone = "warning";
      assetInspectionStatus.textContent = "No account exists at that address on "
        + (network === "solana-mainnet-beta" ? "Solana Mainnet Beta" : "Solana DevNet")
        + ". No token details are available.";
    } else if (result.status === "unsupported-program") {
      assetInspectionStatus.dataset.tone = "warning";
      assetInspectionStatus.textContent = "This address belongs to a different token program. This first inspector supports Classic SPL Token only; no unsupported data was decoded.";
    } else if (result.status === "not-initialized") {
      assetInspectionStatus.dataset.tone = "warning";
      assetInspectionStatus.textContent = "A Classic SPL mint account exists, but it is not initialized. It is not shown as a verified token.";
    } else {
      assetInspectionStatus.dataset.tone = "warning";
      assetInspectionStatus.textContent = "The account at this address is not a valid initialized Classic SPL mint.";
    }
  } catch (error) {
    if (sequence !== assetInspectionSequence) return;
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error
      ? error.message
      : "The selected Solana network asset inspection failed. No cached chain values are shown.";
  } finally {
    if (sequence === assetInspectionSequence) {
      inspectTokenAssetButton.disabled = false;
      assetInspectionController = null;
    }
  }
}
function saveInspectedTokenAsset() {
  const inspected = currentInspectedAsset();
  if (inspected?.status !== "verified") return;
  try {
    const saved = saveTokenStudioAsset(window.localStorage, {
      network: inspected.network,
      mintAddress: inspected.mintAddress
    });
    renderSavedTokenAssets();
    savedTokenAssetsSelect.value = saved.id;
    updateTokenAssetProjectControls();
    openTokenAssetButton.disabled = false;
    deleteTokenAssetButton.disabled = false;
    assetInspectionStatus.dataset.tone = "success";
    assetInspectionStatus.textContent = "Saved this public " + (inspected.network === "solana-mainnet-beta" ? "Mainnet" : "DevNet")
      + " mint reference in this browser. Chain details are not cached; inspect again to refresh.";
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error ? error.message : "The local token reference could not be saved.";
  }
}
function linkSelectedTokenAssetToProject() {
  try {
    const asset = listTokenStudioAssets(window.localStorage)
      .find((item) => item.id === savedTokenAssetsSelect.value);
    if (!asset) throw new Error("Select a saved asset reference first.");
    const project = activeLocalProjectId
      ? getTokenStudioProject(window.localStorage, activeLocalProjectId)
      : null;
    if (!project) throw new Error("Open or save a local project before linking this asset reference.");
    if (project.archivedAt) throw new Error("Restore the selected project before linking an asset reference to it.");
    if (asset.projectId && asset.projectId !== project.id) {
      const previous = getTokenStudioProject(window.localStorage, asset.projectId);
      const previousName = previous ? previous.name : "a project no longer in this browser";
      if (!window.confirm("Move this local organizational link from “" + previousName + "” to “" + project.name + "”? The asset reference and on-chain token will not change.")) return;
    }
    setTokenStudioAssetProject(window.localStorage, asset.id, project.id);
    renderSavedTokenAssets();
    savedTokenAssetsSelect.value = asset.id;
    updateTokenAssetProjectControls();
    assetInspectionStatus.dataset.tone = "success";
    assetInspectionStatus.textContent = "Linked this Asset Workspace reference to “" + project.name + "”. This is a local organizational link only; it does not establish ownership, wallet control or management authority. No token or chain data changed.";
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error ? error.message : "The asset reference could not be linked to the local project.";
  }
}
function unlinkSelectedTokenAssetFromProject() {
  try {
    const asset = listTokenStudioAssets(window.localStorage)
      .find((item) => item.id === savedTokenAssetsSelect.value);
    if (!asset) throw new Error("Select a saved asset reference first.");
    if (!asset.projectId) throw new Error("The selected asset reference has no local project link.");
    setTokenStudioAssetProject(window.localStorage, asset.id, null);
    renderSavedTokenAssets();
    savedTokenAssetsSelect.value = asset.id;
    updateTokenAssetProjectControls();
    assetInspectionStatus.dataset.tone = "success";
    assetInspectionStatus.textContent = "Removed the local project association. The Asset Workspace reference remains saved; no ownership, wallet authority or on-chain state changed.";
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error ? error.message : "The asset project association could not be removed.";
  }
}
function loadSelectedTokenAsset() {
  try {
    const asset = listTokenStudioAssets(window.localStorage).find((item) => item.id === savedTokenAssetsSelect.value);
    if (!asset) throw new Error("Select a saved token reference first.");
    const targetMode = asset.network === "solana-mainnet-beta" ? "mainnet" : "devnet";
    const modeInput = modeInputs.find((input) => input.value === targetMode);
    if (modeInput && !modeInput.checked) {
      modeInput.checked = true;
      modeInput.dispatchEvent(new Event("change", { bubbles: true }));
    }
    assetInspectionSequence += 1;
    inspectTokenAssetButton.disabled = false;
    assetMintAddressInput.value = asset.mintAddress;
    clearAssetInspectionResult();
    assetInspectionStatus.dataset.tone = "neutral";
    const provenanceLabel = asset.origin === "created-here"
      ? "A local Token Studio creation marker exists."
      : "This is an external token reference, not a Token Studio creation record.";
    assetInspectionStatus.textContent = "Loaded the saved public " + (targetMode === "mainnet" ? "Mainnet" : "DevNet")
      + " mint reference. " + provenanceLabel
      + " Verify Mainnet identity if needed, then inspect again for fresh finalized chain state.";
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error ? error.message : "The saved token reference could not be loaded.";
  }
}
function removeSelectedTokenAsset() {
  try {
    const asset = listTokenStudioAssets(window.localStorage).find((item) => item.id === savedTokenAssetsSelect.value);
    if (!asset) throw new Error("Select a saved token reference first.");
    if (!window.confirm("Remove this public mint reference from this browser? The on-chain token and all wallet data remain unchanged.")) return;
    deleteTokenStudioAsset(window.localStorage, asset.id);
    renderSavedTokenAssets();
    assetInspectionStatus.dataset.tone = "success";
    assetInspectionStatus.textContent = "Removed the local reference only. No on-chain token or wallet data was changed.";
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error ? error.message : "The local token reference could not be removed.";
  }
}
function exportTokenAssets() {
  try {
    const contents = exportTokenStudioAssetLibrary(window.localStorage);
    const blob = new Blob([contents], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "astrocrown-token-asset-references.json";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    assetInspectionStatus.dataset.tone = "success";
    assetInspectionStatus.textContent = "Exported the public mint-address reference list. No on-chain token details, wallet credentials or secrets are included.";
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error ? error.message : "The asset-reference list could not be exported.";
  }
}
async function importTokenAssets(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 32768) throw new Error("The asset-reference archive exceeds the 32 KB import limit.");
    const imported = importTokenStudioAssetLibrary(window.localStorage, await file.text());
    renderSavedTokenAssets();
    assetInspectionStatus.dataset.tone = "success";
    assetInspectionStatus.textContent = "Imported " + imported.added.length
      + " new external public mint reference(s). Imported references do not carry Token Studio creation provenance or cached chain state. Inspect each reference to retrieve fresh finalized state; supported management actions still require their own live authority checks.";
  } catch (error) {
    assetInspectionStatus.dataset.tone = "error";
    assetInspectionStatus.textContent = error instanceof Error ? error.message : "The asset-reference list could not be imported.";
  } finally {
    importTokenAssetsInput.value = "";
  }
}

function saveLocally() {
  try {
    const project = saveTokenStudioProject(window.localStorage, {
      id:activeLocalProjectId,
      name:projectNameInput.value,
      snapshot:captureLocalSnapshot()
    });
    activeLocalProjectId = project.id;
    projectNameInput.value = project.name;
    renderSavedProjects(project.id);
    saveStatus.textContent = "Saved “" + project.name + "” in this browser. Local projects are not synced to your AstroCrown Account or other devices.";
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "This browser could not save the project locally.";
  }
}
function restoreLocalSnapshot() {
  try {
    const raw = window.localStorage.getItem(LOCAL_SAVE_KEY);
    if (!raw) return;
    const snapshot = JSON.parse(raw);
    applyLocalSnapshot(snapshot, "Restored the older single saved configuration from this browser. Save it as a named project to add it to your local workspace.");
  } catch {
    saveStatus.textContent = "A previous local configuration could not be read; the current defaults are unchanged.";
  }
}
function openSelectedProject() {
  try {
    const project = getTokenStudioProject(window.localStorage, savedProjectsSelect.value);
    if (!project) throw new Error("Select a saved project first.");
    const deploymentNote = project.deployments.length
      ? " This project has " + project.deployments.length + " previously verified DevNet token link(s); inspect a linked mint again for current chain state."
      : "";
    applyLocalSnapshot(project.snapshot, "Opened “" + project.name + "”. Review its settings before preparing or signing any transaction." + deploymentNote);
    activeLocalProjectId = project.id;
    projectNameInput.value = project.name;
    renderSavedProjects();
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "The selected local project could not be opened.";
  }
}
function duplicateSelectedProject() {
  const id = savedProjectsSelect.value;
  if (!id) return;
  try {
    const project = duplicateTokenStudioProject(window.localStorage, id);
    activeLocalProjectId = project.id;
    applyLocalSnapshot(project.snapshot, "Duplicated “" + project.name + "”. The copy is an independent local draft; no token or wallet action occurred.");
    projectNameInput.value = project.name;
    renderSavedProjects(project.id);
    saveStatus.textContent = "Duplicated the project as “" + project.name + "”. The new draft is independent and does not inherit links to tokens deployed from the original project.";
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "The selected project could not be duplicated.";
  }
}
function toggleSelectedProjectArchive() {
  const id = savedProjectsSelect.value;
  if (!id) return;
  try {
    const project = getTokenStudioProject(window.localStorage, id);
    if (!project) throw new Error("The selected project no longer exists.");
    const wasArchived = Boolean(project.archivedAt);
    const changed = wasArchived
      ? restoreTokenStudioProject(window.localStorage, id)
      : archiveTokenStudioProject(window.localStorage, id);
    if (!changed) throw new Error("The selected project archive state has already changed. Refresh the project list.");
    renderSavedProjects();
    saveStatus.textContent = wasArchived
      ? "Restored “" + project.name + "” to active local projects. No deployed token or wallet was changed."
      : "Archived “" + project.name + "”. It remains available in this browser and can be restored later. No deployed token or wallet was changed.";
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "The selected project archive state could not be changed.";
  }
}
function deleteSelectedProject() {
  const id = savedProjectsSelect.value;
  if (!id) return;
  try {
    const project = getTokenStudioProject(window.localStorage, id);
    if (!project) throw new Error("The selected project no longer exists.");
    const linkedCount = project.deployments.length;
    const linkedNote = linkedCount
      ? " This also removes " + linkedCount + " local deployment link(s); the deployed token(s) remain on Solana DevNet."
      : "";
    if (!window.confirm("Delete the local project “" + project.name + "”? This removes only this browser's saved project record, not any deployed token or wallet data." + linkedNote)) return;
    deleteTokenStudioProject(window.localStorage, id);
    if (activeLocalProjectId === id) {
      activeLocalProjectId = null;
      projectNameInput.value = "";
    }
    renderSavedProjects();
    saveStatus.textContent = "Deleted the local draft. No deployed token or wallet was changed.";
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "The local project could not be deleted.";
  }
}
function exportSelectedProject() {
  try {
    const project = getTokenStudioProject(window.localStorage, savedProjectsSelect.value);
    if (!project) throw new Error("Select a saved project to export.");
    const contents = exportTokenStudioBlueprint(project);
    const blob = new Blob([contents], { type:"application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "token-project";
    anchor.href = url;
    anchor.download = "astrocrown-" + safeName + ".token-blueprint.json";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    saveStatus.textContent = "Exported a portable Token Blueprint for “" + project.name + "”. It contains configuration only; local deployment links remain in this browser and are not included. No wallet credentials or signing authority are exported.";
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "The selected project could not be exported.";
  }
}
async function importLocalProject(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 65536) throw new Error("The Token Blueprint exceeds the 64 KB import limit.");
    const blueprint = parseTokenStudioBlueprint(await file.text());
    const project = saveTokenStudioProject(window.localStorage, {
      name:blueprint.name,
      snapshot:blueprint.snapshot
    });
    applyLocalSnapshot(project.snapshot, "Imported “" + project.name + "”. The imported configuration is now loaded for review; no wallet or transaction was used.");
    activeLocalProjectId = project.id;
    projectNameInput.value = project.name;
    renderSavedProjects(project.id);
    saveStatus.textContent = "Imported and opened “" + project.name + "”. Review its settings before preparing or signing any transaction.";
  } catch (error) {
    saveStatus.textContent = error instanceof Error ? error.message : "The selected Token Blueprint could not be imported.";
  } finally {
    importProjectInput.value = "";
  }
}

modeInputs.forEach((input) => input.addEventListener("change", () => {
  const modeLabel = currentMode().charAt(0).toUpperCase() + currentMode().slice(1);
  guidedNetworkSummary.textContent = "Solana · " + modeLabel;
}));
initialRecipientToggle.addEventListener("change", () => {
  initialRecipientAddressInput.disabled = !initialRecipientToggle.checked;
  initialRecipientField.hidden = !initialRecipientToggle.checked;
  invalidatePreparedDevnetCreation("The initial recipient selection changed. Prepare and review a fresh transaction.");
  render();
});
initialRecipientAddressInput.addEventListener("input", () => {
  invalidatePreparedDevnetCreation("The initial recipient address changed. Prepare and review a fresh transaction.");
  render();
});
form.addEventListener("input", () => { invalidatePreparedDevnetCreation(); render(); });
form.addEventListener("change", () => { invalidatePreparedDevnetCreation(); render(); });
modeInputs.forEach((input) => input.addEventListener("change", () => {
  resetMainnetIdentityCheck();
  resetDevnetIdentityCheck();
  assetInspectionSequence += 1;
  inspectTokenAssetButton.disabled = false;
  clearAssetInspectionResult();
  assetBalanceStatus.dataset.tone = "neutral";
  assetBalanceStatus.textContent = "The selected network changed. Inspect a mint again before checking an owner balance.";
  assetInspectionStatus.dataset.tone = "neutral";
  assetInspectionStatus.textContent = "The selected network changed. Inspect a mint again to fetch fresh state from the chosen supported environment.";
  render();
  renderDevnetWalletState();
}));
verifyMainnetButton.addEventListener("click", verifySelectedMainnet);
verifyDevnetButton.addEventListener("click", verifySelectedDevnet);
window.addEventListener("storage", (event) => {
  if (event.storageArea === window.localStorage && event.key === TOKEN_STUDIO_ASSETS_STORAGE_KEY) {
    renderSavedTokenAssets();
    return;
  }
  if (event.storageArea === window.localStorage && event.key === TOKEN_STUDIO_PROJECTS_STORAGE_KEY) {
    renderSavedProjects();
    return;
  }
  if (event.storageArea === window.localStorage && event.key === PENDING_DEVNET_ADDITIONAL_MINT_KEY) {
    if (additionalMintInProgress) {
      additionalMintSubmissionLocked = true;
      additionalMintRecoveryStatus.dataset.tone = "warning";
      additionalMintRecoveryStatus.textContent = "Another Token Studio tab changed the additional-mint recovery record. Keep token writes locked and reconcile the saved signature.";
    }
    restorePendingDevnetAdditionalMint();
    renderAdditionalMintManagementGate();
    return;
  }
  if (event.key !== PENDING_DEVNET_ISSUANCE_KEY || event.storageArea !== window.localStorage) return;
  if (devnetCreationInProgress) {
    devnetSubmissionLocked = true;
    devnetRecoveryStatus.dataset.tone = "warning";
    devnetRecoveryStatus.textContent = "Another Token Studio tab changed the DevNet transaction recovery record while this tab was creating a token. Keep creation locked and reconcile the saved transaction.";
  }
  restorePendingDevnetIssuance();
});
reconcileDevnetTransactionButton.addEventListener("click", reconcilePendingDevnetIssuance);
prepareDevnetTokenButton.addEventListener("click", prepareDevnetToken);
createDevnetTokenButton.addEventListener("click", createDevnetToken);
acknowledgeMintRevocation.addEventListener("change", updateDevnetCreationButton);
devnetWalletDisconnect.addEventListener("click", () => {
  clearDevnetWalletSelection("Stopped using this wallet in Token Studio. Its shared website permission remains active for Account and other AstroCrown pages.");
  renderDevnetWalletState();
});
declaredPriceToggle.addEventListener("change", render);
declaredPriceInput.addEventListener("input", render);
declaredCurrency.addEventListener("change", render);
featureInputs.forEach((input) => input.addEventListener("change", render));
simulateSwapButton.addEventListener("click", runLiquiditySimulation);
logoFormatInput.addEventListener("change", render);
animationFormatInput.addEventListener("change", render);
sourceTab.addEventListener("click", () => setComposerView("source"));
planTab.addEventListener("click", () => setComposerView("plan"));
composeButton.addEventListener("click", () => playbackTimer !== null ? clearPlayback() : startPlayback());
nextButton.addEventListener("click", () => {
  setComposerView("plan");
  clearPlayback();
  if (!currentPlan?.ok) return;
  if (activeStep >= currentPlan.steps.length - 1) highlightStep(-1);
  advanceStep();
});
replayButton.addEventListener("click", () => {
  if (!currentPlan?.ok) return;
  setComposerView("plan");
  highlightStep(-1);
  startPlayback();
});
saveButton.addEventListener("click", saveLocally);
newProjectButton.addEventListener("click", () => {
  activeLocalProjectId = null;
  projectNameInput.value = "";
  savedProjectsSelect.value = "";
  renderSavedProjects();
  projectNameInput.focus();
  saveStatus.textContent = "New local draft. Saving it creates a separate named project in this browser.";
});
openProjectButton.addEventListener("click", openSelectedProject);
deleteProjectButton.addEventListener("click", deleteSelectedProject);
duplicateProjectButton.addEventListener("click", duplicateSelectedProject);
archiveProjectButton.addEventListener("click", toggleSelectedProjectArchive);
exportProjectButton.addEventListener("click", exportSelectedProject);
importProjectInput.addEventListener("change", importLocalProject);
inspectTokenAssetButton.addEventListener("click", inspectTokenAsset);
inspectTokenBalanceButton.addEventListener("click", inspectTokenOwnerBalance);
prepareAdditionalMintButton.addEventListener("click", prepareAdditionalMint);
confirmAdditionalMintButton.addEventListener("click", submitAdditionalMint);
reconcileAdditionalMintButton.addEventListener("click", reconcilePendingDevnetAdditionalMint);
additionalMintAmountInput.addEventListener("input", () => {
  clearPreparedAdditionalMintReview("Additional amount changed. Prepare a fresh quote and review the exact transaction again.");
});
additionalMintRecipientInput.addEventListener("input", () => {
  clearPreparedAdditionalMintReview("Recipient address changed. Prepare a fresh quote and review the exact recipient account again.");
});
assetOwnerAddressInput.addEventListener("input", () => {
  clearAssetBalanceResult();
  assetBalanceStatus.dataset.tone = "neutral";
  assetBalanceStatus.textContent = "Owner address changed. Check again to fetch the latest finalized token balance.";
});
assetMintAddressInput.addEventListener("input", () => {
  assetInspectionSequence += 1;
  inspectTokenAssetButton.disabled = false;
  clearAssetInspectionResult();
  assetInspectionStatus.dataset.tone = "neutral";
  assetInspectionStatus.textContent = "Mint address changed. Inspect again to fetch current finalized chain state.";
});
saveTokenAssetButton.addEventListener("click", saveInspectedTokenAsset);
openTokenAssetButton.addEventListener("click", loadSelectedTokenAsset);
linkTokenAssetProjectButton.addEventListener("click", linkSelectedTokenAssetToProject);
unlinkTokenAssetProjectButton.addEventListener("click", unlinkSelectedTokenAssetFromProject);
deleteTokenAssetButton.addEventListener("click", removeSelectedTokenAsset);
exportTokenAssetsButton.addEventListener("click", exportTokenAssets);
importTokenAssetsInput.addEventListener("change", importTokenAssets);
savedTokenAssetsSelect.addEventListener("change", () => {
  const selected = Boolean(savedTokenAssetsSelect.value);
  openTokenAssetButton.disabled = !selected;
  deleteTokenAssetButton.disabled = !selected;
  updateTokenAssetProjectControls();
});
guidedPreviousButton.addEventListener("click", () => moveGuidedStep(guidedCurrentStep - 1));
guidedNextButton.addEventListener("click", () => moveGuidedStep(guidedCurrentStep + 1));
guidedNavButtons.forEach((button) => {
  button.addEventListener("click", () => moveGuidedStep(Number(button.dataset.guidedNavStep)));
});
fields.metadataUri.addEventListener("input", () => {
  invalidatePreparedDevnetCreation("Metadata changed. Review the configuration and prepare a fresh transaction before signing.");
  render();
});
savedProjectsSelect.addEventListener("change", updateProjectSelectionControls);
initializeSharedSiteHeader();
initializeTokenStudioHelp(document);
initializeTokenStudioAccountSync({
  document,
  storage:window.localStorage,
  fetchImpl:window.fetch.bind(window),
  apiPath:path => window.AstroCrownAccountWorkspaceAPI?.apiPath(path)
});
setGuidedStep(1);
renderSavedProjects();
renderSavedTokenAssets();
restoreLocalSnapshot();
restorePendingDevnetIssuance();
restorePendingDevnetAdditionalMint();
renderAdditionalMintRecovery();
renderAdditionalMintManagementGate();
resetMainnetIdentityCheck();
resetDevnetIdentityCheck();
void initializeSolanaWalletRegistry();
setComposerView("source");
render();
form.setAttribute("aria-busy", "false");
