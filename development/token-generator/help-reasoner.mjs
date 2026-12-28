/**
 * Bounded symbolic inference for Token Studio self-service help.
 *
 * This is a domain-specific GOFAI production system: it extracts lexical facts,
 * applies a closed set of forward-chaining rules, and selects only a pre-authored
 * answer backed by Token Studio's current product knowledge. It has no network,
 * storage, model, wallet, or transaction capabilities.
 */

const MAX_QUESTION_LENGTH = 500;
const MAX_INFERENCE_PASSES = 8;
const MAX_FACTS = 64;

const LEXICON = Object.freeze([
  ["entity.token", ["token", "tokens", "coin", "coins", "asset", "assets", "mint", "mints"]],
  ["action.create", ["create", "creates", "creating", "make", "making", "deploy", "deploying", "launch", "launching", "issue", "issuing", "generate", "generating"]],
  ["action.mint", ["mint", "mints", "minting", "minted", "add supply", "increase supply", "mint additional supply", "mint more supply"]],
  ["modifier.additional", ["additional", "extra", "more", "another", "increase", "increased", "top up", "top-up", "add supply", "increase supply"]],
  ["entity.supply", ["supply", "total supply", "token supply"]],
  ["entity.token-management", ["burn", "burning", "burn token", "burn tokens", "freeze", "freezing", "freeze token", "freeze tokens", "unfreeze", "thaw", "transfer authority", "transfer the authority", "transfer mint authority", "transfer the mint authority", "revoke authority", "revoke mint authority", "revoke the mint authority", "change authority", "change the mint authority", "update metadata", "metadata update"]],
  ["entity.transaction", ["transaction", "transactions", "signature", "signatures", "broadcast", "submission", "submitted transaction", "tx"]],
  ["state.pending", ["pending", "stuck", "delayed", "uncertain", "unknown status", "not finalized", "not finalised", "not confirmed", "timed out", "timeout"]],
  ["state.signed", ["signed", "wallet signed", "signed in my wallet", "approved in wallet"]],
  ["state.submitted", ["submitted", "broadcast", "sent the transaction", "sent it"]],
  ["entity.network", ["network", "networks", "chain", "cluster", "mainnet", "main net", "testnet", "test net", "devnet", "dev net"]],
  ["network.mainnet", ["mainnet", "main net"]],
  ["network.testnet", ["testnet", "test net"]],
  ["network.devnet", ["devnet", "dev net"]],
  ["entity.wallet", ["wallet", "wallets", "signer", "signers", "fee payer", "metamask", "tronlink", "phantom", "coinbase wallet"]],
  ["role.wallet", ["owner", "signer", "payer", "recipient", "authority", "authorities", "connected account", "wallet standard"]],
  ["entity.project", ["project", "projects", "draft", "drafts", "blueprint", "archive", "restore"]],
  ["action.inspect", ["inspect", "inspection", "check balance", "balance", "lookup", "look up", "view mint", "mint address", "owner address", "asset workspace"]],
  ["entity.fee", ["fee", "fees", "cost", "price", "payment", "pay", "checkout", "purchase", "rent", "gas", "sol"]],
  ["entity.liquidity", ["liquidity", "swap", "swaps", "dex", "exchange", "pool", "trading", "trade", "slippage", "market price"]],
  ["entity.metadata", ["artwork", "logo", "image", "animation", "metadata", "uri", "hosting", "upload", "pinning", "ipfs"]],
  ["subject.platform", ["token studio", "this page", "the page", "the interface", "the form", "the button", "the composer", "the asset workspace"]],
  ["subject.wallet", ["my wallet", "the wallet", "wallet extension", "wallet connection", "wallet provider"]],
  ["symptom.failure", ["bug", "malfunction", "incorrect behavior", "wrong balance", "wrong result", "platform error", "service failure", "button does not work", "page does not work", "not working", "isn't working", "is not working", "stopped working", "incorrect", "broken", "crashed", "error", "does not show", "doesn't show", "did not show", "didn't show", "does not display", "doesn't display", "cannot display", "can't display", "failed to load", "fails to load", "not loading", "won't load", "will not load", "does not respond", "doesn't respond", "not responding", "won't respond", "will not respond", "failed to save", "cannot save", "can't save", "won't save", "will not save", "not saving", "does not open", "doesn't open", "cannot open", "can't open", "won't open", "will not open", "not opening", "doesn't update", "does not update", "cannot connect wallet", "can't connect wallet", "wallet connection failed", "provider request failed"]]
]);

const INFERENCE_RULES = Object.freeze([
  {
    id: "TS-HLP-001-uncertain-transaction",
    all: ["entity.transaction", "state.pending"],
    none: [],
    derive: ["intent.transaction-recovery", "risk.duplicate-submission"]
  },
  {
    id: "TS-HLP-002-platform-defect",
    all: ["subject.platform", "symptom.failure"],
    none: ["subject.wallet"],
    derive: ["intent.possible-platform-defect", "issue.requires-diagnostic-review"]
  },
  {
    id: "TS-HLP-003-additional-mint",
    all: ["action.mint"],
    any: ["modifier.additional", "entity.supply"],
    none: [],
    derive: ["intent.token-management", "authority.mint-required"]
  },
  {
    id: "TS-HLP-003B-unsupported-token-management",
    any: ["entity.token-management"],
    none: [],
    derive: ["intent.token-management", "capability.token-management-write-unavailable"]
  },
  {
    id: "TS-HLP-004-mainnet-creation-is-network-status",
    all: ["entity.token", "network.mainnet"],
    any: ["action.create", "action.mint"],
    none: [],
    derive: ["intent.network-status", "capability.mainnet-issuance-unavailable"]
  },
  {
    id: "TS-HLP-005-testnet-creation-is-network-status",
    all: ["entity.token", "network.testnet"],
    any: ["action.create", "action.mint"],
    none: [],
    derive: ["intent.network-status", "capability.testnet-issuance-unavailable"]
  },
  {
    id: "TS-HLP-006-devnet-token-creation",
    all: ["entity.token"],
    any: ["action.create", "action.mint"],
    none: ["intent.token-management", "network.mainnet", "network.testnet", "role.wallet"],
    derive: ["intent.create-devnet-token"]
  },
  {
    id: "TS-HLP-007-cost-and-payment",
    all: ["entity.fee"],
    none: [],
    derive: ["intent.fees-and-payments"]
  },
  {
    id: "TS-HLP-008-network-availability",
    any: ["entity.network"],
    none: ["intent.token-management", "intent.create-devnet-token"],
    derive: ["intent.network-status"]
  },
  {
    id: "TS-HLP-009-token-inspection",
    any: ["action.inspect"],
    none: [],
    derive: ["intent.inspect-token"]
  },
  {
    id: "TS-HLP-010-wallet-roles",
    any: ["entity.wallet", "role.wallet"],
    none: [],
    derive: ["intent.wallet-roles"]
  },
  {
    id: "TS-HLP-011-project-continuity",
    any: ["entity.project"],
    none: [],
    derive: ["intent.project-continuity"]
  },
  {
    id: "TS-HLP-012-liquidity-simulation",
    any: ["entity.liquidity"],
    none: [],
    derive: ["intent.liquidity"]
  },
  {
    id: "TS-HLP-013-artwork-metadata",
    any: ["entity.metadata"],
    none: [],
    derive: ["intent.artwork-and-metadata"]
  }
]);

const INTENT_PRIORITY = Object.freeze([
  "intent.transaction-recovery",
  "intent.possible-platform-defect",
  "intent.token-management",
  "intent.fees-and-payments",
  "intent.network-status",
  "intent.inspect-token",
  "intent.create-devnet-token",
  "intent.wallet-roles",
  "intent.project-continuity",
  "intent.liquidity",
  "intent.artwork-and-metadata"
]);

function normalizeQuestion(value) {
  if (typeof value !== "string") return "";
  return value.slice(0, MAX_QUESTION_LENGTH)
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasPhrase(question, phrase) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp("(^|[^\\p{L}\\p{N}])" + escaped + "($|[^\\p{L}\\p{N}])", "u").test(question);
}

function addFact(memory, fact, evidence) {
  if (memory.has(fact)) return false;
  if (memory.size >= MAX_FACTS) return false;
  memory.set(fact, evidence);
  return true;
}

function ruleMatches(rule, memory) {
  const hasAll = (rule.all ?? []).every((fact) => memory.has(fact));
  const hasAny = !rule.any?.length || rule.any.some((fact) => memory.has(fact));
  const hasNone = !(rule.none ?? []).some((fact) => memory.has(fact));
  return hasAll && hasAny && hasNone;
}

/**
 * Infer one bounded help intent from a user question.
 * The result includes fact provenance and fired rule identifiers for tests/audit.
 */
export function inferTokenStudioHelpIntent(input) {
  const question = normalizeQuestion(input);
  if (!question) {
    return Object.freeze({
      intent: null,
      facts: [],
      firedRules: [],
      evidence: {},
      normalizedLength: 0
    });
  }

  const memory = new Map();
  for (const [fact, phrases] of LEXICON) {
    for (const phrase of phrases) {
      if (hasPhrase(question, phrase)) {
        memory.set(fact, phrase);
        break;
      }
    }
  }

  const firedRules = [];
  for (let pass = 0; pass < MAX_INFERENCE_PASSES; pass += 1) {
    let changed = false;
    for (const rule of INFERENCE_RULES) {
      if (!ruleMatches(rule, memory)) continue;
      let derived = false;
      for (const fact of rule.derive) {
        derived = addFact(memory, fact, rule.id) || derived;
      }
      if (derived) {
        changed = true;
        if (!firedRules.includes(rule.id)) firedRules.push(rule.id);
      }
    }
    if (!changed) break;
  }

  const intent = INTENT_PRIORITY.find((fact) => memory.has(fact)) ?? null;
  const evidence = Object.fromEntries(memory);
  return Object.freeze({
    intent,
    facts: [...memory.keys()],
    firedRules,
    evidence,
    normalizedLength: question.length
  });
}
