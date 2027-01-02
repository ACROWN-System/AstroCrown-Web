import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const deployment = await readFile(
  new URL("../scripts/deploy-staging.mjs", import.meta.url),
  "utf8",
);
const worker = await readFile(
  new URL("../src/index.js", import.meta.url),
  "utf8",
);
const wranglerConfig = JSON.parse(await readFile(
  new URL("../wrangler.jsonc", import.meta.url),
  "utf8",
));

const homepageSource = await readFile(
  new URL("../../../index.html", import.meta.url),
  "utf8",
);


const stagingBrowserQualification = await readFile(
  new URL("../scripts/test-token-studio-staging-browser-qualification.py", import.meta.url),
  "utf8",
);

const walletFamilies = [
  "evm-eoa",
  "solana-wallet-standard",
  "bitcoin-browser-wallet",
  "tronlink-browser-wallet",
];

test("public staging binds only the Account D1 and omits the persistent Genesis Programme database", () => {
  assert.equal(wranglerConfig.env.staging.d1_databases.length, 1);
  assert.deepEqual(wranglerConfig.env.staging.d1_databases.map((binding) => binding.binding), ["DB"]);
  assert.equal(wranglerConfig.env.staging.d1_databases[0].database_name, "acrown-account-staging");
  assert.doesNotMatch(deployment, /ASTROCROWN_SUPPORTERS_D1_DATABASE_ID|resolveSupportersDatabase|supportersDatabaseName|supportersDatabaseId/);
  assert.match(deployment, /Genesis status because no programme database is bound/);
  assert.match(deployment, /publicGenesisStatus\.status !== 503/);
  assert.match(deployment, /Genesis profile API must fail closed/);
  assert.match(deployment, /anonymousGenesisProfile\.status !== 503/);
  assert.match(deployment, /api\/genesis\/enrol\/challenge/);
  assert.match(deployment, /disabledGenesisWrite\.status !== 503/);
});

test("remote staging status smoke check matches the qualified four-family account contract", () => {
  assert.match(worker, /walletAuthFamily: "qualified-multi-family"/);
  assert.match(worker, /walletAuthFamilies: \["evm-eoa", "solana-wallet-standard", "bitcoin-browser-wallet", "tronlink-browser-wallet"\]/);
  assert.match(deployment, /status\.walletAuthFamily !== "qualified-multi-family"/);
  assert.match(deployment, /matchesExactList\(status\.walletAuthFamilies, REQUIRED_WALLET_AUTH_FAMILIES\)/);

  for (const family of walletFamilies) {
    assert.ok(deployment.includes('"' + family + '"'), "deployment smoke contract omits " + family);
  }

  assert.doesNotMatch(
    deployment,
    /status\.walletAuthFamily !== "evm-eoa"/,
    "the remote status smoke check must not regress to the retired EVM-only family label",
  );
});

test("remote staging diagnostics cover all proof adapters without weakening non-spending safeguards", () => {
  for (const proof of [
    "EIP-191 personal_sign (EVM)",
    "Ed25519 or OCMS v1 message proof (Solana mainnet)",
    "BIP-322 Simple (Bitcoin mainnet P2WPKH/P2TR)",
    "TIP-191 off-chain message proof (TRON mainnet, TronLink)",
  ]) {
    assert.ok(worker.includes(proof), "Worker diagnostics omit " + proof);
    assert.ok(deployment.includes('includes("' + proof + '")'), "deployment smoke check omits " + proof);
  }

  assert.match(deployment, /diagnostics\.signInAuthorizesTransaction !== false/);
  assert.match(deployment, /diagnostics\.paymentAcceptanceEnabled !== false/);
  assert.match(deployment, /diagnostics\.accountRecovery !== "none;/);

  // The pre-existing EVM challenge endpoint remains independently qualified.
  assert.match(deployment, /walletChallenge\.walletFamily !== "evm-eoa"/);
  assert.match(deployment, /walletChallenge\.transactionAuthorized !== false/);
});

test("staging smoke diagnostics identify the actual fallback response and validate the named staging bundle before migrations", () => {
  assert.match(deployment, /X-AstroCrown-Page-Status/);
  assert.match(deployment, /missingPageResponse\.status/);
  assert.match(deployment, /missingPageResponse\.url/);
  assert.ok(worker.includes('new URL("/coming-soon", url.origin)'), "the Worker fallback must request the extensionless canonical asset path");
  assert.ok(worker.includes('url.pathname !== "/coming-soon"'), "the extensionless fallback path must not recursively fall back to itself");
  const remoteConfigIndex = deployment.indexOf("const configInfo = await writeRemoteConfig");
  const stagingDryRunIndex = deployment.indexOf('"wrangler", "deploy", "--dry-run", "--outdir=./.wrangler-out-staging"');
  const firstRemoteMigrationIndex = deployment.indexOf('console.log("Applying the staging D1 migration');
  assert.ok(remoteConfigIndex >= 0, "remote staging configuration must be written");
  assert.ok(stagingDryRunIndex > remoteConfigIndex, "the exact remote staging config must be dry-run after it is generated");
  assert.ok(firstRemoteMigrationIndex > stagingDryRunIndex, "the named staging dry-run must pass before any remote D1 migration");
  assert.ok(deployment.includes('"--env", "staging", "--config", ".wrangler.remote-staging.jsonc"'));
});

test("staging acknowledgement version stays aligned across the source homepage, Worker and deployment smoke test", () => {
  const workerVersion = worker.match(/const STAGING_NOTICE_VERSION = "([^"]+)";/);
  const homepageVersion = homepageSource.match(/<meta name="astro-staging-ack-version" content="([^"]+)">/);
  assert.ok(workerVersion, "Worker must declare its staging acknowledgement version");
  assert.ok(homepageVersion, "Market Discovery must declare its staging acknowledgement version");
  assert.equal(workerVersion[1], homepageVersion[1], "homepage and Worker acknowledgement versions must match");
  assert.match(deployment, /async function getStagingNoticeVersion\(\)/);
  assert.match(deployment, /workerVersion\[1\] !== homepageVersion\[1\]/);
  assert.match(deployment, /homepage\.includes\(stagingNoticeVersion\)/);
  assert.match(deployment, /noticeVersion: stagingNoticeVersion/);
  assert.match(deployment, /acknowledgementBody\.noticeVersion !== stagingNoticeVersion/);
  assert.doesNotMatch(deployment, /2026-12-01-public-staging-v2/);
});

test("remote staging smoke test returns only values it actually collects", () => {
  assert.match(deployment, /return \{ status, diagnostics \};/);
  assert.doesNotMatch(deployment, /return \{ status, diagnostics, supporters \};/);
});


test("unauthenticated staging Token Studio browser qualification enforces the private-by-default route", () => {
  assert.match(worker, /isDevelopmentWorkspaceProtectedPath\(routedPathname\)/);
  assert.match(worker, /hasDevelopmentWorkspaceAccess\(env, account, routedRequest\)/);
  assert.match(stagingBrowserQualification, /response\.status == 404/);
  assert.ok(stagingBrowserQualification.includes('"application/json"'));
  assert.match(stagingBrowserQualification, /The requested resource does not exist\./);
  assert.match(stagingBrowserQualification, /private_page_markers_absent/);
  assert.doesNotMatch(stagingBrowserQualification, /response\.status == 200/);
});

test("Worker asset routing explicitly preserves document fallback control", () => {
  assert.equal(wranglerConfig.assets.run_worker_first, true);
  assert.equal(wranglerConfig.assets.html_handling, "auto-trailing-slash");
  assert.equal(wranglerConfig.assets.not_found_handling, "none");
});
