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

test("the ordinary Account dashboard has no premature Token Studio card", () => {
  assert.doesNotMatch(accountUi, /Token Studio|token-studio|token-generator/i);
  assert.match(homeHtml, /id="account-dashboard-content"/);
  assert.match(tokenStudioHtml, /id="account-dashboard-content"/);
});
