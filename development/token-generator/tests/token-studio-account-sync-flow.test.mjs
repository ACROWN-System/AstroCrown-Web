import test from "node:test";
import assert from "node:assert/strict";
import { initializeTokenStudioAccountSync } from "../token-studio-account-sync.mjs";
import {
  getTokenStudioProject,
  listTokenStudioProjects,
  saveTokenStudioProject
} from "../project-workspace.mjs";

const ACCOUNT = "AC-8FBAF0BC86";
const PROJECT_ID = "project-identifier-sync-0001";

function snapshot(tokenName = "Sync token") {
  return {
    version: 5,
    savedAt: "2026-12-28T00:00:00.000Z",
    purpose: "community",
    mode: "devnet",
    chain: "solana",
    token: {
      name: tokenName,
      symbol: "SYNC",
      decimals: 6,
      initialSupply: "1000",
      mintAuthorityPolicy: "retain",
      freezeAuthority: "none",
      metadataUri: "",
      network: "solana-devnet",
      initialRecipientAddress: ""
    },
    declaredPrice: null,
    optionalFeatures: {},
    preferredDomain: "",
    mediaSelections: { logoFormat: "", animationFormat: "" }
  };
}

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function fakeDocument() {
  const buttonListeners = new Map();
  const button = {
    disabled: false,
    addEventListener(type, callback) { buttonListeners.set(type, callback); }
  };
  const status = { dataset: {}, textContent: "" };
  const conflictContainer = {
    hidden: true,
    children: [],
    replaceChildren(...children) { this.children = [...children]; },
    append(...children) { this.children.push(...children); }
  };
  const runtime = { content: "worker-staging" };
  return {
    button,
    status,
    conflictContainer,
    buttonListeners,
    querySelector(selector) {
      if (selector === "#sync-account-projects-button") return button;
      if (selector === "#account-project-sync-status") return status;
      if (selector === "#account-project-sync-conflicts") return conflictContainer;
      if (selector === 'meta[name="astro-account-runtime"]') return runtime;
      return null;
    },
    createElement() {
      return {
        children: [],
        dataset: {},
        addEventListener() {},
        append(...children) { this.children.push(...children); }
      };
    }
  };
}

function createAccountApi() {
  const rows = new Map();
  const requests = [];
  let clock = 1;
  function response(body, status = 200) {
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  }
  async function fetchImpl(url, init = {}) {
    const parsed = new URL(url, "https://astrocrown.test");
    const path = parsed.pathname.replace(/^\/w\/[A-Za-z0-9_-]{22}/, "");
    const method = init.method || "GET";
    requests.push({ method, path });
    if (path === "/api/account/status" && method === "GET") {
      return response({ authenticated: true, accountIdentifier: ACCOUNT });
    }
    if (path === "/api/token-studio/projects" && method === "GET") {
      return response({
        projects: [...rows.values()].map(row => ({
          projectId: row.project.id,
          name: row.project.name,
          revision: row.revision,
          updatedAt: row.updatedAt,
          archivedAt: row.project.archivedAt,
          deletedAt: row.deletedAt
        }))
      });
    }
    const match = /^\/api\/token-studio\/projects\/([A-Za-z0-9-]{16,80})$/.exec(path);
    if (!match) return response({ error: "Not found" }, 404);
    const projectId = decodeURIComponent(match[1]);
    const current = rows.get(projectId);
    if (method === "GET") {
      if (!current || current.deletedAt) return response({ error: "Not found" }, 404);
      return response({
        project: current.project,
        revision: current.revision,
        updatedAt: current.updatedAt,
        deletedAt: null
      });
    }
    if (method === "PUT") {
      const payload = JSON.parse(init.body || "{}");
      const expected = payload.expectedRevision;
      if (expected === 0) {
        if (current) return response({ error: "Already exists" }, 409);
        const updatedAt = new Date(Date.UTC(2026, 11, 29, 3, clock++)).toISOString();
        const project = { ...payload.project, id: projectId, updatedAt };
        const row = { project, revision: 1, updatedAt, deletedAt: null };
        rows.set(projectId, row);
        return response(row);
      }
      if (!current || current.deletedAt) return response({ error: "Not found" }, 404);
      if (current.revision !== expected) return response({ error: "Conflict" }, 409);
      const updatedAt = new Date(Date.UTC(2026, 11, 29, 3, clock++)).toISOString();
      current.project = { ...payload.project, id: projectId, updatedAt };
      current.revision += 1;
      current.updatedAt = updatedAt;
      return response(current);
    }
    if (method === "DELETE") {
      if (!current || current.deletedAt) return response({ error: "Not found" }, 404);
      const payload = JSON.parse(init.body || "{}");
      if (payload.expectedRevision !== current.revision) return response({ error: "Conflict" }, 409);
      current.project = null;
      current.revision += 1;
      current.updatedAt = new Date(Date.UTC(2026, 11, 29, 3, clock++)).toISOString();
      current.deletedAt = current.updatedAt;
      return response({ projectId, revision: current.revision, deletedAt: current.deletedAt });
    }
    return response({ error: "Method not allowed" }, 405);
  }
  return { fetchImpl, rows, requests };
}

function withBrowserGlobals(run) {
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  const previousConfirm = Object.getOwnPropertyDescriptor(globalThis, "confirm");
  Object.defineProperty(globalThis, "location", { configurable: true, value: { protocol: "https:" } });
  globalThis.confirm = () => true;
  return Promise.resolve().then(run).finally(() => {
    if (previousLocation) Object.defineProperty(globalThis, "location", previousLocation);
    else delete globalThis.location;
    if (previousConfirm) Object.defineProperty(globalThis, "confirm", previousConfirm);
    else delete globalThis.confirm;
  });
}

function makeLocalProject(storage, name = "Browser project", id = PROJECT_ID, now = "2026-12-28T00:00:00.000Z", tokenName = "Sync token") {
  return saveTokenStudioProject(storage, { name, snapshot: snapshot(tokenName) }, {
    createId: () => id,
    now
  });
}

function initialize(storage, api) {
  const ui = fakeDocument();
  const handler = initializeTokenStudioAccountSync({
    document: ui,
    storage,
    fetchImpl: api.fetchImpl,
    apiPath: path => "/w/AbCdEf0123456789012345" + path
  });
  return { ...ui, handler };
}

test("Sync with Account uploads a local project only after explicit user confirmation", async () => {
  await withBrowserGlobals(async () => {
    const storage = new MemoryStorage();
    makeLocalProject(storage);
    const api = createAccountApi();
    const ui = initialize(storage, api);
    assert.equal(ui.handler.available, true);
    assert.equal(api.requests.length, 0, "Account synchronization must not run during initialization.");
    assert.equal(await ui.handler.sync(), true, ui.status.textContent);
    assert.equal(api.rows.size, 1);
    assert.equal(api.rows.get(PROJECT_ID).project.name, "Browser project");
    assert.equal(getTokenStudioProject(storage, PROJECT_ID).name, "Browser project");
    assert.ok(api.requests.some(item => item.method === "PUT" && item.path.endsWith(PROJECT_ID)));
    assert.match(ui.status.textContent, /Completed 1 safe project synchronization action/);
  });
});

test("an interrupted Account upload preserves the local project and can be retried", async () => {
  await withBrowserGlobals(async () => {
    const storage = new MemoryStorage();
    makeLocalProject(storage);
    const api = createAccountApi();
    const originalFetch = api.fetchImpl;
    let failFirstUpload = true;
    api.fetchImpl = async (url, init = {}) => {
      if ((init.method || "GET") === "PUT" && failFirstUpload) {
        failFirstUpload = false;
        return {
          ok: false,
          status: 503,
          json: async () => ({ error: "Temporary Account project-storage outage." })
        };
      }
      return originalFetch(url, init);
    };
    const ui = initialize(storage, api);
    assert.equal(api.requests.length, 0, "Initialization must not call Account endpoints.");
    assert.equal(await ui.handler.sync(), false);
    assert.equal(getTokenStudioProject(storage, PROJECT_ID).name, "Browser project");
    assert.equal(api.rows.size, 0);
    assert.match(ui.status.textContent, /Temporary Account project-storage outage/);

    assert.equal(await ui.handler.sync(), true, ui.status.textContent);
    assert.equal(api.rows.size, 1);
    assert.equal(getTokenStudioProject(storage, PROJECT_ID).name, "Browser project");
    assert.match(ui.status.textContent, /Completed 1 safe project synchronization action/);
  });
});

test("Sync with Account downloads a new remote project into the browser workspace", async () => {
  await withBrowserGlobals(async () => {
    const storage = new MemoryStorage();
    const api = createAccountApi();
    const project = {
      id: PROJECT_ID,
      name: "Remote project",
      createdAt: "2026-12-28T00:00:00.000Z",
      updatedAt: "2026-12-29T01:00:00.000Z",
      archivedAt: null,
      deployments: [],
      snapshot: snapshot("Remote token")
    };
    api.rows.set(PROJECT_ID, { project, revision: 3, updatedAt: project.updatedAt, deletedAt: null });
    const ui = initialize(storage, api);
    assert.equal(await ui.handler.sync(), true);
    assert.equal(listTokenStudioProjects(storage).length, 1);
    assert.equal(getTokenStudioProject(storage, PROJECT_ID).name, "Remote project");
    assert.ok(api.requests.some(item => item.method === "GET" && item.path.endsWith(PROJECT_ID)));
  });
});

test("concurrent browser and Account edits are surfaced and resolved with an explicit revision-safe choice", async () => {
  await withBrowserGlobals(async () => {
    const storage = new MemoryStorage();
    const local = makeLocalProject(storage);
    const api = createAccountApi();
    const ui = initialize(storage, api);
    assert.equal(await ui.handler.sync(), true);
    assert.equal(api.rows.get(PROJECT_ID).revision, 1);

    saveTokenStudioProject(storage, {
      id: local.id,
      name: "Browser changed",
      snapshot: snapshot("Browser token")
    }, { now: "2026-12-29T04:00:00.000Z" });
    const remote = api.rows.get(PROJECT_ID);
    remote.project = { ...remote.project, name: "Account changed", snapshot: snapshot("Account token") };
    remote.revision = 2;
    remote.updatedAt = "2026-12-29T04:01:00.000Z";

    assert.equal(await ui.handler.sync(), false, ui.status.textContent);
    assert.equal(ui.handler.pendingConflicts.size, 1);
    assert.match(ui.status.textContent, /1 conflict/);
    assert.equal(api.rows.get(PROJECT_ID).project.name, "Account changed");

    assert.equal(await ui.handler.resolve(PROJECT_ID, "local"), true, ui.status.textContent);
    assert.equal(api.rows.get(PROJECT_ID).project.name, "Browser changed");
    assert.equal(api.rows.get(PROJECT_ID).revision, 3);
    assert.equal(ui.handler.pendingConflicts.size, 0);
  });
});

test("the Account sync control stays disabled outside the HTTPS Account Worker runtime", async () => {
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { configurable: true, value: { protocol: "https:" } });
  try {
    const ui = fakeDocument();
    ui.querySelector('meta[name="astro-account-runtime"]').content = "public-preview";
    const handler = initializeTokenStudioAccountSync({
      document: ui,
      storage: new MemoryStorage(),
      fetchImpl: async () => { throw new Error("must not fetch"); },
      apiPath: path => path
    });
    assert.equal(handler.available, false);
    assert.equal(ui.button.disabled, true);
    assert.match(ui.status.textContent, /only in the authenticated AstroCrown staging workspace/);
  } finally {
    if (previousLocation) Object.defineProperty(globalThis, "location", previousLocation);
    else delete globalThis.location;
  }
});
