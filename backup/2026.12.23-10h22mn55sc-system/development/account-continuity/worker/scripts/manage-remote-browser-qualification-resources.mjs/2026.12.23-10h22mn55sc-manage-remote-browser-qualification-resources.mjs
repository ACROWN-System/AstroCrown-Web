#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { appendFile, chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const WORKER_ROOT = process.cwd();
const CONFIG_FILE = "wrangler.remote-browser-qualification.jsonc";
const DEV_VARS_FILE = ".dev.vars";
const API_BASE = "https://api.cloudflare.com/client/v4";
const DB_KINDS = ["account", "genesis"];

function fail(message) {
  const error = new Error(message);
  error.safeForDisplay = true;
  throw error;
}

export function deriveResourceNames(env) {
  const runId = String(env.GITHUB_RUN_ID || "");
  const attempt = String(env.GITHUB_RUN_ATTEMPT || "");
  if (!/^[0-9]{1,20}$/.test(runId) || !/^[0-9]{1,4}$/.test(attempt)) {
    fail("Remote qualification requires the numeric GitHub run ID and run attempt.");
  }
  const prefix = "acrown-rbq-" + runId + "-" + attempt;
  const resources = { account: prefix + "-account", genesis: prefix + "-genesis" };
  if (Object.values(resources).some((name) => name.length > 63)) {
    fail("The generated temporary D1 database name is too long.");
  }
  return { runId, attempt, prefix, workerName: prefix, resources };
}

function validateCloudflareContext(env) {
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || "");
  const token = String(env.CLOUDFLARE_API_TOKEN || "");
  if (!/^[a-f0-9]{32}$/i.test(accountId)) fail("The Cloudflare account identifier is missing or invalid.");
  if (token.length < 20) fail("The Cloudflare API token is missing or invalid.");
  return { accountId, token };
}

async function cloudflareRequest(fetchImpl, token, path, options = {}) {
  const response = await fetchImpl(API_BASE + path, {
    method: options.method || "GET",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(30000),
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    fail("Cloudflare returned a non-JSON response during remote qualification resource management.");
  }
  if (response.status === 404 && options.allowNotFound === true) return null;
  if (!response.ok || payload?.success !== true) {
    const details = Array.isArray(payload?.errors)
      ? payload.errors.map((item) => String(item.message || item.code || "unknown error")).join("; ")
      : "no structured error details";
    fail("Cloudflare resource operation failed (HTTP " + response.status + "): " + details);
  }
  return payload.result;
}

async function listDatabases(fetchImpl, token, accountId) {
  const databases = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await cloudflareRequest(
      fetchImpl,
      token,
      "/accounts/" + accountId + "/d1/database?per_page=100&page=" + page,
    );
    if (!Array.isArray(result)) fail("Cloudflare returned an invalid D1 database inventory.");
    databases.push(...result);
    if (result.length < 100) return databases;
  }
  fail("The D1 inventory exceeded the safety pagination limit; no resources were deleted.");
}

async function persistManifest(path, manifest) {
  const temporaryPath = path + ".tmp";
  await writeFile(temporaryPath, JSON.stringify(manifest, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  await chmod(temporaryPath, 0o600);
  await rename(temporaryPath, path);
  await chmod(path, 0o600);
}

function createWranglerConfig(identity, accountId, accountDatabaseId, genesisDatabaseId) {
  return {
    "$schema": "node_modules/wrangler/config-schema.json",
    name: identity.workerName,
    main: "src/index.js",
    compatibility_date: "2026-11-03",
    compatibility_flags: ["nodejs_compat", "webcrypto_modern_algorithms"],
    workers_dev: true,
    assets: {
      directory: "./public",
      binding: "ASSETS",
      run_worker_first: true,
      html_handling: "auto-trailing-slash",
      not_found_handling: "none",
    },
    d1_databases: [
      {
        binding: "DB",
        database_name: identity.resources.account,
        database_id: accountDatabaseId,
        remote: true,
        migrations_dir: "migrations",
      },
      {
        binding: "SUPPORTERS_DB",
        database_name: identity.resources.genesis,
        database_id: genesisDatabaseId,
        remote: true,
        migrations_dir: "migrations/supporters",
      },
    ],
    vars: {
      ENVIRONMENT: "staging",
      STAGING_ACCESS_MODE: "public",
      RP_NAME: "AstroCrown",
      RP_ID: "127.0.0.1",
      EXPECTED_ORIGIN: "https://127.0.0.1:8787",
    },
  };
}

async function writeGitHubOutputs(env, values) {
  if (!env.GITHUB_OUTPUT) return;
  const lines = Object.entries(values).map(([key, value]) => key + "=" + value);
  await appendFile(env.GITHUB_OUTPUT, lines.join("\n") + "\n", { encoding: "utf8", mode: 0o600 });
}

async function writeGitHubSummary(env, lines) {
  if (!env.GITHUB_STEP_SUMMARY) return;
  await appendFile(env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n", "utf8");
}

export async function provisionResources({
  env = process.env,
  workerRoot = WORKER_ROOT,
  manifestPath = env.ASTROCROWN_REMOTE_QUAL_MANIFEST,
  fetchImpl = fetch,
} = {}) {
  const { accountId, token } = validateCloudflareContext(env);
  if (env.ASTROCROWN_CONFIRM_WORKERS_FREE_NO_CARD !== "I_CONFIRMED_WORKERS_FREE_NO_CARD") {
    fail("The current Workers Free/D1 Free and no-card confirmation was not supplied; no resources were created.");
  }
  if (env.ASTROCROWN_CONFIRM_REMOTE_QUALIFICATION !== "I_AUTHORIZE_EPHEMERAL_REMOTE_QUALIFICATION") {
    fail("The explicit temporary remote qualification authorization was not supplied; no resources were created.");
  }
  if (!manifestPath) fail("The runner-temporary resource manifest path is not configured.");

  const identity = deriveResourceNames(env);
  const configPath = join(workerRoot, CONFIG_FILE);
  const devVarsPath = join(workerRoot, DEV_VARS_FILE);
  for (const path of [configPath, devVarsPath, manifestPath]) {
    try {
      await readFile(path);
      fail("A qualification resource file already exists at " + path + "; refusing to overwrite it.");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }

  await mkdir(dirname(manifestPath), { recursive: true, mode: 0o700 });
  const expectedNames = Object.values(identity.resources);
  const inventory = await listDatabases(fetchImpl, token, accountId);
  if (inventory.some((database) => expectedNames.includes(database.name))) {
    fail("A D1 resource with this workflow run's exact temporary name already exists; refusing to reuse it.");
  }

  const manifest = {
    version: 1,
    accountId,
    runId: identity.runId,
    attempt: identity.attempt,
    prefix: identity.prefix,
    workerName: identity.workerName,
    resources: [],
  };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
    flag: "wx",
  });
  await chmod(manifestPath, 0o600);

  for (const kind of DB_KINDS) {
    const name = identity.resources[kind];
    const created = await cloudflareRequest(fetchImpl, token, "/accounts/" + accountId + "/d1/database", {
      method: "POST",
      body: {
        name,
        primary_location_hint: "apac",
        read_replication: { mode: "disabled" },
      },
    });
    if (!created || created.name !== name || !/^[a-f0-9-]{36}$/i.test(String(created.uuid || ""))) {
      fail("Cloudflare did not return the exact identity for temporary D1 database " + name + ".");
    }
    manifest.resources.push({ kind, name, uuid: created.uuid });
    await persistManifest(manifestPath, manifest);
  }

  const accountDatabase = manifest.resources.find((item) => item.kind === "account");
  const genesisDatabase = manifest.resources.find((item) => item.kind === "genesis");
  if (!accountDatabase || !genesisDatabase) fail("Both isolated D1 databases were not provisioned.");

  const config = createWranglerConfig(identity, accountId, accountDatabase.uuid, genesisDatabase.uuid);
  const configText = JSON.stringify(config, null, 2) + "\n";
  const secret = randomBytes(32).toString("base64url");
  const varsMarker = "# AstroCrown remote browser qualification " + identity.runId + "/" + identity.attempt + "\n";
  const varsText = varsMarker + "RATE_LIMIT_HMAC_KEY=" + secret + "\n";

  manifest.localFilesOwned = true;
  await persistManifest(manifestPath, manifest);
  await writeFile(configPath, configText, { encoding: "utf8", mode: 0o600, flag: "wx" });
  await chmod(configPath, 0o600);
  await writeFile(devVarsPath, varsText, { encoding: "utf8", mode: 0o600, flag: "wx" });
  await chmod(devVarsPath, 0o600);

  await writeGitHubOutputs(env, {
    account_database_name: accountDatabase.name,
    genesis_database_name: genesisDatabase.name,
    temporary_worker_name: identity.workerName,
  });
  await writeGitHubSummary(env, [
    "### Remote browser qualification resources",
    "",
    "- Temporary account D1: " + accountDatabase.name,
    "- Temporary Genesis D1: " + genesisDatabase.name,
    "- Temporary Worker preview name: " + identity.workerName,
    "- Both D1 databases are isolated from the shared staging and production databases.",
    "- No billing, subscription, payment-method, or production setting is changed.",
  ]);

  return { identity, manifest, configPath, devVarsPath };
}

async function removeOwnedLocalFiles(workerRoot, identity, locallyOwned) {
  if (!locallyOwned) return;
  const configPath = join(workerRoot, CONFIG_FILE);
  const devVarsPath = join(workerRoot, DEV_VARS_FILE);
  const errors = [];

  try {
    const configText = await readFile(configPath, "utf8");
    const config = JSON.parse(configText);
    if (config?.name !== identity.workerName) {
      errors.push("The temporary Wrangler config name did not match this run; it was left untouched.");
    } else {
      await rm(configPath);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") errors.push("Could not safely remove the temporary Wrangler config: " + error.message);
  }

  try {
    const varsText = await readFile(devVarsPath, "utf8");
    const marker = "# AstroCrown remote browser qualification " + identity.runId + "/" + identity.attempt + "\n";
    if (!varsText.startsWith(marker) || !/^RATE_LIMIT_HMAC_KEY=[A-Za-z0-9_-]{40,}\n?$/.test(varsText.slice(marker.length))) {
      errors.push("The .dev.vars file did not match this run's generated-secret marker; it was left untouched.");
    } else {
      await rm(devVarsPath);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") errors.push("Could not safely remove the temporary .dev.vars file: " + error.message);
  }
  if (errors.length) fail(errors.join(" "));
}

export async function cleanupResources({
  env = process.env,
  workerRoot = WORKER_ROOT,
  manifestPath = env.ASTROCROWN_REMOTE_QUAL_MANIFEST,
  fetchImpl = fetch,
} = {}) {
  const { accountId, token } = validateCloudflareContext(env);
  if (!manifestPath) fail("The runner-temporary resource manifest path is not configured for cleanup.");
  const identity = deriveResourceNames(env);
  let failure = null;
  let localFilesOwned = false;
  const deleted = [];

  try {
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    if (
      manifest?.version !== 1 ||
      manifest.accountId !== accountId ||
      manifest.runId !== identity.runId ||
      manifest.attempt !== identity.attempt ||
      manifest.prefix !== identity.prefix ||
      manifest.workerName !== identity.workerName
    ) {
      throw new Error("The temporary resource manifest did not match this workflow run; local files were left untouched.");
    }
    localFilesOwned = manifest.localFilesOwned === true;
  } catch (error) {
    if (error?.code !== "ENOENT") failure = error;
  }

  try {
    const inventory = await listDatabases(fetchImpl, token, accountId);
    for (const kind of DB_KINDS) {
      const expectedName = identity.resources[kind];
      const matches = inventory.filter((database) => database.name === expectedName);
      if (matches.length > 1) fail("More than one Cloudflare D1 resource matched the exact temporary name " + expectedName + ".");
      if (matches.length === 0) continue;

      const match = matches[0];
      if (!/^[a-f0-9-]{36}$/i.test(String(match.uuid || ""))) {
        fail("The exact temporary database name had an invalid UUID; refusing deletion.");
      }
      const detail = await cloudflareRequest(
        fetchImpl,
        token,
        "/accounts/" + accountId + "/d1/database/" + encodeURIComponent(match.uuid),
        { allowNotFound: true },
      );
      if (!detail) continue;
      if (detail.name !== expectedName || detail.uuid !== match.uuid) {
        fail("The Cloudflare D1 identity check failed for " + expectedName + "; refusing deletion.");
      }
      await cloudflareRequest(
        fetchImpl,
        token,
        "/accounts/" + accountId + "/d1/database/" + encodeURIComponent(match.uuid),
        { method: "DELETE" },
      );
      deleted.push({ name: expectedName, uuid: match.uuid });
    }
  } catch (error) {
    failure = error;
  }

  try {
    await removeOwnedLocalFiles(workerRoot, identity, localFilesOwned);
  } catch (error) {
    failure = failure ? new Error(failure.message + " " + error.message) : error;
  }

  if (deleted.length) {
    await writeGitHubSummary(env, [
      "### Remote browser qualification cleanup",
      "",
      ...deleted.map((item) => "- Deleted temporary D1 " + item.name + " (" + item.uuid + ")."),
    ]);
  } else if (!failure) {
    await writeGitHubSummary(env, [
      "### Remote browser qualification cleanup",
      "",
      "- No temporary D1 database from this workflow attempt remained to delete.",
    ]);
  }

  if (failure) throw failure;
  return { deleted };
}

async function main() {
  const mode = process.argv[2];
  if (mode === "provision") {
    const result = await provisionResources();
    process.stdout.write(
      "Created isolated temporary remote browser qualification resources for workflow run " +
      result.identity.runId + " attempt " + result.identity.attempt + ".\n",
    );
  } else if (mode === "cleanup") {
    const result = await cleanupResources();
    process.stdout.write("Removed " + result.deleted.length + " temporary qualification D1 database(s).\n");
  } else {
    fail("Usage: node scripts/manage-remote-browser-qualification-resources.mjs <provision|cleanup>");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    process.stderr.write((error.safeForDisplay ? error.message : "Remote qualification resource management failed: " + error.message) + "\n");
    process.exitCode = 1;
  });
}
