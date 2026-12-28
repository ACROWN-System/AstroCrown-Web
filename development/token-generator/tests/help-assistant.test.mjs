import assert from "node:assert/strict";
import test from "node:test";
import {
  answerTokenStudioHelp,
  getTokenStudioHelpPrompts
} from "../help-assistant.mjs";
import { inferTokenStudioHelpIntent } from "../help-reasoner.mjs";

test("symbolic inference derives an additional-mint intent from DevNet context", () => {
  const result = inferTokenStudioHelpIntent("Can I mint more tokens on DevNet?");
  assert.equal(result.intent, "intent.token-management");
  assert.ok(result.facts.includes("network.devnet"));
  assert.ok(result.facts.includes("authority.mint-required"));
  assert.ok(result.firedRules.includes("TS-HLP-003-additional-mint"));
});

test("symbolic inference prioritizes uncertain signed transactions", () => {
  const result = inferTokenStudioHelpIntent("My transaction was signed but is still pending");
  assert.equal(result.intent, "intent.transaction-recovery");
  assert.ok(result.facts.includes("risk.duplicate-submission"));
});

test("symbolic inference distinguishes Mainnet creation from the DevNet workflow", () => {
  const result = inferTokenStudioHelpIntent("Can I create a token on Mainnet?");
  assert.equal(result.intent, "intent.network-status");
  assert.ok(result.facts.includes("capability.mainnet-issuance-unavailable"));
  assert.ok(!result.facts.includes("intent.create-devnet-token"));
});

test("symbolic inference distinguishes a platform defect from a user's wallet problem", () => {
  const product = inferTokenStudioHelpIntent("Token Studio does not show my DevNet token after creation");
  const wallet = inferTokenStudioHelpIntent("My wallet is broken and cannot connect");
  assert.equal(product.intent, "intent.possible-platform-defect");
  assert.equal(wallet.intent, "intent.wallet-roles");
  assert.ok(!wallet.facts.includes("intent.possible-platform-defect"));
});

test("symbolic inference routes unsupported token controls to the management boundary", () => {
  for (const query of ["Can I burn tokens?", "How do I freeze a token?", "Can I transfer the mint authority?"]) {
    const result = inferTokenStudioHelpIntent(query);
    assert.equal(result.intent, "intent.token-management", query);
    assert.ok(result.facts.includes("capability.token-management-write-unavailable"), query);
  }
});

test("symbolic inference is bounded and returns no intent for unknown input", () => {
  assert.equal(inferTokenStudioHelpIntent("I would prefer a different theme").intent, null);
  const oversized = inferTokenStudioHelpIntent("transaction pending ".repeat(1000));
  assert.ok(oversized.normalizedLength <= 500);
  assert.ok(oversized.facts.length <= 64);
});

test("a fixed-supply initial mint is not confused with additional minting", () => {
  const answer = answerTokenStudioHelp("How do I mint a token with a fixed supply?");
  assert.equal(answer.topic, "create-devnet-token");
  assert.match(answer.answer, /Classic SPL fungible token/i);
});

test("initial mint-token phrasing selects creation rather than additional-supply management", () => {
  const answer = answerTokenStudioHelp("How do I mint a token on DevNet?");
  assert.equal(answer.topic, "create-devnet-token");
});

test("add-supply phrasing selects the authority-gated management flow", () => {
  const answer = answerTokenStudioHelp("Can I add supply on DevNet?");
  assert.equal(answer.topic, "additional-mint");
  assert.match(answer.answer, /current mint authority/i);
});

test("answer knowledge carries source references and symbolic inference provenance", () => {
  const answer = answerTokenStudioHelp("How do I save and export a project?");
  assert.ok(answer.evidenceRefs.includes("project-workspace.mjs"));
  assert.ok(answer.reasoning.inferredFacts.includes("intent.project-continuity"));
  assert.ok(answer.reasoning.firedRules.includes("TS-HLP-011-project-continuity"));
});

test("quick prompts are a small immutable, local help entry point", () => {
  const prompts = getTokenStudioHelpPrompts();
  assert.ok(prompts.length >= 4);
  assert.ok(prompts.some((prompt) => /DevNet/i.test(prompt)));
  prompts.push("mutated");
  assert.ok(!getTokenStudioHelpPrompts().includes("mutated"));
});

test("empty input returns a bounded topic guide", () => {
  const answer = answerTokenStudioHelp("   ");
  assert.equal(answer.topic, "empty");
  assert.match(answer.answer, /Solana DevNet/i);
  assert.deepEqual(answer.steps, []);
});

test("network guidance clearly separates DevNet, Mainnet and Testnet capability", () => {
  const answer = answerTokenStudioHelp("Can I use Mainnet or Testnet?");
  assert.equal(answer.topic, "network-status");
  assert.match(answer.answer, /Solana is currently selectable/i);
  assert.match(answer.answer, /DevNet has the gated/i);
  assert.match(answer.answer, /Mainnet is a configuration target only/i);
  assert.match(answer.answer, /Testnet is configuration-only/i);
});

test("Mainnet creation questions are answered with availability, not DevNet instructions", () => {
  const answer = answerTokenStudioHelp("Can I create a token on Mainnet?");
  assert.equal(answer.topic, "network-status");
  assert.match(answer.answer, /Mainnet is a configuration target only/i);
});

test("additional-mint requests outrank generic DevNet network matches", () => {
  const answer = answerTokenStudioHelp("Can I mint more tokens on DevNet?");
  assert.equal(answer.topic, "additional-mint");
  assert.match(answer.answer, /current mint authority/i);
});

test("token creation guidance requires explicit DevNet identity, wallet selection and review", () => {
  const answer = answerTokenStudioHelp("How do I create a token?");
  assert.equal(answer.topic, "create-devnet-token");
  assert.ok(answer.steps.some((step) => /verify.*identity/i.test(step)));
  assert.ok(answer.steps.some((step) => /review.*rent/i.test(step)));
  assert.ok(answer.steps.some((step) => /final wallet signature/i.test(step)));
});

test("transaction uncertainty guidance prevents duplicate submission", () => {
  const answer = answerTokenStudioHelp("My transaction is pending after the wallet signed");
  assert.equal(answer.topic, "transaction-recovery");
  assert.match(answer.answer, /Do not create the token again/i);
  assert.ok(answer.steps.some((step) => /reconcil/i.test(step)));
});

test("wallet guidance distinguishes owner, signer, recipient and authority roles", () => {
  const answer = answerTokenStudioHelp("What is the difference between my Account owner and wallet signer?");
  assert.equal(answer.topic, "wallet-roles");
  assert.match(answer.answer, /distinct/i);
  assert.ok(answer.steps.some((step) => /recipient/i.test(step)));
  assert.ok(answer.steps.some((step) => /seed phrase/i.test(step)));
});

test("project guidance discloses browser-local-only continuity", () => {
  const answer = answerTokenStudioHelp("How do I save and export a project?");
  assert.equal(answer.topic, "project-continuity");
  assert.match(answer.answer, /this browser only/i);
  assert.ok(answer.steps.some((step) => /Token Blueprint/i.test(step)));
});

test("asset inspection and balance guidance is read-only", () => {
  const answer = answerTokenStudioHelp("How can I inspect a mint and check a public owner balance?");
  assert.equal(answer.topic, "inspect-token");
  assert.match(answer.answer, /read-only lookups/i);
  assert.match(answer.answer, /do not connect a wallet/i);
});

test("additional mint guidance is authority-gated and disclaims unsupported writes", () => {
  const answer = answerTokenStudioHelp("Can I mint more tokens or transfer authority?");
  assert.equal(answer.topic, "additional-mint");
  assert.match(answer.answer, /current mint authority/i);
  assert.ok(answer.steps.some((step) => /not currently supported/i.test(step)));
});

test("liquidity guidance distinguishes simulator from a real DEX", () => {
  const answer = answerTokenStudioHelp("Can I swap using the liquidity pool?");
  assert.equal(answer.topic, "liquidity");
  assert.match(answer.answer, /local constant-product simulation/i);
  assert.match(answer.answer, /does not contact a DEX/i);
});

test("fee questions take precedence over broad network mentions and disclose unavailable Mainnet fees", () => {
  const answer = answerTokenStudioHelp("What is the Mainnet transaction fee?");
  assert.equal(answer.topic, "fees-and-payments");
  assert.match(answer.answer, /no transaction fee can be quoted for those modes/i);
});

test("cost guidance does not imply checkout or zero prices", () => {
  const answer = answerTokenStudioHelp("How much is the service price and gas fee?");
  assert.equal(answer.topic, "fees-and-payments");
  assert.match(answer.answer, /checkout and paid service fulfilment are not connected/i);
  assert.match(answer.steps[1], /unavailable, not zero/i);
});

test("artwork guidance discloses the no-upload/no-hosting boundary", () => {
  const answer = answerTokenStudioHelp("Can I upload a logo and host metadata?");
  assert.equal(answer.topic, "artwork-and-metadata");
  assert.match(answer.answer, /does not upload, generate, host, pin/i);
});

test("a possible platform defect is not misrepresented as a submitted ticket", () => {
  const answer = answerTokenStudioHelp("Token Studio has a bug and the page is broken");
  assert.equal(answer.topic, "possible-platform-defect");
  assert.match(answer.answer, /no connected internal technical-issue inbox/i);
  assert.match(answer.answer, /No ticket or report has been created or sent/i);
  assert.ok(answer.steps.some((step) => /private keys/i.test(step)));
});

test("ordinary unresolved or out-of-scope questions do not automatically become technical incidents", () => {
  const answer = answerTokenStudioHelp("I don't like this option, can it be easier?");
  assert.equal(answer.topic, "outside-known-scope");
  assert.doesNotMatch(answer.answer, /ticket|bug|incident/i);
});

test("missing Token Studio result phrasing is recognized as a possible defect", () => {
  const answer = answerTokenStudioHelp("Token Studio does not show my DevNet token after creation");
  assert.equal(answer.topic, "possible-platform-defect");
  assert.match(answer.answer, /No ticket or report has been created or sent/i);
});

test("platform save and wallet-integration failures are recognized as possible defects", () => {
  for (const question of [
    "Token Studio won't save my project",
    "The Token Studio page is not loading",
    "Token Studio cannot connect wallet"
  ]) {
    assert.equal(answerTokenStudioHelp(question).topic, "possible-platform-defect", question);
  }
});

test("a user's own wallet malfunction is not misclassified as an AstroCrown defect", () => {
  const answer = answerTokenStudioHelp("My wallet is broken and I cannot connect it");
  assert.notEqual(answer.topic, "possible-platform-defect");
});

test("platform-specific malfunction wording is recognized as a possible defect", () => {
  const answer = answerTokenStudioHelp("The Token Studio button is broken and does not respond");
  assert.equal(answer.topic, "possible-platform-defect");
});

test("unexpected input types and oversized questions remain bounded", () => {
  const wrongType = answerTokenStudioHelp({ question: "create a token" });
  assert.equal(wrongType.topic, "empty");
  const huge = answerTokenStudioHelp("x".repeat(10000));
  assert.equal(huge.topic, "outside-known-scope");
});
