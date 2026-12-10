import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  workspaceIdForRequest,
  sessionCookieNameForWorkspace,
  workspaceCookiePath,
  workspaceSessionHash,
  workspaceChallengeId,
  challengeBelongsToWorkspace,
  routeWorkspaceRequest,
} from "../src/index.js";

const origin = "https://astrocrown-account-staging-staging.workers.dev";
const workspaceA = "0123456789abcdefghijkl";
const workspaceB = "abcdefghij0123456789kl";

test("workspace API routing strips only a valid workspace prefix and retains its server context", () => {
  const original = new Request(origin + "/w/" + workspaceA + "/api/account/status", {
    headers: { Accept: "application/json" },
  });

  const routed = routeWorkspaceRequest(original);

  assert.equal(new URL(routed.url).pathname, "/api/account/status");
  assert.equal(workspaceIdForRequest(routed), workspaceA);
  assert.equal(workspaceIdForRequest(original), "legacy");
});

test("legacy API requests remain explicitly in the legacy context", () => {
  const request = new Request(origin + "/api/account/status");
  const routed = routeWorkspaceRequest(request);

  assert.equal(routed, request);
  assert.equal(workspaceIdForRequest(routed), "legacy");
  assert.equal(sessionCookieNameForWorkspace("legacy"), "acrown_account_session");
  assert.equal(workspaceCookiePath("legacy"), "/");
});

test("each workspace receives a distinct HttpOnly cookie name and path scope", async () => {
  const cookieA = sessionCookieNameForWorkspace(workspaceA);
  const cookieB = sessionCookieNameForWorkspace(workspaceB);

  assert.notEqual(cookieA, cookieB);
  assert.equal(cookieA, "acrown_account_session_" + workspaceA);
  assert.equal(workspaceCookiePath(workspaceA), "/w/" + workspaceA + "/");
  assert.equal(workspaceCookiePath(workspaceB), "/w/" + workspaceB + "/");

  const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(source, /HttpOnly; SameSite=Strict/);
  assert.match(source, /function sessionCookie\(token, url, workspaceId\)/);
});

test("session token hashes are domain-separated by workspace", async () => {
  const token = "synthetic-session-token-for-regression-only";
  const legacy = await workspaceSessionHash("legacy", token);
  const first = await workspaceSessionHash(workspaceA, token);
  const second = await workspaceSessionHash(workspaceB, token);

  assert.notEqual(first, legacy);
  assert.notEqual(second, legacy);
  assert.notEqual(first, second);
  assert.equal(first, await workspaceSessionHash(workspaceA, token));
});

test("primary-wallet challenges are bound to the workspace that issued them", () => {
  const requestA = routeWorkspaceRequest(new Request(origin + "/w/" + workspaceA + "/api/account/status"));
  const requestB = routeWorkspaceRequest(new Request(origin + "/w/" + workspaceB + "/api/account/status"));
  const challengeA = workspaceChallengeId(requestA);

  assert.match(challengeA, new RegExp("^" + workspaceA + "_[A-Za-z0-9_-]{32}$"));
  assert.equal(challengeBelongsToWorkspace(challengeA, workspaceA), true);
  assert.equal(challengeBelongsToWorkspace(challengeA, workspaceB), false);
  assert.equal(challengeBelongsToWorkspace(challengeA, "legacy"), false);

  const legacyRequest = routeWorkspaceRequest(new Request(origin + "/api/account/status"));
  const legacyChallenge = workspaceChallengeId(legacyRequest);
  assert.match(legacyChallenge, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(challengeBelongsToWorkspace(legacyChallenge, "legacy"), true);
});

test("malformed workspace prefixes fail closed", () => {
  assert.throws(
    () => routeWorkspaceRequest(new Request(origin + "/w/not-a-valid-workspace/api/account/status")),
    error => error && error.status === 404,
  );
});

test("all four supported primary-wallet families issue workspace-bound challenges", async () => {
  const source = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.equal(
    source.split("const challengeId = workspaceChallengeId(request);").length - 1,
    4,
    "EVM, Solana, Bitcoin and TRON must all bind their authentication challenges to the issuing workspace",
  );
});

test("browser UI persists an independent tab workspace and offers a no-opener new workspace", async () => {
  const ui = await readFile(new URL("../../prototype/account-ui.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../../../index.html", import.meta.url), "utf8");

  assert.match(ui, /window\.crypto\.getRandomValues\(random\)/);
  assert.match(ui, /sessionStorage\.setItem\(workspaceStorageKey, workspaceId\)/);
  assert.match(ui, /Object\.defineProperty\(window, "AstroCrownAccountWorkspaceAPI"/);
  assert.match(ui, /apiPath: function \(path\)[\s\S]*?return "\/w\/" \+ accountWorkspaceId \+ path/);
  assert.match(ui, /requestPath = window\.AstroCrownAccountWorkspaceAPI\.apiPath\(path\)/);
  assert.match(ui, /astrocrown_new_workspace/);
  assert.match(ui, /newWorkspaceUrl\.hash = ""/);
  assert.match(html, /data-account-menu-action="new-workspace" target="_blank" rel="noopener noreferrer"/);
});
