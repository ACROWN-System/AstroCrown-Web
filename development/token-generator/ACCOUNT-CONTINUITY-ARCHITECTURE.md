# Token Studio Account Continuity — Architecture and Implementation Status

**Status:** The account-scoped persistence API, migration, and explicit browser-to-Account sync/restore/conflict UI are implemented in source. The migration is not applied and the Worker is not deployed with these endpoints; cross-device continuity is therefore not operational.
**Reviewed against:** Token Studio continuity source on 2026-12-30 (PRs #331 and #332); staging remains gated.
**Scope:** Account-backed project continuity for Token Studio.

## 1. Objective and ownership

Allow a user to resume Token Studio projects after sign-out, on another browser or on another device, without rebuilding their configuration.

Token Studio remains the authoritative product workspace and owns the project schema, lifecycle, validation, deployment references and user experience. The Account system supplies authenticated account identity and a narrowly scoped persistence transport through the existing Account Worker. The Account dashboard receives only a Token Studio entry point and selected aggregate capability/status information. It must not receive project names, configurations, source previews, detailed creation history, deployment internals or private project content.

Account authentication is not wallet authorization. Saving or loading a project must never connect a wallet, request a signature, prepare a transaction, change token settings or authorize a payment.

## 2. Current baseline

The current browser-local workspace uses `astrocrown.token-studio.projects.v1`, supports up to 25 total project records (including archived records), and applies a 512,000-character serialized-workspace ceiling plus a 32,768-character serialized-snapshot ceiling. These current local checks use JavaScript string length, not UTF-8 byte length; the server must enforce actual request and stored-payload byte limits independently. The workspace already supports rename, duplicate, archive/restore, delete and portable Token Blueprint import/export. DevNet deployment references are linked only after independent finalized readback. The explicit Account sync implementation is layered on this browser-local workspace; until staging migration and matching Worker activation, local mode and portable export remain the operational continuity options.

The Account Worker already provides same-origin authenticated sessions, path-scoped browser-workspace sessions and an authenticated Mainnet read-only RPC gateway. Its per-browser workspace identifier is routing/session-isolation metadata, not a durable account identifier. Project records must therefore be keyed to the server-authenticated account, never to a client-supplied account ID or browser workspace ID.

## 3. Implemented storage boundary

Migration `development/account-continuity/worker/migrations/0014_token-studio-projects.sql` adds a dedicated Token Studio table to the existing Account D1 schema. It does not create a separate database, change the D1 binding or modify the pinned database ID. The table stores only an account-scoped project record, revision, timestamps and a deletion tombstone.

Candidate row fields:

- `account_id`: foreign key obtained only from the authenticated server-side account context.
- `project_id`: cryptographically random opaque Token Studio project identifier, unique within the account.
- `project_name`: validated display name.
- `project_json`: validated Token Studio project snapshot and permitted public deployment references.
- `revision`: monotonically increasing optimistic-concurrency version.
- `created_at`, `updated_at`: server timestamps.
- `deleted_at`: a durable deletion marker used to prevent stale devices from silently resurrecting a deleted project. On deletion, the stored project JSON is reduced to `{}` while the small tombstone and revision metadata remain; the original project name is replaced with a generic deletion label.

Use an account-scoped unique key on `(account_id, project_id)` and an index for account/project update ordering. Never accept `account_id`, owner identity or authorization scope from the request body as authority.

The server enforces at most 25 non-deleted project records per account, including archived records, a 40 KB UTF-8 byte ceiling per stored project JSON document, and a 512,000-byte aggregate ceiling across non-deleted project JSON documents. Snapshot payloads retain the existing 32,768-byte ceiling. The migration independently constrains stored project JSON to 40,960 bytes. Bound each request before parsing, validate the full project shape server-side, reject unknown or oversized fields, and preserve exact integer/string representations in on-chain references.

Persist only information needed to restore the Token Studio project: user-selected configuration, supported options, project lifecycle state, NOVA decisions/explanations that are part of the saved project, quote versions, outstanding tasks and public on-chain references. Do not persist general help-chat transcripts. Never persist private keys, seed phrases, wallet credentials, provider secrets or signed transaction payloads.

## 4. Implemented API contract

All endpoints remain same-origin and under the existing workspace-prefixed Account Worker route. The server authenticates the current session and derives the account identity before accessing project data.

- `GET /api/token-studio/projects`: list minimal project summaries for the authenticated account.
- `GET /api/token-studio/projects/{projectId}`: retrieve one validated project owned by that account.
- `PUT /api/token-studio/projects/{projectId}`: create or update a project with an expected revision.
- `DELETE /api/token-studio/projects/{projectId}`: delete the selected project and propagate deletion safely to other devices.

A revision mismatch returns HTTP 409; it never silently overwrites a newer project. `expectedRevision: 0` is create-only; updates and deletes must supply the current positive revision. Delete creates a tombstone and strips the stored project JSON, while list responses retain only minimal tombstone metadata. Do not use last-write-wins for token configuration or deployment records. The API is source-implemented but not operational until the migration and Worker are deployed together.

The API reuses the Worker's existing session, workspace-prefixed HttpOnly cookie, origin/CSRF protections, request-size limits, no-store response policy, per-account rate limiting and secure headers. Reads are rate-limited to 120 requests/minute/account, writes to 30/minute/account, and deletes to 20/minute/account. It does not broaden the Mainnet RPC proxy or create a general-purpose data endpoint. The API derives `account_id` only from `activeAccount`; neither `account_id` nor the browser workspace identifier is accepted as an ownership claim from the client.

## 5. Local-to-account synchronization

The browser implementation now provides an explicit **Sync with Account** action. It is disabled outside the authenticated HTTPS Account Worker runtime. Sign-in is checked only after the user presses the control; there is no login-triggered or page-load synchronization.

The source implementation:

- previews the destination Account and project-level actions before upload, download, update or deletion, and requires explicit confirmation before data-changing synchronization;
- keeps browser-local projects and deployment recovery references available, and supports portable Token Blueprint export independently;
- scopes local sync metadata to a SHA-256 hash of the authenticated Account identifier and stores only per-project revisions, fingerprints and deletion markers there;
- compares validated project content using SHA-256 fingerprints and optimistic remote revisions; it never applies last-write-wins;
- rechecks the complete captured browser project record before a delayed Account restore or local deletion; timestamps alone are not treated as unique revisions, so a same-millisecond edit is not overwritten or deleted;
- detects concurrent local edits and offers explicit **Keep browser copy** / **Use Account copy** conflict choices;
- retains Account deletion tombstones so stale devices do not silently resurrect deleted projects;
- imports Account projects only into the local Token Studio workspace and never copies detailed project data into the Account dashboard.

These are source-level behaviors with deterministic unit/flow tests, including a regression test where a local edit reuses the same timestamp but must still block an Account restore or deletion. They are not yet operational across devices because migration `0014_token-studio-projects.sql` and the matching Account Worker endpoints have not been activated in staging. A failed or interrupted transfer must leave enough local data and recovery references to retry synchronization; unresolved conflicts remain under the user's control.

## 6. Account dashboard boundary

The Account dashboard must not become a second Token Studio workspace or the source of truth for Token Studio projects. The temporary Token Studio status page is an interim, non-operational placeholder and is not the route into the private development tools.

The new staging Account integration adds a **Development Workspace** card only when the existing Account status response reports `developmentWorkspaceAccess: true`. That value is derived server-side after the existing primary-wallet Account session has authenticated, by comparing the session's account identifier against the optional staging Worker secret `DEVELOPMENT_WORKSPACE_ACCOUNT_IDS`. The secret is not stored in source control or Wrangler configuration. Until it is deliberately set for the exact authorized account, access remains closed and no Development Workspace card is shown.

The private workspace uses the existing per-tab `/w/{workspace-id}/...` route and HttpOnly Account session cookie. It does not add a second login, alter owner-wallet identity, administrator enrollment or recovery, or change Account session handling. The Worker checks the capability independently before serving the private shell, Token Studio HTML/assets and every development API. An ordinary account cannot enter by guessing a URL, changing the workspace ID or requesting an asset directly. Production and every non-staging environment fail closed. Denial of the private workspace does not alter or end the ordinary Account session.

The private workspace hosts the real Token Studio UI as its first preview module and is designed to host future AstroCrown products through the same module structure. The ordinary customer dashboard does not reveal the Development Workspace, its routes, module catalogue, staging data or developer tools. When Token Studio is publicly released, eligible ordinary users receive a separate customer-facing Token Studio entry that opens the released product experience, not the private Development Workspace. See DEVELOPMENT-WORKBENCH.md for the architecture, access boundary and delivery contract.

After release, the customer dashboard may show a small, read-only Token Studio capability summary or aggregate project count only after a qualified status source exists. It must not expose project names, token settings, source/instruction previews, transaction history or other detailed project data. Do not claim that cross-device continuity exists until the authenticated storage API, migration and browser qualification are complete.

## 7. Remaining qualification before activation

The source migration and Worker endpoints are deliberately not applied or deployed by this PR. Before they can serve live users:

1. Review the exact PR diff and pass the Worker unit, browser, security and static-build workflows.
2. Confirm the existing staging Account D1 ID from the repository's pinned deployment state. Never recreate, adopt by database name, replace or silently rebind that database.
3. Apply only migration `0014_token-studio-projects.sql` to the existing staging Account D1 through the established, explicitly authorized migration workflow; do not run it against production or the separate programme database.
4. Deploy the matching Worker and Token Studio build through the existing staging deployment workflow only after the required explicit deployment authorization.
5. Qualify unauthenticated denial, two-account isolation, same-account multi-workspace access, revision conflicts, duplicate creates, deletion tombstones, session expiry, malformed/oversized payloads, per-account quotas and interrupted saves using isolated synthetic data. Do not create synthetic accounts or project records in the shared staging database.
6. Keep Token Studio in browser-local draft/export mode while Account services or remote persistence are unavailable.

This PR performs no D1 migration, deployment, secret update, paid provider activation, production resource change or additional infrastructure provisioning.

## 8. Delivery sequence

1. [x] Add the Account dashboard entry point and clearly state the current browser-local limitation (PR #330).
2. [x] Define the data boundary and add the account-scoped migration/API in source (this implementation PR).
3. [x] Implement the explicit local-to-account sync, remote restore and conflict-resolution UI, with account-scoped revision/fingerprint state and retained browser copies (PR #332).
4. [ ] Apply the migration and deploy the matching Worker to staging through the approved workflow and separate explicit authorization.
5. [ ] Qualify cross-device resume, multiple workspace isolation, concurrent edits, deletion propagation, quota boundaries and graceful local-only operation against the activated staging implementation.

Mainnet issuance and other chain adapters remain separate acceptance work; they do not replace the continuity milestone.
