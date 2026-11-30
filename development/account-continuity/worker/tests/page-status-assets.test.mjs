import assert from "node:assert/strict";
import test from "node:test";
import { staticAssets } from "../src/index.js";

test("missing HTML navigation receives the destination status page but retains HTTP 404", async () => {
  const requested = [];
  const env = { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname;
    requested.push(path);
    if (path === "/coming-soon.html") {
      return new Response("<html><head><title>Coming Soon</title></head><body><main>Coming Soon</main></body></html>", {
        status: 200, headers: { "Content-Type": "text/html; charset=utf-8" }
      });
    }
    return new Response("not found", { status: 404 });
  } } };
  const response = await staticAssets(new Request("https://astrocrown.example/market-research/", {
    headers: { Accept: "text/html,application/xhtml+xml" }
  }), env);
  assert.equal(response.status, 404);
  const body = await response.text();
  assert.match(body, /Coming Soon/);
  assert.ok(body.includes('<base href="/">'));
  assert.equal(response.headers.get("X-AstroCrown-Page-Status"), "coming-soon");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.deepEqual(requested, ["/market-research/", "/coming-soon.html"]);
});

test("missing scripts and images keep their original 404 and do not use HTML fallback", async () => {
  const requested = [];
  const env = { ASSETS: { async fetch(request) {
    requested.push(new URL(request.url).pathname);
    return new Response("not found", { status: 404 });
  } } };
  const script = await staticAssets(new Request("https://astrocrown.example/missing.js", {
    headers: { Accept: "*/*" }
  }), env);
  const image = await staticAssets(new Request("https://astrocrown.example/missing.png", {
    headers: { Accept: "text/html" }
  }), env);
  assert.equal(script.status, 404);
  assert.equal(image.status, 404);
  assert.deepEqual(requested, ["/missing.js", "/missing.png"]);
});

test("HEAD navigation to a missing page receives 404 status headers and no body", async () => {
  const env = { ASSETS: { async fetch(request) {
    if (new URL(request.url).pathname === "/coming-soon.html") {
      return new Response("<html><head><title>Coming Soon</title></head><body>status</body></html>", { status: 200, headers: { "Content-Type": "text/html" } });
    }
    return new Response(null, { status: 404 });
  } } };
  const response = await staticAssets(new Request("https://astrocrown.example/future-page/", {
    method: "HEAD", headers: { Accept: "text/html" }
  }), env);
  assert.equal(response.status, 404);
  assert.equal(await response.text(), "");
  assert.equal(response.headers.get("X-AstroCrown-Page-Status"), "coming-soon");
});
