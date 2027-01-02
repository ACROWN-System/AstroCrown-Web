import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = new URL(".", import.meta.url);
const workerRoot = new URL("../", here);
const scriptPath = fileURLToPath(new URL("../scripts/deploy-staging.mjs", import.meta.url));

test("remote deployment refuses to run before explicit free/no-card and deployment confirmations", () => {
  const env = { ...process.env };
  delete env.ASTROCROWN_CONFIRM_WORKERS_FREE_NO_CARD;
  delete env.ASTROCROWN_CONFIRM_REMOTE_STAGING_DEPLOY;
  delete env.CLOUDFLARE_API_TOKEN;
  delete env.CLOUDFLARE_ACCOUNT_ID;
  const result = spawnSync(process.execPath, [scriptPath], {
    cwd: fileURLToPath(workerRoot),
    env,
    encoding: "utf8",
    timeout: 10000,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /STOPPED BEFORE NETWORK ACCESS/);
  assert.match(result.stderr, /ASTROCROWN_CONFIRM_WORKERS_FREE_NO_CARD/);
});


const deployScript = await readFile(scriptPath, "utf8");

test("local tests, build and dry-run do not inherit Cloudflare account credentials", () => {
  assert.match(deployScript, /const childEnv = \{ \.\.\.process\.env, WRANGLER_SEND_METRICS: "false" \};/);
  assert.match(deployScript, /if \(options\.allowCloudflareCredentials !== true\)/);
  assert.match(deployScript, /delete childEnv\.CLOUDFLARE_API_TOKEN;/);
  assert.match(deployScript, /delete childEnv\.CLOUDFLARE_ACCOUNT_ID;/);
  assert.match(deployScript, /delete childEnv\.ASTROCROWN_RATE_LIMIT_HMAC_KEY;/);
  assert.match(deployScript, /runNpm\(\["test"\]\);[\s\S]*runNpm\(\["run", "build:site"\]\);[\s\S]*runNpm\(\["run", "check:worker"\]\);/);
});

test("only remote Wrangler migration, deploy and secret operations opt into Cloudflare credentials", () => {
  assert.match(deployScript, /migrations", "apply"[\s\S]*allowCloudflareCredentials: true/);
  assert.match(deployScript, /wrangler", "deploy"[\s\S]*allowCloudflareCredentials: true/);
  assert.match(deployScript, /wrangler", "secret", "put"[\s\S]*allowCloudflareCredentials: true/);
});

test("deployment stops before network access unless the pre-existing Account staging D1 UUID is pinned", () => {
  const common = {
    ...process.env,
    ASTROCROWN_CONFIRM_WORKERS_FREE_NO_CARD: "I_CONFIRMED_WORKERS_FREE_NO_CARD",
    ASTROCROWN_CONFIRM_REMOTE_STAGING_DEPLOY: "I_AUTHORIZE_ASTROCROWN_STAGING_DEPLOY",
    CLOUDFLARE_API_TOKEN: "test-cloudflare-token-00000000000000000000",
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
    ASTROCROWN_RATE_LIMIT_HMAC_KEY: "h".repeat(40),
    GITHUB_ACTIONS: "true",
  };
  const cases = [
    {
      name: "Account staging D1 UUID",
      remove: "ASTROCROWN_STAGING_D1_DATABASE_ID",
      expected: /ASTROCROWN_STAGING_D1_DATABASE_ID must contain the exact, previously verified UUID/,
    },
  ];
  for (const item of cases) {
    const env = { ...common, ASTROCROWN_STAGING_D1_DATABASE_ID: "11111111-1111-1111-1111-111111111111" };
    delete env[item.remove];
    const result = spawnSync(process.execPath, [scriptPath], {
      cwd: fileURLToPath(workerRoot),
      env,
      encoding: "utf8",
      timeout: 10000,
    });
    assert.notEqual(result.status, 0, item.name + " must be mandatory");
    assert.match(result.stderr, /STOPPED BEFORE NETWORK ACCESS/);
    assert.match(result.stderr, item.expected);
    assert.doesNotMatch(result.stderr, /Cloudflare API/);
  }
});

test("deployment verifies only the pre-existing Account staging D1 and never creates or adopts a database", () => {
  assert.ok(deployScript.includes("await getDatabase(accountId, suppliedDatabaseId)"));
  assert.match(deployScript, /ASTROCROWN_STAGING_D1_DATABASE_ID must contain the exact, previously verified UUID/);
  assert.doesNotMatch(deployScript, /ASTROCROWN_SUPPORTERS_D1_DATABASE_ID|resolveSupportersDatabase|supportersDatabaseName|supportersDatabaseId/);
  assert.equal(deployScript.includes('cloudflare("POST", "/accounts/" + accountId + "/d1/database"'), false);
  assert.equal(deployScript.includes("/d1/database?name="), false);
  assert.doesNotMatch(deployScript, /wrangler", "d1", "migrations", "apply", supporters/);
  assert.match(deployScript, /persistent Genesis Programme database is not bound, queried, or migrated/);
});

test("remote wallet-only smoke checks are not represented as full account qualification", () => {
  assert.match(deployScript, /REMOTE STAGING DEPLOYED — INITIAL SMOKE CHECKS PASSED/);
  assert.match(deployScript, /not full remote account qualification/);
  assert.match(deployScript, /primary-wallet challenge/);
  assert.match(deployScript, /every qualified wallet-only sign-in family/);
  assert.match(deployScript, /Genesis profile API must fail closed/);
  assert.match(deployScript, /Genesis fail-closed isolation/);
  assert.match(deployScript, /separately isolated, disposable non-production database/);
  assert.match(deployScript, /retired passkey endpoint is still reachable/);
  assert.match(deployScript, /both consents/);
  assert.match(deployScript, /optional secondary-wallet linking/);
  assert.doesNotMatch(deployScript, /ML-DSA|COSE algorithm|legacy passkey compatibility|one-time recovery key/);
});

test("remote diagnostics smoke check enforces immutable owner-wallet access with no recovery path", async () => {
  const workerPath = new URL("../src/index.js", import.meta.url);
  const workerSource = await readFile(workerPath, "utf8");
  const expectedPolicy = "none; losing the permanent owner wallet permanently ends account access; only the same owner wallet can sign in";
  assert.ok(workerSource.includes('accountRecovery: "' + expectedPolicy + '"'));
  assert.ok(deployScript.includes('diagnostics.accountRecovery !== "' + expectedPolicy + '"'));
  assert.equal(deployScript.includes("restore the same primary wallet through the wallet provider or the owner's offline backup"), false);
});

test("public staging fails closed for Genesis APIs without asserting live programme status", async () => {
  const supportersPath = new URL("../src/supporters.js", import.meta.url);
  const supportersSource = await readFile(supportersPath, "utf8");
  assert.match(deployScript, /publicGenesisStatus\.status !== 503/);
  assert.match(deployScript, /publicGenesisPayload\.error\.toLowerCase\(\)\.includes\("not bound"\)/);
  assert.match(deployScript, /anonymousGenesisProfile\.status !== 503/);
  assert.match(deployScript, /disabledGenesisWrite\.status !== 503/);
  assert.match(supportersSource, /qualifyingPaymentsAccepted:\s*false/);
  assert.match(supportersSource, /enabled:\s*false/);
  assert.doesNotMatch(deployScript, /paymentAcceptance\?\.enabled|paymentAcceptance\?\.qualifyingPaymentsAccepted/);
});


test("GitHub-hosted public staging requires a protected HMAC key and no shared Basic Auth secret", () => {
  assert.ok(deployScript.includes('if (process.env.GITHUB_ACTIONS === "true") {'));
  assert.match(deployScript, /ASTROCROWN_RATE_LIMIT_HMAC_KEY/);
  assert.match(deployScript, /at least 32 characters/);
  assert.match(deployScript, /::add-mask::/);
  assert.match(deployScript, /Access mode: public live test environment/);
  assert.doesNotMatch(deployScript, /ASTROCROWN_STAGING_ACCESS_CODE/);
  assert.doesNotMatch(deployScript, /HTTP Basic Auth access code/);
});

test("GitHub-hosted deployment validates only the exact protected Account staging D1 identity", () => {
  assert.match(deployScript, /ASTROCROWN_STAGING_D1_DATABASE_ID/);
  assert.doesNotMatch(deployScript, /ASTROCROWN_SUPPORTERS_D1_DATABASE_ID|resolveSupportersDatabase|supportersDatabaseName|supportersDatabaseId/);
  assert.match(deployScript, /identity-supplied-by-protected-github-environment-variable/);
  assert.match(deployScript, /staging_d1_database_id=/);
  assert.doesNotMatch(deployScript, /supporters_d1_database_id=/);
  assert.match(deployScript, /GITHUB_STEP_SUMMARY/);
});

test("GitHub staging deployment workflow is manual, main or exact audit-release-only and environment-scoped", async () => {
  const workflowPath = new URL("../../../../.github/workflows/cloudflare-staging-deployment.yml", import.meta.url);
  const workflow = await readFile(workflowPath, "utf8");
  assert.match(workflow, /^on:\s*\n\s+workflow_dispatch:/m);
  assert.doesNotMatch(workflow, /^\s+push:/m);
  assert.match(workflow, /refs\/heads\/main/);
  assert.match(workflow, /refs\/heads\/audit\/token-studio-lifecycle-hardening/);
  assert.match(workflow, /refs\/heads\/main\|refs\/heads\/audit\/token-studio-lifecycle-hardening/);
  assert.doesNotMatch(workflow, /refs\/heads\/feat\//);
  assert.match(workflow, /I_CONFIRMED_WORKERS_FREE_NO_CARD/);
  assert.match(workflow, /I_AUTHORIZE_ASTROCROWN_STAGING_DEPLOY/);
  assert.match(workflow, /name: cloudflare-staging/);
  assert.match(workflow, /name: Checkout selected release revision/);
  assert.match(workflow, /^\s+ref: \$\{\{ github\.sha \}\}$/m);
  assert.doesNotMatch(workflow, /^\s+ref: main\s*$/m);
  assert.match(workflow, /secrets\.CLOUDFLARE_API_TOKEN_02/);
  assert.match(workflow, /secrets\.ASTROCROWN_RATE_LIMIT_HMAC_KEY/);
  assert.match(workflow, /vars\.ASTROCROWN_STAGING_D1_DATABASE_ID/);
  assert.doesNotMatch(workflow, /ASTROCROWN_SUPPORTERS_D1_DATABASE_ID|supporters_d1_database_id/);
  assert.match(workflow, /pre-existing acrown-account-staging D1 database pinned by its exact UUID/);
  assert.match(workflow, /acrown-supporters-mainnet database is not bound, queried, migrated or changed/);
  assert.match(workflow, /no D1 database is created, adopted by name or replaced/);
  assert.doesNotMatch(workflow, /upload-artifact/); 
});

test("staging Wrangler environment explicitly selects public mode and keeps local/production distinct", async () => {
  const configPath = new URL("../wrangler.jsonc", import.meta.url);
  const config = JSON.parse(await readFile(configPath, "utf8"));
  assert.equal(config.env.staging.vars.ENVIRONMENT, "staging");
  assert.equal(config.env.staging.vars.STAGING_ACCESS_MODE, "public");
  assert.equal(config.vars.ENVIRONMENT, "local");
  assert.equal(config.env.staging.d1_databases.length, 1);
  assert.deepEqual(config.env.staging.d1_databases.map((binding) => binding.binding), ["DB"]);
  assert.equal(config.env.staging.d1_databases[0].database_name, "acrown-account-staging");
  assert.equal(config.env.staging.d1_databases[0].database_id, "00000000-0000-0000-0000-000000000000");
});


test("account creation and deployment copy consistently communicate immutable owner-wallet access", async () => {
  const accountUiPath = new URL("../../prototype/account-ui.js", import.meta.url);
  const readmePath = new URL("../README.md", import.meta.url);
  const [accountUi, readme] = await Promise.all([
    readFile(accountUiPath, "utf8"),
    readFile(readmePath, "utf8"),
  ]);
  assert.doesNotMatch(accountUi, /recovery anchor/i);
  assert.match(accountUi, /permanent owner and identity authority/i);
  assert.match(accountUi, /If you permanently lose access to this exact wallet, you permanently lose access to your AstroCrown account/);
  assert.match(readme, /## Immutable owner-wallet lifecycle/);
  assert.match(readme, /AstroCrown provides no account-recovery process or alternate route back into the account/);
  assert.match(readme, /acknowledgement of the owner-wallet-loss notice/);
  assert.match(deployScript, /AstroCrown provides no account-recovery path/);
  assert.doesNotMatch(deployScript, /Wallet-account recovery requires restoring the same primary wallet/);
});
