import assert from "node:assert/strict";
import test from "node:test";
import {
  hasDevelopmentWorkspaceAccess,
  isDevelopmentWorkspaceProtectedPath,
  isTokenStudioPreviewPath
} from "../src/development-workspace-access.js";
import {
  routeWorkspaceRequest,
  workspaceIdForRequest,
  default as accountWorker
} from "../src/index.js";

const account = { account_identifier: "AC-0123456789" };

test("development workspace access is closed by default and outside staging", () => {
  assert.equal(hasDevelopmentWorkspaceAccess({ ENVIRONMENT: "staging" }, account), false);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "local",
    DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: account.account_identifier
  }, account), false);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "production",
    DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: account.account_identifier
  }, account), false);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "staging",
    DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: account.account_identifier
  }, null), false);
});

test("local UI qualification requires an explicit flag and a loopback-only request", () => {
  const request = new Request("https://127.0.0.1:8787/w/Abcdefghijklmnopqrstuv/development-workspace/");
  const allowedEnv = {
    ENVIRONMENT: "local",
    DEVELOPMENT_WORKSPACE_LOCAL_TEST_MODE: "true"
  };
  assert.equal(hasDevelopmentWorkspaceAccess(allowedEnv, account, request), true);
  assert.equal(hasDevelopmentWorkspaceAccess(allowedEnv, null, request), true, (
    "The explicit loopback-only test override may serve an isolated guest product preview without an Account session."
  ));
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "local"
  }, account, request), false);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "local",
    DEVELOPMENT_WORKSPACE_LOCAL_TEST_MODE: "true"
  }, account, new Request("https://preview.example/development-workspace/")), false);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "staging",
    DEVELOPMENT_WORKSPACE_LOCAL_TEST_MODE: "true"
  }, account, request), false);
  assert.equal(hasDevelopmentWorkspaceAccess(allowedEnv, account,
    new Request("https://[::1]:8787/development-workspace/")), true);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "production",
    DEVELOPMENT_WORKSPACE_LOCAL_TEST_MODE: "true"
  }, account, request), false);
});

test("only exact, valid staging account identifiers receive the development capability", () => {
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "staging",
    DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: "AC-AAAAAAAAAA, AC-0123456789"
  }, account), true);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "staging",
    DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: "AC-AAAAAAAAAA"
  }, account), false);
  assert.equal(hasDevelopmentWorkspaceAccess({
    ENVIRONMENT: "staging",
    DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: "AC-012345678"
  }, account), false);
});

test("malformed or oversized allowlists fail closed instead of partially granting access", () => {
  for (const value of [
    "",
    "AC-0123456789,not-an-account",
    "AC-0123456789;AC-AAAAAAAAAA",
    "AC-0123456789".repeat(50)
  ]) {
    assert.equal(hasDevelopmentWorkspaceAccess({
      ENVIRONMENT: "staging",
      DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: value
    }, account), false);
  }
});

test("only the exact private workspace and Token Studio preview path families are protected", () => {
  for (const path of [
    "/development-workspace",
    "/development-workspace/",
    "/development-workspace/workspace.js",
    "/token-generator",
    "/token-generator/",
    "/token-generator/assets/index.js",
    "/%64evelopment-workspace/",
    "/%74oken-generator/assets/index.js"
  ]) {
    assert.equal(isDevelopmentWorkspaceProtectedPath(path), true, path);
  }
  for (const path of [
    "/",
    "/account",
    "/api/account/status",
    "/development-workspace-public/",
    "/token-generator-backup/",
    "token-generator/"
  ]) {
    assert.equal(isDevelopmentWorkspaceProtectedPath(path), false, path);
  }
});

test("Token Studio frame policy applies only to its own preview path family", () => {
  assert.equal(isTokenStudioPreviewPath("/token-generator/"), true);
  assert.equal(isTokenStudioPreviewPath("/token-generator/assets/app.js"), true);
  assert.equal(isTokenStudioPreviewPath("/%74oken-generator/"), true);
  assert.equal(isTokenStudioPreviewPath("/development-workspace/"), false);
  assert.equal(isTokenStudioPreviewPath("/token-generator-public/"), false);
});

test("private workspace and Token Studio routes retain the existing per-tab session scope", () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  for (const path of [
    "/development-workspace/",
    "/development-workspace/workspace.js",
    "/token-generator/",
    "/token-generator/assets/composer.js"
  ]) {
    const source = new Request("https://astrocrown.example/w/" + workspaceId + path);
    const routed = routeWorkspaceRequest(source);
    assert.equal(new URL(routed.url).pathname, path);
    assert.equal(workspaceIdForRequest(routed), workspaceId);
  }
});

test("unrecognized workspace-prefixed paths remain unavailable", () => {
  const source = new Request("https://astrocrown.example/w/Abcdefghijklmnopqrstuv/private-admin/");
  assert.throws(() => routeWorkspaceRequest(source), (error) => error && error.status === 404);
});


function createIsolatedStagingEnv(accountIdentifier, allowlist) {
  let sessionReads = 0;
  let assetReads = 0;
  const accountRow = accountIdentifier
    ? { account_identifier: accountIdentifier, account_id: "isolated-test-account" }
    : null;
  const DB = {
    prepare(sql) {
      assert.match(sql, /FROM auth_sessions s JOIN auth_accounts a/);
      return {
        bind() {
          return {
            async first() {
              sessionReads += 1;
              return accountRow;
            }
          };
        }
      };
    }
  };
  return {
    env: {
      DB,
      ENVIRONMENT: "staging",
      STAGING_ACCESS_MODE: "public",
      RATE_LIMIT_HMAC_KEY: "isolated-development-workspace-test-key-0001",
      RP_ID: "astrocrown.example",
      EXPECTED_ORIGIN: "https://astrocrown.example",
      DEVELOPMENT_WORKSPACE_ACCOUNT_IDS: allowlist,
      ASSETS: {
        async fetch(request) {
          assetReads += 1;
          const pathname = new URL(request.url).pathname;
          return new Response(
            pathname === "/token-generator/"
              ? "<!doctype html><html><head><title>Token Studio preview</title></head><body>Token Studio preview</body></html>"
              : "<!doctype html><html><head><title>Private development workspace</title></head><body>Private development workspace</body></html>",
            { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }
      }
    },
    get sessionReads() { return sessionReads; },
    get assetReads() { return assetReads; }
  };
}

function privateWorkspaceRequest(path, workspaceId, method = "GET") {
  const token = "isolated-test-session-token";
  const cookieName = "acrown_account_session_" + workspaceId;
  return new Request("https://astrocrown.example/w/" + workspaceId + path, {
    method,
    headers: {
      Cookie: cookieName + "=" + token,
      Accept: "text/html"
    }
  });
}

async function addPublicStagingAcknowledgement(request, secret) {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64url");
  const signed = "v1.2026-12-01-public-staging-v4." + expires + "." + nonce;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = Buffer.from(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("astro-staging-notice-ack\0" + signed))
  ).toString("base64url");
  const headers = new Headers(request.headers);
  headers.set("Cookie", headers.get("Cookie") + "; acrown_staging_notice_ack=" + signed + "." + signature);
  return new Request(request, { headers });
}

test("the real Worker serves the private workspace only to the exact allowlisted staging Account", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  const testEnv = createIsolatedStagingEnv(account.account_identifier, account.account_identifier);
  const response = await accountWorker.fetch(
    privateWorkspaceRequest("/development-workspace/", workspaceId),
    testEnv.env
  );

  assert.equal(response.status, 200);
  assert.match(await response.text(), /Private development workspace/);
  assert.equal(response.headers.get("Cache-Control"), "no-store, max-age=0");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");
  assert.equal(response.headers.get("X-Frame-Options"), "DENY");
  assert.equal(testEnv.sessionReads, 1);
  assert.equal(testEnv.assetReads, 1);
});

test("the real Worker serves the Token Studio frame only after the same server-side capability check", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  const testEnv = createIsolatedStagingEnv(account.account_identifier, account.account_identifier);
  const response = await accountWorker.fetch(
    privateWorkspaceRequest("/token-generator/", workspaceId),
    testEnv.env
  );

  assert.equal(response.status, 200);
  const previewHtml = await response.text();
  assert.match(previewHtml, /Token Studio preview/);
  assert.match(previewHtml, /<meta name="astro-account-runtime" content="worker-staging">/);
  assert.equal(response.headers.get("X-Frame-Options"), "SAMEORIGIN");
  assert.equal(response.headers.get("Cache-Control"), "no-store, max-age=0");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");
  assert.equal(testEnv.sessionReads, 1);
  assert.equal(testEnv.assetReads, 1);
});

test("the real Worker denies an ordinary Account before reading any private asset", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  const testEnv = createIsolatedStagingEnv("AC-AAAAAAAAAA", account.account_identifier);
  const response = await accountWorker.fetch(
    privateWorkspaceRequest("/development-workspace/", workspaceId),
    testEnv.env
  );

  assert.equal(response.status, 404);
  assert.equal(testEnv.sessionReads, 1);
  assert.equal(testEnv.assetReads, 0);
});

test("the staging Token Studio project API is private to the authorized development Account", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  const ordinary = createIsolatedStagingEnv("AC-AAAAAAAAAA", account.account_identifier);
  const request = await addPublicStagingAcknowledgement(
    privateWorkspaceRequest("/api/token-studio/projects", workspaceId),
    ordinary.env.RATE_LIMIT_HMAC_KEY
  );
  const response = await accountWorker.fetch(request, ordinary.env);
  assert.equal(response.status, 404);
  assert.equal(ordinary.sessionReads, 1);
  assert.equal(ordinary.assetReads, 0);
});

test("production never exposes the private Token Studio project API, even with a matching allowlist", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  const testEnv = createIsolatedStagingEnv(account.account_identifier, account.account_identifier);
  testEnv.env.ENVIRONMENT = "production";
  const response = await accountWorker.fetch(
    privateWorkspaceRequest("/api/token-studio/projects", workspaceId),
    testEnv.env
  );
  // The current Account Worker intentionally does not activate a production
  // runtime. It must fail closed before reading a session or any private asset.
  assert.equal(response.status, 503);
  assert.equal(testEnv.sessionReads, 0);
  assert.equal(testEnv.assetReads, 0);
});

test("missing or malformed capability configuration denies only the private route", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  for (const allowlist of [undefined, "", "AC-0123456789,not-an-account"]) {
    const testEnv = createIsolatedStagingEnv(account.account_identifier, allowlist);
    const response = await accountWorker.fetch(
      privateWorkspaceRequest("/development-workspace/", workspaceId),
      testEnv.env
    );
    assert.equal(response.status, 404);
    assert.equal(testEnv.sessionReads, 1);
    assert.equal(testEnv.assetReads, 0);
  }
});

test("a denied private request performs no session mutation or static-asset read", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  const testEnv = createIsolatedStagingEnv("AC-AAAAAAAAAA", account.account_identifier);
  const response = await accountWorker.fetch(
    privateWorkspaceRequest("/development-workspace/", workspaceId),
    testEnv.env
  );

  assert.equal(response.status, 404);
  assert.equal(testEnv.sessionReads, 1);
  assert.equal(testEnv.assetReads, 0);
  // The mock deliberately has no D1 run/batch methods: any attempted session
  // deletion, revocation, expiry change or Account mutation would fail the test.
});

test("mutating methods cannot use private preview routes or change Account state", async () => {
  const workspaceId = "Abcdefghijklmnopqrstuv";
  const testEnv = createIsolatedStagingEnv(account.account_identifier, account.account_identifier);
  const response = await accountWorker.fetch(
    privateWorkspaceRequest("/development-workspace/", workspaceId, "POST"),
    testEnv.env
  );

  assert.equal(response.status, 405);
  assert.equal(testEnv.sessionReads, 0);
  assert.equal(testEnv.assetReads, 0);
});
