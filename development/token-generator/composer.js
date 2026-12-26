import { buildSolanaInstructionPlan, validateTokenConfiguration } from "./solana-token-config.mjs";
import { getNetworkId, getSelectableChains, getCandidateChains, OPERATING_MODES } from "./chain-capabilities.mjs";
import { buildFeatureQuote, parseAssetAmount } from "./pricing.mjs";
import { verifySolanaDevnetEndpoint } from "./solana-devnet-rpc.mjs";
import { createSolanaDevnetWalletClient } from "./solana-devnet-wallet.mjs";
import {
  createSolanaDevnetTransactionClient,
  prepareSolanaDevnetTokenCreation,
  executeSolanaDevnetTokenCreation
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
const quoteSummary = document.querySelector("#quote-summary");
const saveButton = document.querySelector("#save-config-button");
const saveStatus = document.querySelector("#save-status");
const verifyDevnetButton = document.querySelector("#verify-devnet-button");
const devnetNetworkStatus = document.querySelector("#devnet-network-status");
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
  return Object.fromEntries(featureInputs.map((input) => [input.dataset.feature, input.checked]));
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
function invalidatePreparedDevnetCreation(message = "Configuration changed. Prepare and review a new transaction before signing.") {
  devnetPreparationSequence += 1;
  preparedDevnetCreation = null;
  devnetTransactionReview.hidden = true;
  createDevnetTokenButton.disabled = true;
  acknowledgeMintRevocation.checked = false;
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
  prepareDevnetTokenButton.disabled = !activeSigner || devnetCreationInProgress;
  if (!activeSigner && !devnetCreationInProgress) {
    setDevnetSigningStatus("Public address connected. Enable transaction signing separately; no transaction will be signed by that action.", "neutral");
  }
}
function renderDevnetWalletState() {
  if (!devnetWalletClient || !devnetIdentityVerified || currentMode() !== "devnet") return;
  const state = devnetWalletClient.wallet.getState();
  const connected = state.connected;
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
  document.querySelector("#header-mode").textContent = mode.toUpperCase() + " MODE · CONFIGURATION PREVIEW";
  document.querySelector("#selected-network-label").textContent = networkLabel;
  document.querySelector("#viewer-network-label").textContent = networkLabel + " · instruction plan";
  document.querySelector("#mode-explanation").textContent = mode === "mainnet"
    ? "Mainnet is selected. This changes the configuration target only; no wallet, RPC or transaction action occurs."
    : mode === "testnet"
      ? "Testnet is selected for a separate test-network configuration. It does not create or convert a Mainnet token."
      : "DevNet is selected for development and integration testing. It does not create or convert a Mainnet token.";
  document.querySelector("#deployment-mode-title").textContent = mode[0].toUpperCase() + mode.slice(1) + " deployment";
  document.querySelector("#deployment-mode-copy").textContent = mode === "mainnet"
    ? "Mainnet configuration can be reviewed, but wallet signing, live fee estimation, deployment and payment are not implemented. A mode selector does not bypass these gates."
    : "The selected test-network configuration can be previewed, but wallet signing, RPC interaction and deployment are not implemented in this slice.";
  document.querySelector("#selected-chain-label").textContent = getSelectableChains().map((item) => item.label).join(", ") + " · configuration preview";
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
  renderChainOptions();
  renderModeAndChain();
  renderDeclaredPrice();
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
    updateStatus("Configuration valid · " + input.network + " · local preview only · no transaction created", "success");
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
    version:1,
    savedAt:new Date().toISOString(),
    mode:currentMode(),
    chain:"solana",
    token:configFromForm(),
    declaredPrice:declaredPriceToggle.checked ? { amount:declaredPriceInput.value, currency:declaredCurrency.value } : null,
    optionalFeatures:selectedFeatures()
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
    if (!snapshot || snapshot.version !== 1 || snapshot.chain !== "solana") return;
    if (OPERATING_MODES.some((item) => item.id === snapshot.mode)) {
      modeInputs.forEach((input) => { input.checked = input.value === snapshot.mode; });
    }
    const token = snapshot.token ?? {};
    for (const key of ["name","symbol","initialSupply","mintAuthorityPolicy","freezeAuthority"]) {
      if (typeof token[key] === "string" && fields[key]) fields[key].value = token[key];
    }
    if (Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 9) fields.decimals.value = String(token.decimals);
    if (snapshot.declaredPrice && typeof snapshot.declaredPrice.amount === "string" && ["USDT","USDC","SOL"].includes(snapshot.declaredPrice.currency)) {
      declaredPriceToggle.checked = true;
      declaredPriceInput.value = snapshot.declaredPrice.amount;
      declaredCurrency.value = snapshot.declaredPrice.currency;
    }
    for (const input of featureInputs) input.checked = snapshot.optionalFeatures?.[input.dataset.feature] === true;
    saveStatus.textContent = "Restored a configuration previously saved in this browser. Review it before continuing.";
  } catch {
    saveStatus.textContent = "A previously saved configuration could not be read; the current defaults are unchanged.";
  }
}

form.addEventListener("input", render);
form.addEventListener("change", render);
modeInputs.forEach((input) => input.addEventListener("change", () => { resetDevnetIdentityCheck(); render(); }));
verifyDevnetButton.addEventListener("click", verifySelectedDevnet);
devnetWalletDisconnect.addEventListener("click", async () => {
  const client = devnetWalletClient;
  if (!client || !devnetIdentityVerified || currentMode() !== "devnet") return;
  devnetWalletSequence += 1;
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
resetDevnetIdentityCheck();
render();
