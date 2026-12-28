import assert from "node:assert/strict";
import test from "node:test";
import {
  answerTokenStudioHelp,
  getTokenStudioHelpPrompts
} from "../help-assistant.mjs";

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
  assert.ok(answer.steps.some((step) => /reconciled/i.test(step)));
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
