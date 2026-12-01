import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  cleanupResources,
  deriveResourceNames,
  provisionResources,
} from "../scripts/manage-remote-browser-qualification-resources.mjs";

const ACCOUNT_ID = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const RUN_ID = "987654321";
const ATTEMPT = "2";
const IDS = {
  account: "11111111-1111-4111-8111-111111111111",
  genesis: "22222222-2222-4222-8222-222222222222",
  unrelated: "33333333-3333-4333-8333-333333333333",
};

function makeEnvironment(overrides = {}) {
  return {
    CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID,
    CLOUDFLARE_API_TOKEN: "test-token-that-is-never-printed",
    GITHUB_RUN_ID: RUN_ID,
    GITHUB_RUN_ATTEMPT: ATTEMPT,
    ASTROCROWN_CONFIRM_WORKERS_FREE_NO_CARD: "I_CONFIRMED_WORKERS_FREE_NO_CARD",
    ASTROCROWN_CONFIRM_REMOTE_QUALIFICATION: "I_AUTHORIZE_EPHEMERAL_REMOTE_QUALIFICATION",
    ...overrides,
  };
}

function makeCloudflareMock({ failGenesisCreate = false, mismatchedDetail = false } = {}) {
  const prefix = "acrown-rbq-" + RUN_ID + "-" + ATTEMPT;
  const databases = [
    { name: "unrelated-user-database", uuid: IDS.unrelated },
  ];
  const calls = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method || "GET";
    const path = url.pathname;
    calls.push({ method, path });

    if (method === "GET" && path.endsWith("/d1/database")) {
      return new Response(JSON.stringify({ success: true, result: databases.slice() }), { status: 200 });
    }

    if (method === "POST" && path.endsWith("/d1/database")) {
      const body = JSON.parse(init.body);
      if (failGenesisCreate && body.name === prefix + "-genesis") {
        return new Response(JSON.stringify({
          success: false,
          errors: [{ message: "simulated temporary provisioning failure" }],
        }), { status: 500 });
      }
      const kind = body.name.endsWith("-account") ? "account" : "genesis";
      const database = { name: body.name, uuid: IDS[kind] };
      databases.push(database);
      return new Response(JSON.stringify({ success: true, result: database }), { status: 200 });
    }

    const id = path.split("/").at(-1);
    if (method === "GET" && path.includes("/d1/database/")) {
      const database = databases.find((item) => item.uuid === id);
      if (!database) return new Response(JSON.stringify({ success: false, errors: [] }), { status: 404 });
      return new Response(JSON.stringify({
        success: true,
        result: mismatchedDetail && database.uuid === IDS.account
          ? { ...database, name: "not-the-expected-database" }
          : database,
      }), { status: 200 });
    }

    if (method === "DELETE" && path.includes("/d1/database/")) {
      const index = databases.findIndex((item) => item.uuid === id);
      if (index >= 0) databases.splice(index, 1);
      return new Response(JSON.stringify({ success: true, result: {} }), { status: 200 });
    }

    throw new Error("Unexpected mock Cloudflare request: " + method + " " + path);
  };
  return { databases, calls, fetchImpl, prefix };
}

async function makeWorkspace(t) {
  const root = await mkdtemp(join(tmpdir(), "acrown-remote-browser-"));
  const workerRoot = join(root, "worker");
  const manifestPath = join(root, "runner-temp", "manifest.json");
  await (await import("node:fs/promises")).mkdir(workerRoot, { recursive: true });
  t.after(async () => rm(root, { recursive: true, force: true }));
  return { root, workerRoot, manifestPath };
}

test("provisions two isolated D1 databases and deletes only those exact resources", async (t) => {
  const workspace = await makeWorkspace(t);
  const env = makeEnvironment();
  const mock = makeCloudflareMock();

  const provisioned = await provisionResources({
    env: { ...env },
    workerRoot: workspace.workerRoot,
    manifestPath: workspace.manifestPath,
    fetchImpl: mock.fetchImpl,
  });

  assert.equal(provisioned.manifest.resources.length, 2);
  assert.deepEqual(
    provisioned.manifest.resources.map((resource) => resource.name).sort(),
    [mock.prefix + "-account", mock.prefix + "-genesis"].sort(),
  );
  assert.equal(mock.databases.length, 3);
  assert.equal(mock.databases.some((database) => database.name === "unrelated-user-database"), true);

  const config = JSON.parse(await readFile(provisioned.configPath, "utf8"));
  assert.equal(config.name, mock.prefix);
  assert.equal(config.vars.ENVIRONMENT, "staging");
  assert.equal(config.vars.STAGING_ACCESS_MODE, "public");
  assert.equal(config.vars.EXPECTED_ORIGIN, "https://127.0.0.1:8787");
  assert.equal(config.d1_databases.every((database) => database.remote === true), true);
  assert.deepEqual(
    config.d1_databases.map((database) => [database.binding, database.database_name]),
    [
      ["DB", mock.prefix + "-account"],
      ["SUPPORTERS_DB", mock.prefix + "-genesis"],
    ],
  );
  const devVars = await readFile(provisioned.devVarsPath, "utf8");
  assert.match(devVars, /^# AstroCrown remote browser qualification 987654321\/2\nRATE_LIMIT_HMAC_KEY=[A-Za-z0-9_-]{40,}\n$/);
  const secretStat = await stat(provisioned.devVarsPath);
  assert.equal(secretStat.mode & 0o077, 0);

  const result = await cleanupResources({
    env,
    workerRoot: workspace.workerRoot,
    manifestPath: workspace.manifestPath,
    fetchImpl: mock.fetchImpl,
  });
  assert.equal(result.deleted.length, 2);
  assert.deepEqual(mock.databases.map((database) => database.uuid), [IDS.unrelated]);
  assert.equal(mock.calls.filter((call) => call.method === "DELETE").length, 2);
  assert.equal(mock.calls.some((call) => call.method === "DELETE" && call.path.endsWith(IDS.unrelated)), false);
  await assert.rejects(readFile(provisioned.configPath));
  await assert.rejects(readFile(provisioned.devVarsPath));
});

test("refuses to reuse a pre-existing database with the exact run-specific name", async (t) => {
  const workspace = await makeWorkspace(t);
  const identity = deriveResourceNames(makeEnvironment());
  const mock = makeCloudflareMock();
  mock.databases.push({ name: identity.resources.account, uuid: IDS.account });

  await assert.rejects(
    provisionResources({
      env: makeEnvironment(),
      workerRoot: workspace.workerRoot,
      manifestPath: workspace.manifestPath,
      fetchImpl: mock.fetchImpl,
    }),
    /already exists; refusing to reuse it/,
  );
  assert.equal(mock.calls.some((call) => call.method === "POST"), false);
});

test("partial provisioning failure can be cleaned by exact run-specific name", async (t) => {
  const workspace = await makeWorkspace(t);
  const env = makeEnvironment();
  const mock = makeCloudflareMock({ failGenesisCreate: true });

  await assert.rejects(
    provisionResources({
      env,
      workerRoot: workspace.workerRoot,
      manifestPath: workspace.manifestPath,
      fetchImpl: mock.fetchImpl,
    }),
    /simulated temporary provisioning failure/,
  );
  assert.equal(mock.databases.some((database) => database.name === mock.prefix + "-account"), true);

  const result = await cleanupResources({
    env,
    workerRoot: workspace.workerRoot,
    manifestPath: workspace.manifestPath,
    fetchImpl: mock.fetchImpl,
  });
  assert.equal(result.deleted.length, 1);
  assert.equal(mock.databases.length, 1);
  assert.equal(mock.databases[0].uuid, IDS.unrelated);
});

test("refuses deletion when Cloudflare's database identity does not match its exact name", async (t) => {
  const workspace = await makeWorkspace(t);
  const env = makeEnvironment();
  const identity = deriveResourceNames(env);
  const mock = makeCloudflareMock({ mismatchedDetail: true });
  mock.databases.push({ name: identity.resources.account, uuid: IDS.account });

  await assert.rejects(
    cleanupResources({
      env,
      workerRoot: workspace.workerRoot,
      manifestPath: workspace.manifestPath,
      fetchImpl: mock.fetchImpl,
    }),
    /identity check failed/,
  );
  assert.equal(mock.databases.some((database) => database.uuid === IDS.account), true);
  assert.equal(mock.calls.some((call) => call.method === "DELETE"), false);
});

test("resource names are unique to the workflow attempt", () => {
  const first = deriveResourceNames(makeEnvironment());
  const second = deriveResourceNames(makeEnvironment({ GITHUB_RUN_ATTEMPT: "3" }));
  assert.notEqual(first.resources.account, second.resources.account);
  assert.notEqual(first.workerName, second.workerName);
});


test("remote browser workflow is manual-only and requires explicit resource authorization", async () => {
  const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
  const workflowPath = join(repositoryRoot, ".github", "workflows", "account-remote-browser-qualification.yml");
  const workflow = await readFile(workflowPath, "utf8");

  assert.match(workflow, /^on:\s*\n\s+workflow_dispatch:/m);
  assert.doesNotMatch(workflow, /^\s+(push|pull_request|schedule):/m);
  assert.match(workflow, /I_CONFIRMED_WORKERS_FREE_NO_CARD/);
  assert.match(workflow, /I_AUTHORIZE_EPHEMERAL_REMOTE_QUALIFICATION/);
  assert.match(workflow, /environment:\s*\n\s+name: cloudflare-staging/);
  assert.match(workflow, /wrangler dev --ip 127\.0\.0\.1/);
  assert.doesNotMatch(workflow, /wrangler dev --remote/);
  assert.match(workflow, /--remote --config wrangler\.remote-browser-qualification\.jsonc/);
  assert.match(workflow, /manage-remote-browser-qualification-resources\.mjs provision/);
  assert.match(workflow, /manage-remote-browser-qualification-resources\.mjs cleanup/);
  assert.doesNotMatch(workflow, /acrown-account-staging|acrown-supporters-mainnet|ASTROCROWN_STAGING_D1_DATABASE_ID|ASTROCROWN_SUPPORTERS_D1_DATABASE_ID/);
});


test("cleanup leaves pre-existing local secrets untouched when this run did not create them", async (t) => {
  const workspace = await makeWorkspace(t);
  const env = makeEnvironment();
  const mock = makeCloudflareMock();
  const devVarsPath = join(workspace.workerRoot, ".dev.vars");
  const marker = "# AstroCrown remote browser qualification 987654321/2\n";
  const preExisting = marker + "RATE_LIMIT_HMAC_KEY=" + "A".repeat(43) + "\n";
  await (await import("node:fs/promises")).writeFile(devVarsPath, preExisting, { mode: 0o600 });

  await cleanupResources({
    env,
    workerRoot: workspace.workerRoot,
    manifestPath: workspace.manifestPath,
    fetchImpl: mock.fetchImpl,
  });
  assert.equal(await readFile(devVarsPath, "utf8"), preExisting);
});


test("local Worker uses remote D1 bindings without uploading a temporary Worker", async () => {
  const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
  const workflowPath = join(repositoryRoot, ".github", "workflows", "account-remote-browser-qualification.yml");
  const managerPath = join(repositoryRoot, "development", "account-continuity", "worker", "scripts", "manage-remote-browser-qualification-resources.mjs");
  const browserHarnessPath = join(repositoryRoot, "development", "account-continuity", "worker", "scripts", "test-account-browser-qualification.py");
  const workflow = await readFile(workflowPath, "utf8");
  const manager = await readFile(managerPath, "utf8");
  const browserHarness = await readFile(browserHarnessPath, "utf8");
  const remoteBindingStep = workflow.slice(
    workflow.indexOf("      - name: Start local Worker with isolated remote D1 bindings"),
    workflow.indexOf("      - name: Run complete Chromium wallet signup and continuity qualification"),
  );
  const d1ProvisionStep = workflow.slice(
    workflow.indexOf("      - name: Provision two disposable remote D1 databases"),
    workflow.indexOf("      - name: Apply migrations only to the two disposable remote databases"),
  );

  assert.match(d1ProvisionStep, /CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN_02 }}/);
  assert.match(remoteBindingStep, /CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN_02 }}/);
  assert.match(remoteBindingStep, /npx wrangler dev --ip 127\.0\.0\.1/);
  assert.doesNotMatch(remoteBindingStep, /wrangler dev --remote/);
  assert.ok(remoteBindingStep.includes("https://127.0.0.1:8787/"), "The startup probe must check the public homepage.");
  assert.ok(!remoteBindingStep.includes("/api/account/status"), "The startup probe must not call an account API before the notice is acknowledged.");
  assert.ok(remoteBindingStep.includes("page-status-notice"), "The homepage response must contain the mandatory staging notice.");
  assert.ok(browserHarness.includes('notice.locator("[data-page-status-ack]").check()'), "Chromium must acknowledge the notice through its checkbox.");
  assert.ok(browserHarness.includes('notice.locator("[data-page-status-continue]").click()'), "Chromium must continue through the actual notice dialog.");
  assert.match(manager, /binding: "DB",[\s\S]*?remote: true/);
  assert.match(manager, /binding: "SUPPORTERS_DB",[\s\S]*?remote: true/);
  assert.doesNotMatch(workflow, /CLOUDFLARE_REMOTE_PREVIEW_TOKEN/);
  assert.match(workflow, /Prepare browser evidence directory/);
  assert.match(workflow, /wrangler-remote-bindings\.log/);
  assert.match(workflow, /if-no-files-found: warn/);
});
