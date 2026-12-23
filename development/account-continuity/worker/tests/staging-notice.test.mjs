import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";

const testDirectory = dirname(fileURLToPath(import.meta.url));
const workerRoot = resolve(testDirectory, "..");
const outputPath = resolve(workerRoot, "public", "index.html");

before(() => {
  execFileSync(
    process.execPath,
    [resolve(workerRoot, "scripts", "build-staging-site.mjs")],
    { cwd: workerRoot, stdio: "pipe" },
  );
});

test("staging artifact publishes the page-specific Market Discovery notice", async () => {
  const html = await readFile(outputPath, "utf8");

  assert.match(html, /STAGING · PRE-LAUNCH · ILLUSTRATIVE MARKET DATA/);
  assert.match(html, /astro-page-id" content="market-discovery"/);
  assert.match(html, /Market Discovery is a pre-launch preview/);
  const statusMarker = '<script type="application/json" id="astro-page-status-config">';
  const statusStart = html.indexOf(statusMarker);
  const statusEnd = html.indexOf("</script>", statusStart);
  assert.ok(statusStart >= 0 && statusEnd > statusStart, "Missing staging page-status source of truth.");
  const pageStatus = JSON.parse(html.slice(statusStart + statusMarker.length, statusEnd));
  assert.match(pageStatus.readinessDescription, /illustrative.*not a live or verified market feed/i);
  assert.match(pageStatus.launchDescription, /ACROWN Launch Day/);
  assert.ok(pageStatus.restrictedActions.some((action) => /Genesis qualifying payments are not accepted/i.test(action)));
  assert.ok(pageStatus.restrictedActions.some((action) => /Swap, trade execution, deposits, withdrawals, transfers and payments are disabled/i.test(action)));
  assert.match(pageStatus.privacyText, /explicitly synthetic qualification fixtures may expire or be cleared/i);
  assert.match(pageStatus.privacyText, /Permanent wallet-owned AstroCrown account identities/i);
  assert.match(pageStatus.privacyText, /Where an account owner separately enrols in Genesis, the resulting Genesis profile/i);
  assert.match(pageStatus.privacyText, /production data-promotion process/i);
  assert.match(pageStatus.privacyText, /Do not submit unrelated personal, confidential or sensitive information/i);
  assert.match(pageStatus.warningText, /Creating an AstroCrown account has no registration fee/i);
  assert.match(pageStatus.warningText, /does not enrol the user in Genesis/i);
  assert.match(pageStatus.warningText, /separate process available on the dedicated Genesis page/i);
  assert.doesNotMatch(pageStatus.warningText, /minimum qualifying USDT acquisition|multiplier rules|purchase allowance|Genesis Member/i);
  assert.match(pageStatus.warningText, /permanent owner identity/i);
  assert.match(pageStatus.warningText, /wallet you intend to keep as that account’s primary wallet/i);
  assert.doesNotMatch(pageStatus.warningText, /disposable wallet|disposable account/i);
  assert.match(pageStatus.warningText, /off-chain message only/i);
  assert.match(pageStatus.warningText, /seed phrase, private key or recovery phrase/i);

  assert.doesNotMatch(html, /TEST NETWORKS ONLY/);
  assert.doesNotMatch(html, /LIVE PUBLIC TEST ENVIRONMENT/);
  assert.doesNotMatch(html, /Visual review build/);
  assert.doesNotMatch(html, /id="account-dashboard-home"|Return to homepage/i);
});

test("Coming Soon routes do not show a return-to-home control", async () => {
  const comingSoon = await readFile(resolve(workerRoot, "public", "coming-soon.html"), "utf8");
  const statusMarker = '<script type="application/json" id="astro-page-status-config">';
  const statusStart = comingSoon.indexOf(statusMarker);
  const statusEnd = comingSoon.indexOf("</script>", statusStart);
  assert.ok(statusStart >= 0 && statusEnd > statusStart, "Missing Coming Soon page-status source of truth.");
  const pageStatus = JSON.parse(comingSoon.slice(statusStart + statusMarker.length, statusEnd));

  assert.doesNotMatch(comingSoon, /coming-soon-home|page-status-leave|Return to AstroCrown Market Discovery|Return to Market Discovery|href=["']\\.\\/index\\.html["']/i);
  assert.ok(!pageStatus.availableActions.some((action) => /return.*market discovery|home page/i.test(action)));
  assert.ok(!pageStatus.actionCapabilities.some((action) => action.id === "return-home"));
});

test("staging safety notice is a mandatory first-visit gate with server acknowledgement", async () => {
  const html = await readFile(outputPath, "utf8");

  assert.match(html, /<dialog id="page-status-notice"/);
  assert.match(html, /data-page-status-dialog/);
  assert.match(html, /data-page-status-actions/);
  assert.match(html, /id="market-discovery-status-ack" type="checkbox" data-page-status-ack/);
  assert.match(html, /data-page-status-continue disabled/);
  assert.match(html, /Continue to Market Discovery/);
  assert.match(html, /astro-page-notice-version" content="market-discovery-2026-12-01-v4"/);
  assert.match(html, /astro-staging-ack-version" content="2026-12-01-public-staging-v4"/);
  const configMarker = '<script type="application/json" id="astro-page-status-config">';
  const configStart = html.indexOf(configMarker);
  const configEnd = html.indexOf("</script>", configStart);
  assert.ok(configStart >= 0 && configEnd > configStart, "Missing page-status config.");
  const statusConfig = JSON.parse(html.slice(configStart + configMarker.length, configEnd));
  assert.equal(statusConfig.environment, "STAGING");
  const accountCapability = statusConfig.actionCapabilities.find((action) => action.id === "wallet-account-entry");
  assert.equal(accountCapability.state, "ENABLED");
  assert.match(accountCapability.detail, /permanent wallet-owned AstroCrown account/i);
  assert.match(accountCapability.detail, /Genesis mainnet payment acceptance is not open yet/i);
  assert.match(accountCapability.detail, /production data promotion remains a separate release gate/i);

  const sharedScript = await readFile(resolve(workerRoot, "public", "page-status-notice.js"), "utf8");
  assert.match(sharedScript, /dialog\.addEventListener\("cancel"/);
  assert.match(sharedScript, /checkbox\.addEventListener\("change"/);
  assert.match(sharedScript, /fetch\("\/api\/staging\/acknowledge"/);
  assert.match(sharedScript, /page-status:/);
  assert.match(sharedScript, /openModal\(\);/);
  assert.match(sharedScript, /actionCapabilities/);
  assert.match(sharedScript, /failClosed/);
  assert.match(html, /href="#page-status-notice"/);
});
