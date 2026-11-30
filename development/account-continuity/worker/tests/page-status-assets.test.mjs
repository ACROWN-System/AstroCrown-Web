import assert from "node:assert/strict";
import test from "node:test";
import { staticAssets } from "../src/index.js";

test("missing HTML navigation receives the destination status page but retains HTTP 404", async () => {
  const requested = [];
  const env = { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname;
    requested.push(path);
    if (path === "/coming-soon") {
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
  assert.deepEqual(requested, ["/market-research/", "/coming-soon"]);
});

test("missing HTML navigation follows a same-origin asset redirect before applying the Coming Soon fallback", async () => {
  const requested = [];
  const env = { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname;
    requested.push(path);
    if (path === "/market-research/") {
      return new Response(null, { status: 307, headers: { Location: "/market-research" } });
    }
    if (path === "/coming-soon") {
      return new Response("<html><head><title>Coming Soon</title></head><body>Coming Soon</body></html>", {
        status: 200, headers: { "Content-Type": "text/html; charset=utf-8" }
      });
    }
    return new Response("not found", { status: 404 });
  } } };

  const response = await staticAssets(new Request("https://astrocrown.example/market-research/", {
    headers: { Accept: "text/html" }
  }), env);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("X-AstroCrown-Page-Status"), "coming-soon");
  assert.match(await response.text(), /Coming Soon/);
  assert.deepEqual(requested, ["/market-research/", "/market-research", "/coming-soon"]);
});

test("same-origin canonical redirects to existing pages are preserved", async () => {
  const requested = [];
  const env = { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname;
    requested.push(path);
    if (path === "/supporters") {
      return new Response(null, { status: 307, headers: { Location: "/supporters/" } });
    }
    if (path === "/supporters/") {
      return new Response("<html><head></head><body>Genesis</body></html>", { status: 200 });
    }
    return new Response("not found", { status: 404 });
  } } };

  const response = await staticAssets(new Request("https://astrocrown.example/supporters", {
    headers: { Accept: "text/html" }
  }), env);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("Location"), "/supporters/");
  assert.deepEqual(requested, ["/supporters", "/supporters/"]);
});

test("same-origin asset redirect cycles fail closed to the branded 404 fallback", async () => {
  const requested = [];
  const env = { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname;
    requested.push(path);
    if (path === "/future/") {
      return new Response(null, { status: 307, headers: { Location: "/future" } });
    }
    if (path === "/future") {
      return new Response(null, { status: 307, headers: { Location: "/future/" } });
    }
    if (path === "/coming-soon") {
      return new Response("<html><head></head><body>Coming Soon</body></html>", { status: 200 });
    }
    return new Response("not found", { status: 404 });
  } } };

  const response = await staticAssets(new Request("https://astrocrown.example/future/", {
    headers: { Accept: "text/html" }
  }), env);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("X-AstroCrown-Page-Status"), "coming-soon");
  assert.match(await response.text(), /Coming Soon/);
  assert.deepEqual(requested, ["/future/", "/future", "/coming-soon"]);
});

test("Coming Soon fallback uses the extensionless canonical asset URL, not its redirecting .html alias", async () => {
  const requested = [];
  const env = { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname;
    requested.push(path);
    if (path === "/coming-soon.html") {
      return new Response(null, { status: 307, headers: { Location: "/coming-soon" } });
    }
    if (path === "/coming-soon") {
      return new Response("<html><head><title>Coming Soon</title></head><body>Coming Soon</body></html>", {
        status: 200, headers: { "Content-Type": "text/html; charset=utf-8" }
      });
    }
    return new Response("not found", { status: 404 });
  } } };

  const response = await staticAssets(new Request("https://astrocrown.example/__missing_document__/", {
    headers: { Accept: "text/html" }
  }), env);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("X-AstroCrown-Page-Status"), "coming-soon");
  assert.match(await response.text(), /Coming Soon/);
  assert.deepEqual(requested, ["/__missing_document__/", "/coming-soon"]);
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
