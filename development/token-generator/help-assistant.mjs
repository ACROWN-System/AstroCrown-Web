import { getChainAdapter, getNetworkCapability, getSelectableChains } from "./chain-capabilities.mjs";

const HELP_TOPICS = Object.freeze([
  {
    id: "transaction-recovery",
    priority: 12,
    title: "Do not repeat an uncertain transaction",
    patterns: [
      /\b(pending|submitted|broadcast|signature|transaction status|finali[sz]ed|reconcil|dropped transaction)\b/,
      /\b(wallet signed|already signed|sent the transaction|transaction failed)\b/
    ],
    answer: "When a wallet has signed a transaction, a missing or delayed response does not prove that the network did not receive it. Do not create the token again or submit a second transaction until the original signature has been reconciled.",
    steps: [
      "Reconcile the saved transaction signature using the existing Check previous transaction / recovery control.",
      "Keep the creation or management action locked while its outcome is uncertain.",
      "Compare the finalized transaction and resulting mint state with the exact reviewed configuration.",
      "Retry only after Token Studio establishes that the original operation did not land or reports a finalized on-chain failure."
    ],
    kind: "safety"
  },
  {
    id: "network-status",
    priority: 9,
    title: "Which networks are currently usable?",
    patterns: [
      /\b(mainnet|testnet|devnet|network mode|network status|solana network|which network)\b/
    ],
    answer: "Solana is the only selectable chain in this implementation. DevNet has the qualified Classic SPL Token + Metaplex test-issuance path. Mainnet is a configuration target only: its available identity check is read-only and does not enable signing or issuance. Testnet is configuration-only and has no qualified issuance path.",
    steps: [
      "Choose DevNet for the currently supported token-creation test flow.",
      "Mainnet selection does not create a real token or enable a transaction.",
      "Do not substitute another network when the selected network is unavailable."
    ],
    kind: "capability"
  },
  {
    id: "create-devnet-token",
    priority: 6,
    title: "Create a Solana DevNet token",
    patterns: [
      /\b(create|make|mint|deploy|launch)\b.*\b(token|coin|asset)\b/,
      /\b(token|coin|asset)\b.*\b(create|make|mint|deploy)\b/,
      /\bhow do i create\b/
    ],
    answer: "Token Studio's current issuance path creates a Classic SPL fungible token with Metaplex metadata on Solana DevNet. Configuration alone does not sign or submit anything; the user must complete the explicit review and final wallet signature.",
    steps: [
      "Select DevNet and explicitly verify the DevNet network identity.",
      "Select an already-authorized live Solana wallet account, or explicitly choose to connect one when none is available.",
      "Complete the token identity, supply, recipient and authority settings.",
      "Prepare the transaction and review the exact rent, network fee, payer balance and token instructions.",
      "Choose Create only after reviewing the final transaction and approving the final wallet signature request."
    ],
    kind: "workflow"
  },
  {
    id: "wallet-roles",
    priority: 5,
    title: "Account owner and transaction signer are different roles",
    patterns: [
      /\b(wallet|signer|owner address|connected account|connect wallet|wallet standard|payer)\b/
    ],
    answer: "The permanent AstroCrown Account owner wallet, linked wallets and the live wallet account selected to sign a particular token operation are distinct. Account sign-in is not transaction authorization, and a wallet connection does not authorize token creation.",
    steps: [
      "Check which live wallet account Token Studio identifies as the transaction signer and fee payer.",
      "Check the initial token recipient separately; it does not need to be the signer.",
      "Review mint, freeze and metadata authority roles before signing.",
      "Token Studio does not request a seed phrase, private key or wallet recovery secret."
    ],
    kind: "workflow"
  },
  {
    id: "project-continuity",
    priority: 5,
    title: "Save, reopen and export a project",
    patterns: [
      /\b(project|save draft|saved draft|blueprint|archive|restore project|duplicate project|export project|import project)\b/
    ],
    answer: "Token Studio project drafts are currently stored in this browser only. They are not synchronized to the AstroCrown Account or another device. A Token Blueprint can be exported and imported to move configuration data.",
    steps: [
      "Use the project workspace to save a named project in this browser.",
      "Open a saved project to resume its configuration.",
      "Duplicate creates an independent draft and does not copy verified deployment links.",
      "Archive can be reversed with Restore; Delete removes the local project record, not a deployed token.",
      "Export a Token Blueprint before changing browser or device."
    ],
    kind: "workflow"
  },
  {
    id: "inspect-token",
    priority: 9,
    title: "Inspect a DevNet token or public balance",
    patterns: [
      /\b(inspect|inspection|balance|token account|mint address|owner address|asset workspace|read.?only)\b/
    ],
    answer: "The Asset Workspace can inspect a public Classic SPL mint on Solana DevNet and check the finalized balance of that mint for a user-supplied public owner address. These are read-only lookups; they do not connect a wallet or request a signature.",
    steps: [
      "Select DevNet and enter the public mint address for inspection.",
      "For a balance lookup, enter the public owner address and select the previously verified mint.",
      "Review the observed slot and read time; inspect again for fresh chain state.",
      "Do not provide private keys, seed phrases or recovery secrets."
    ],
    kind: "workflow"
  },
  {
    id: "additional-mint",
    priority: 11,
    title: "Minting additional supply is authority-gated",
    patterns: [
      /\b(add supply|additional mint|mint additional supply|mint more|mint more tokens|increase supply|increase token supply|mint authority|freeze authority|revoke authority|burn tokens|freeze tokens|change authority)\b/
    ],
    answer: "The only currently implemented post-creation write is conditional additional minting for a verified Classic SPL mint on Solana DevNet. It is enabled only when the selected live signer is the mint's current mint authority. Other token-management writes are not available in this implementation.",
    steps: [
      "Inspect the mint again to read its current finalized authority and supply.",
      "Select the live signer that matches the current mint authority.",
      "Review the exact amount, recipient, associated-token-account rent, network fee and signer balance.",
      "Sign only after the wallet shows the reviewed operation. Reconcile any uncertain result before trying again.",
      "Burn, freeze/unfreeze, authority transfer and metadata update operations are not currently supported."
    ],
    kind: "capability"
  },
  {
    id: "liquidity",
    priority: 8,
    title: "Simulation is not a live exchange",
    patterns: [
      /\b(liquidity|swap|dex|exchange|pool|trading|trade|slippage|market price)\b/
    ],
    answer: "The current liquidity tool is a local constant-product simulation using virtual reserves supplied by the user. It does not contact a DEX, create a pool, provide liquidity or execute a swap.",
    steps: [
      "Use the simulator only to explore modeled price impact and output.",
      "Treat the reserves and asset labels as simulation inputs, not verified market data.",
      "External DEX integration, pool creation, real liquidity and swap execution are not operational."
    ],
    kind: "capability"
  },
  {
    id: "fees-and-payments",
    priority: 10,
    title: "Network costs and service payments",
    patterns: [
      /\b(fee|fees|cost|price|payment|pay|checkout|purchase|rent|gas|sol)\b/
    ],
    answer: "For a supported DevNet token transaction, the selected wallet pays the blockchain's required rent and network fee after the user approves the transaction. Mainnet and Testnet issuance are unavailable, so no transaction fee can be quoted for those modes. Token Studio checkout and paid service fulfilment are not connected in this implementation.",
    steps: [
      "Review the exact network fee, required rent and total wallet balance in the transaction review.",
      "A missing or pending service price is unavailable, not zero.",
      "Do not assume a creator-declared reference price is an exchange quote or guaranteed sale price.",
      "Do not pay an external party based on an in-app preview."
    ],
    kind: "capability"
  },
  {
    id: "artwork-and-metadata",
    priority: 8,
    title: "Artwork and metadata availability",
    patterns: [
      /\b(artwork|logo|image|animation|metadata|uri|hosting|upload|pinning|ipfs)\b/
    ],
    answer: "This implementation accepts a user-supplied HTTPS metadata URI or no off-chain media. It does not upload, generate, host, pin or permanently publish artwork or metadata. Compatibility depends on the selected token standard and the available evidence.",
    steps: [
      "Use a metadata URI only when you control the resource and have checked that it is reachable.",
      "Review the selected Classic SPL + Metaplex metadata details.",
      "Do not assume that every wallet or third-party platform will display the same media."
    ],
    kind: "capability"
  },
  {
    id: "possible-platform-defect",
    priority: 11,
    title: "Possible Token Studio technical problem",
    patterns: [
      /\b(bug|malfunction|incorrect behavior|wrong balance|wrong result|platform error|service failure|button does not work|page does not work)\b/,
      /\b(token studio|this page|the interface|the form|the button|the composer|the asset workspace)\b.{0,60}\b(not working|stopped working|incorrect|broken|crashed|error)\b/,
      /\b(not working|stopped working|incorrect|broken|crashed|error)\b.{0,60}\b(token studio|this page|the interface|the form|the button|the composer|the asset workspace)\b/,
      /\b(token studio|this page|the interface|the form|the button|the composer|the asset workspace)\b.{0,80}\b(does not|doesn't|did not|didn't|cannot|can't|failed to|fails to)\b.{0,50}\b(show|display|load|save|open|respond|update|refresh|create|appear|work|list)\b/,
      /\b(does not|doesn't|did not|didn't|cannot|can't|failed to|fails to)\b.{0,50}\b(show|display|load|save|open|respond|update|refresh|create|appear|work|list)\b.{0,80}\b(token studio|this page|the interface|the form|the button|the composer|the asset workspace)\b/
    ],
    answer: "This may be a problem with Token Studio itself. I can help you identify the affected step and understand the error, but this preview has no connected internal technical-issue inbox. No ticket or report has been created or sent.",
    steps: [
      "Note the affected Token Studio feature and the selected network/mode.",
      "Keep the exact on-screen error text or non-sensitive error code.",
      "Do not include seed phrases, private keys, recovery secrets, authentication cookies or other credentials.",
      "If a transaction was signed, use transaction recovery guidance before repeating any operation."
    ],
    kind: "technical"
  }
]);

const QUICK_PROMPTS = Object.freeze([
  "Can I create a token on Mainnet?",
  "How do I create a DevNet token?",
  "My transaction is pending",
  "How do I save a project?",
  "Are swaps connected to a real DEX?"
]);

function normalizeQuestion(value) {
  if (typeof value !== "string") return "";
  return value.slice(0, 500).normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ").trim();
}

function scoreTopic(question, topic) {
  return topic.patterns.reduce((score, pattern) => score + (pattern.test(question) ? 1 : 0), 0);
}

function buildNetworkStatusAnswer() {
  const selectableChains = getSelectableChains().map((chain) => chain.label);
  const chainSummary = selectableChains.length ? selectableChains.join(", ") : "No chain adapter";
  const solana = getChainAdapter("solana");
  const devnetCapability = getNetworkCapability("solana", "devnet");
  const mainnetCapability = getNetworkCapability("solana", "mainnet");
  const testnetCapability = getNetworkCapability("solana", "testnet");
  const devnetSummary = devnetCapability === "gated-classic-spl-issuance-and-additional-mint"
    ? "Solana DevNet has the gated Classic SPL Token + Metaplex test-issuance path."
    : "Solana DevNet issuance is not enabled by the current capability registry.";
  const mainnetSummary = mainnetCapability === "read-only-gateway-pending-provider"
    ? "Mainnet is a configuration target only; its identity path is read-only and does not enable signing or issuance."
    : "Mainnet issuance is not enabled by the current capability registry.";
  const testnetSummary = testnetCapability === "configuration-only"
    ? "Testnet is configuration-only and has no qualified issuance path."
    : "Testnet issuance is not enabled by the current capability registry.";
  const standards = solana?.tokenStandards?.length ? solana.tokenStandards.join(", ") : "no qualified token standard";
  return `${chainSummary} is currently selectable. ${devnetSummary} The current DevNet token standard is ${standards}. ${mainnetSummary} ${testnetSummary}`;
}

export function getTokenStudioHelpPrompts() {
  return [...QUICK_PROMPTS];
}

export function answerTokenStudioHelp(input) {
  const question = normalizeQuestion(input);
  if (!question) {
    return {
      topic: "empty",
      title: "What would you like help with?",
      answer: "Ask about Token Studio's current Solana DevNet creation flow, network availability, wallets, projects, token inspection, fees, metadata or liquidity simulation.",
      steps: [],
      kind: "guidance"
    };
  }
  const ranked = HELP_TOPICS
    .map((topic, index) => ({ topic, index, score: scoreTopic(question, topic) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || (b.topic.priority ?? 0) - (a.topic.priority ?? 0) || a.index - b.index);
  const match = ranked[0]?.topic;
  if (!match) {
    return {
      topic: "outside-known-scope",
      title: "I don't have a verified answer for that yet",
      answer: "I use a small, local rule-and-knowledge set for Token Studio's verified current workflows. I did not send your question to an external AI service. Try a question about DevNet creation, Mainnet/Testnet availability, wallet roles, project saving, token inspection, transaction recovery, fees, metadata or the liquidity simulator.",
      steps: [],
      kind: "unknown"
    };
  }
  return {
    topic: match.id,
    title: match.title,
    answer: match.id === "network-status" ? buildNetworkStatusAnswer() : match.answer,
    steps: [...match.steps],
    kind: match.kind
  };
}

function appendMessage(log, role, text) {
  const item = document.createElement("div");
  item.className = "token-help-message token-help-message-" + role;
  const label = document.createElement("span");
  label.className = "token-help-message-label";
  label.textContent = role === "assistant" ? "NOVA · GOFAI HELP" : "YOU";
  const body = document.createElement("p");
  body.textContent = text;
  item.append(label, body);
  log.append(item);
  return item;
}

function appendAnswer(log, answer) {
  const item = document.createElement("article");
  item.className = "token-help-message token-help-message-assistant";
  const label = document.createElement("span");
  label.className = "token-help-message-label";
  label.textContent = "NOVA · GOFAI HELP";
  const title = document.createElement("h4");
  title.textContent = answer.title;
  const body = document.createElement("p");
  body.textContent = answer.answer;
  item.append(label, title, body);
  if (answer.steps.length) {
    const list = document.createElement("ol");
    answer.steps.forEach((step) => {
      const row = document.createElement("li");
      row.textContent = step;
      list.append(row);
    });
    item.append(list);
  }
  if (answer.kind === "technical") {
    const note = document.createElement("p");
    note.className = "token-help-technical-note";
    note.textContent = "No ticket has been submitted. Do not include wallet secrets or account credentials in this chat.";
    item.append(note);
  }
  log.append(item);
  return item;
}

function appendFeedback(log, status) {
  const wrapper = document.createElement("section");
  wrapper.className = "token-help-feedback";
  const satisfactionLabel = document.createElement("p");
  satisfactionLabel.textContent = "How satisfied are you with this answer?";
  const satisfactionActions = document.createElement("div");
  satisfactionActions.className = "token-help-feedback-actions";
  const resolutionLabel = document.createElement("p");
  resolutionLabel.textContent = "Was your problem resolved?";
  const resolutionActions = document.createElement("div");
  resolutionActions.className = "token-help-feedback-actions";
  const makeChoice = (label, value, field) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      if (button.disabled) return;
      const destination = field === "satisfaction" ? satisfactionActions : resolutionActions;
      Array.from(destination.querySelectorAll("button")).forEach((control) => { control.disabled = true; });
      status.textContent = "Thanks. Feedback is local to this open page only; it is not saved or sent to AstroCrown in this preview.";
      if (field === "satisfaction") {
        wrapper.dataset.satisfaction = value;
      } else {
        wrapper.dataset.resolved = value;
      }
    });
    return button;
  };
  satisfactionActions.append(
    makeChoice("Satisfied", "satisfied", "satisfaction"),
    makeChoice("Partly", "partly", "satisfaction"),
    makeChoice("Not satisfied", "not-satisfied", "satisfaction")
  );
  resolutionActions.append(
    makeChoice("Yes", "yes", "resolved"),
    makeChoice("No", "no", "resolved")
  );
  wrapper.append(satisfactionLabel, satisfactionActions, resolutionLabel, resolutionActions);
  log.append(wrapper);
}

export function initializeTokenStudioHelp(root = document) {
  if (!root || typeof root.querySelector !== "function") return false;
  const launcher = root.querySelector("#token-help-launcher");
  const panel = root.querySelector("#token-help-panel");
  const closeButton = root.querySelector("#token-help-close");
  const form = root.querySelector("#token-help-form");
  const input = root.querySelector("#token-help-input");
  const log = root.querySelector("#token-help-log");
  const status = root.querySelector("#token-help-status");
  const quickPrompts = root.querySelector("#token-help-prompts");
  if (!launcher || !panel || !closeButton || !form || !input || !log || !status || !quickPrompts) return false;

  const openPanel = () => {
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    input.focus();
  };
  const closePanel = () => {
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  };
  const send = (question) => {
    const value = String(question ?? "").trim().slice(0, 500);
    if (!value) {
      status.textContent = "Enter a question first.";
      input.focus();
      return;
    }
    appendMessage(log, "user", value);
    appendAnswer(log, answerTokenStudioHelp(value));
    appendFeedback(log, status);
    input.value = "";
    status.textContent = "Local guidance only. This conversation is not saved or transmitted.";
    log.scrollTop = log.scrollHeight;
  };

  launcher.addEventListener("click", () => panel.hidden ? openPanel() : closePanel());
  closeButton.addEventListener("click", closePanel);
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      event.preventDefault();
      closePanel();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    send(input.value);
  });
  quickPrompts.addEventListener("click", (event) => {
    const button = event.target?.closest?.("button[data-help-prompt]");
    if (button && quickPrompts.contains(button)) send(button.dataset.helpPrompt);
  });
  return true;
}
