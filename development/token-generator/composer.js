import { buildSolanaInstructionPlan, validateTokenConfiguration } from "./solana-token-config.mjs";

const form = document.querySelector("#token-config-form");
const fields = {
  name: document.querySelector("#token-name"),
  symbol: document.querySelector("#token-symbol"),
  decimals: document.querySelector("#token-decimals"),
  initialSupply: document.querySelector("#token-initial-supply"),
  mintAuthorityPolicy: document.querySelector("#mint-authority-policy"),
  freezeAuthority: document.querySelector("#freeze-authority")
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

let currentPlan = null;
let activeStep = -1;
let playbackTimer = null;

function configFromForm() {
  return {
    name: fields.name.value,
    symbol: fields.symbol.value,
    decimals: Number(fields.decimals.value),
    initialSupply: fields.initialSupply.value,
    mintAuthorityPolicy: fields.mintAuthorityPolicy.value,
    freezeAuthority: fields.freezeAuthority.value
  };
}
function clearPlayback() {
  if (playbackTimer !== null) {
    window.clearInterval(playbackTimer);
    playbackTimer = null;
  }
  composeButton.textContent = "Play composition";
  composeButton.setAttribute("aria-pressed", "false");
}
function updateStatus(text, tone = "neutral") {
  resultStatus.textContent = text;
  resultStatus.dataset.tone = tone;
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
  progressLabel.textContent = total ? `${completed} / ${total} composition steps` : "No composition steps";
  if (index >= 0 && items[index]) liveRegion.textContent = `NOVA step ${index + 1} of ${total}: ${items[index].querySelector("strong").textContent}`;
}
function render() {
  clearPlayback();
  const validation = validateTokenConfiguration(configFromForm());
  renderMessages(errorList, validation.errors, "error");
  renderMessages(warningList, validation.warnings, "warning");
  composeButton.disabled = !validation.ok;
  nextButton.disabled = !validation.ok;
  replayButton.disabled = !validation.ok;
  currentPlan = validation.ok ? buildSolanaInstructionPlan(configFromForm()) : null;
  if (currentPlan) {
    renderPlan(currentPlan);
    highlightStep(-1);
    updateStatus("Configuration valid · preview only · no transaction created", "success");
  } else {
    renderPlan({ok:false});
    rawSupply.textContent = "—";
    progress.value = 0;
    progressLabel.textContent = "Resolve validation issues to continue";
    updateStatus("Configuration requires attention", "warning");
  }
}
function advanceStep() {
  if (!currentPlan?.ok) return;
  const total = currentPlan.steps.length;
  if (activeStep + 1 >= total) {
    clearPlayback();
    updateStatus("Composition preview complete · no transaction created", "success");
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
form.addEventListener("input", render);
form.addEventListener("change", render);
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
render();
