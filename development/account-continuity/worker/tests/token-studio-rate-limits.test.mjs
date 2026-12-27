import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workerRoot = new URL("../", import.meta.url);
const config = JSON.parse(readFileSync(new URL("wrangler.jsonc", workerRoot), "utf8"));
const workerSource = readFileSync(new URL("src/index.js", workerRoot), "utf8");

const expectedNames = [
  "TOKEN_STUDIO_ACCOUNT_RPC_LIMITER",
  "TOKEN_STUDIO_PROVIDER_RPC_LIMITER",
  "TOKEN_STUDIO_ACCOUNT_SEND_LIMITER",
  "TOKEN_STUDIO_PROVIDER_SEND_LIMITER",
];

test("local Worker config includes all narrow Token Studio RPC rate limits", () => {
  const bindings = config.ratelimits || [];
  assert.deepEqual(bindings.map((item) => item.name), expectedNames);
  assert.ok(bindings.every((item) =>
    /^[1-9]\d*$/.test(item.namespace_id) &&
    Number.isInteger(item.simple?.limit) &&
    [10, 60].includes(item.simple?.period)
  ));
});

test("staging rate-limit namespaces are explicit and isolated from local", () => {
  const local = config.ratelimits || [];
  const staging = config.env?.staging?.ratelimits || [];
  assert.deepEqual(staging.map((item) => item.name), expectedNames);
  const localIds = new Set(local.map((item) => item.namespace_id));
  assert.ok(staging.every((item) => !localIds.has(item.namespace_id)));
});

test("Mainnet RPC enforces Worker bindings, not per-request D1 event writes", () => {
  const start = workerSource.indexOf('if (url.pathname === "/api/token-studio/solana/mainnet-rpc")');
  const end = workerSource.indexOf('if (url.pathname === "/api/diagnostics/runtime"', start);
  assert.ok(start >= 0 && end > start);
  const route = workerSource.slice(start, end);
  assert.match(route, /TOKEN_STUDIO_ACCOUNT_RPC_LIMITER/);
  assert.match(route, /TOKEN_STUDIO_PROVIDER_RPC_LIMITER/);
  assert.match(route, /TOKEN_STUDIO_ACCOUNT_SEND_LIMITER/);
  assert.match(route, /TOKEN_STUDIO_PROVIDER_SEND_LIMITER/);
  assert.doesNotMatch(route, /rateLimit\(db/);
  assert.match(workerSource, /async function enforceWorkerRateLimit\(/);\n  assert.doesNotMatch(workerSource, /async function rateLimitGlobal\(/);
});
