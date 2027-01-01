import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(testDirectory, "../../..");

const [homeHtml, tokenStudioHtml, accountUi] = await Promise.all([
  readFile(resolve(repositoryRoot, "development/index.html"), "utf8"),
  readFile(resolve(repositoryRoot, "development/token-generator/index.html"), "utf8"),
  readFile(resolve(repositoryRoot, "development/account-continuity/prototype/account-ui.js"), "utf8")
]);

function extractSharedHeader(html, pageName) {
  const start = html.indexOf('<header class="site-header">');
  assert.notEqual(start, -1, pageName + " must contain the shared header.");
  const end = html.indexOf("</header>", start);
  assert.notEqual(end, -1, pageName + " shared header must close.");
  return html.slice(start, end + "</header>".length);
}

test("Market Discovery and Token Studio expose the same shared navigation entries", () => {
  const homeHeader = extractSharedHeader(homeHtml, "Market Discovery");
  const tokenHeader = extractSharedHeader(tokenStudioHtml, "Token Studio");
  const entries = (header) => [...header.matchAll(
    /<button class="nav-trigger"[^>]*data-menu="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g
  )].map((match) => ({
    id: match[1],
    label: match[2].replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim()
  }));
  assert.deepEqual(entries(tokenHeader), entries(homeHeader));
  assert.doesNotMatch(homeHeader, /Token Studio|token-generator\/|studio-menu/i);
  assert.doesNotMatch(tokenHeader, /Token Studio|token-generator\/|studio-menu/i);
});

test("the Account dashboard exposes the private Development Workspace only after server authorization", () => {
  assert.match(accountUi, /account-development-workspace-card/);
  assert.match(accountUi, /accountState\.developmentWorkspaceAccess !== true/);
  assert.match(accountUi, /data-account-feature="development-workspace"/);
  assert.match(accountUi, /accountWorkspaceId/);
  assert.match(accountUi, /development-workspace\//);
  assert.doesNotMatch(accountUi, /account-token-studio-card/);
  assert.doesNotMatch(accountUi, /href="\.\/token-generator\//);
  assert.match(homeHtml, /id="token-studio-development-page"/);
  assert.match(homeHtml, /Token Studio is in active development/);
  assert.match(homeHtml, /Not yet publicly available/);
  assert.match(homeHtml, /href="#account">Return to User dashboard<\/a>/);
  assert.match(homeHtml, /id="account-dashboard-content"/);
  assert.match(tokenStudioHtml, /id="account-dashboard-content"/);
});
