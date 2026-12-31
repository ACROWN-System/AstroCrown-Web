import assert from "node:assert/strict";
import test from "node:test";
import {
  hasDevelopmentWorkspaceAccess,
  isDevelopmentWorkspaceProtectedPath,
  isTokenStudioPreviewPath
} from "../src/development-workspace-access.js";
import {
  routeWorkspaceRequest,
  workspaceIdForRequest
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
