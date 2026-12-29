import test from "node:test";
import assert from "node:assert/strict";
import {
  planAccountProjectSync
} from "../token-studio-account-sync.mjs";

const local = {
  id: "project-identifier-sync-0001",
  name: "Local project",
  createdAt: "2026-12-28T00:00:00.000Z",
  updatedAt: "2026-12-29T00:00:00.000Z",
  archivedAt: null,
  deployments: [],
  snapshot: { version: 5, mode: "devnet", chain: "solana", purpose: "community" }
};

const remoteRow = (overrides = {}) => ({
  projectId: local.id,
  name: local.name,
  revision: 1,
  updatedAt: "2026-12-29T00:00:00.000Z",
  archivedAt: null,
  deletedAt: null,
  ...overrides
});

const state = (overrides = {}) => ({
  version: 1,
  projects: {
    [local.id]: {
      revision: 1,
      fingerprint: "a".repeat(64),
      deletedAt: null
    },
    ...overrides
  }
});

test("new local-only projects are planned for upload, not automatic mutation", () => {
  const plan = planAccountProjectSync([local], [], state());
  assert.equal(plan.length, 1);
  assert.equal(plan[0].action, "conflict");
  const newLocalState = { version: 1, projects: {} };
  assert.equal(planAccountProjectSync([local], [], newLocalState)[0].action, "upload");
});

test("new Account-only projects are planned for import and remote tombstones remain visible", () => {
  assert.equal(planAccountProjectSync([], [remoteRow()], { version: 1, projects: {} })[0].action, "import");
  assert.equal(planAccountProjectSync([], [remoteRow({ deletedAt: "2026-12-29T01:00:00.000Z" })], state())[0].action, "tombstone");
});

test("local and Account copies with unknown divergent history require conflict classification", () => {
  const plan = planAccountProjectSync(
    [{ ...local, name: "Changed local" }],
    [remoteRow()],
    { version: 1, projects: {} }
  );
  assert.equal(plan[0].action, "fetch-and-classify");
});

test("concurrent local and Account edits are classified as conflicts rather than last-write-wins", () => {
  const previous = { revision: 2, fingerprint: "previous", deletedAt: null };
  const action = classifyAccountProjectSync(
    { ...local, name: "Browser edit" },
    { ...local, name: "Account edit" },
    previous
  );
  assert.equal(action, "conflict");
});

test("a remote deletion with a browser copy is classified as a conflict until its baseline is checked", () => {
  const plan = planAccountProjectSync(
    [local],
    [remoteRow({ deletedAt: "2026-12-29T02:00:00.000Z" })],
    state()
  );
  assert.equal(plan[0].action, "conflict");
});

