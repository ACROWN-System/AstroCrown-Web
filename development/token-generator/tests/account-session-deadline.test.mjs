import assert from "node:assert/strict";
import test from "node:test";
import { readAccountSessionContextWithDeadline } from "../account-session-deadline.mjs";

const ORIGIN = "https://astrocrown.test";
const WORKSPACE_ID = "abcdefghijklmnopqrstuv";
const STORAGE_KEY = "astrocrown.account.workspace.v1";

function sessionStorage(workspaceId = WORKSPACE_ID) {
  return {
    getItem(key) {
      return key === STORAGE_KEY ? workspaceId : null;
    },
  };
}

function statusResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("Account status precheck returns an authenticated context and clears its deadline", async () => {
  let request;
  const result = await readAccountSessionContextWithDeadline({
    origin: ORIGIN,
    sessionStorage: sessionStorage(),
    timeoutMs: 500,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return statusResponse({
        authenticated: true,
        accountIdentifier: "AC-0123456789",
        primaryIdentityWallet: {
          address: "So11111111111111111111111111111111111111112",
          chainNamespace: "solana",
          chainReference: "solana-mainnet",
          family: "solana",
          immutable: true,
        },
      });
    },
  });

  assert.equal(request.url, ORIGIN + "/w/" + WORKSPACE_ID + "/api/account/status");
  assert.equal(request.options.credentials, "same-origin");
  assert.ok(request.options.signal instanceof AbortSignal);
  assert.equal(request.options.signal.aborted, false);
  assert.equal(result.authenticated, true);
  assert.equal(result.accountIdentifier, "AC-0123456789");
  assert.equal(result.primaryIdentityWallet.immutable, true);
});

test("a stalled Account status request is aborted and returns a retryable timeout", async () => {
  let requestSignal;
  await assert.rejects(
    readAccountSessionContextWithDeadline({
      origin: ORIGIN,
      sessionStorage: sessionStorage(),
      timeoutMs: 100,
      fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
        requestSignal = options.signal;
        options.signal.addEventListener("abort", () => reject(new Error("request aborted")), { once: true });
      }),
    }),
    /Account session verification timed out/,
  );
  assert.ok(requestSignal instanceof AbortSignal);
  assert.equal(requestSignal.aborted, true);
});

test("missing workspace does not issue an Account status request", async () => {
  let called = false;
  const result = await readAccountSessionContextWithDeadline({
    origin: ORIGIN,
    sessionStorage: sessionStorage(null),
    fetchImpl: async () => { called = true; throw new Error("must not call"); },
  });
  assert.equal(called, false);
  assert.equal(result.authenticated, false);
  assert.equal(result.workspaceAvailable, false);
});

test("invalid dependencies and timeout values are rejected before a request", async () => {
  let called = false;
  await assert.rejects(
    readAccountSessionContextWithDeadline({
      fetchImpl: null,
      sessionStorage: sessionStorage(),
    }),
    /Fetch-compatible/,
  );
  await assert.rejects(
    readAccountSessionContextWithDeadline({
      timeoutMs: 99,
      sessionStorage: sessionStorage(),
      fetchImpl: async () => { called = true; },
    }),
    /between 100 and 30000/,
  );
  assert.equal(called, false);
});
