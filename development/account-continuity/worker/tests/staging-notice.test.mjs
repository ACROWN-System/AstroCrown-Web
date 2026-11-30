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
  assert.match(html, /illustrative sample data/);
  assert.match(html, /not a live market feed/);
  assert.match(html, /ACROWN Launch Day has not yet occurred/);
  assert.match(html, /This page does not provide live market data, swap or trade execution/);
  assert.match(html, /qualifying payment acceptance remains disabled/);
  assert.match(html, /Staging accounts and test records may be reset or deleted/);
  assert.match(html, /may be read, copied, saved, screenshotted, indexed, quoted or redistributed/);
  assert.match(html, /real credentials, personal, identifying, sensitive, confidential or third-party information/);
  assert.match(html, /separate disposable wallet without valuable assets/);
  assert.match(html, /seed phrase, private key or recovery phrase/);

  assert.doesNotMatch(html, /TEST NETWORKS ONLY/);
  assert.doesNotMatch(html, /LIVE PUBLIC TEST ENVIRONMENT/);
  assert.doesNotMatch(html, /Visual review build/);
});

test("staging safety notice is a mandatory first-visit gate with server acknowledgement", async () => {
  const html = await readFile(outputPath, "utf8");

  assert.match(html, /<dialog id="page-status-notice"/);
  assert.match(html, /data-page-status-dialog/);
  assert.match(html, /data-page-status-actions/);
  assert.match(html, /id="market-discovery-status-ack" type="checkbox" data-page-status-ack/);
  assert.match(html, /data-page-status-continue disabled/);
  assert.match(html, /Continue to Market Discovery/);
  assert.match(html, /astro-page-notice-version" content="market-discovery-2026-12-01-v2"/);
  assert.match(html, /astro-staging-ack-version" content="2026-12-01-public-staging-v2"/);
  const configMarker = '<script type="application/json" id="astro-page-status-config">';
  const configStart = html.indexOf(configMarker);
  const configEnd = html.indexOf("</script>", configStart);
  assert.ok(configStart >= 0 && configEnd > configStart, "Missing page-status config.");
  const statusConfig = JSON.parse(html.slice(configStart + configMarker.length, configEnd));
  assert.equal(statusConfig.environment, "STAGING");
  assert.equal(statusConfig.actionCapabilities.find((action) => action.id === "wallet-account-entry").state, "TEST_ONLY");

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
