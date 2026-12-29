# Token Studio Account Continuity — Architecture and Implementation Status

**Status:** Account-scoped persistence API, migration and explicit Token Studio sync/restore UI are implemented in source. The migration is not applied and the matching Worker is not deployed; live synchronization and cross-device continuity are therefore unavailable.
**Reviewed against:** Token Studio mainline commit `1d3e97fcc8330b3a203fcb32c52fe7f94ba4d4ca`
**Scope:** Account-backed project continuity for Token Studio.

## 1. Objective and ownership

Allow a user to resume Token Studio projects after sign-out, on another browser or on another device, without rebuilding their configuration.

Token Studio remains the authoritative product workspace and owns the project schema, lifecycle, validation, deployment references and user experience. The Account system supplies authenticated account identity and a narrowly scoped persistence transport through the existing Account Worker. The Account dashboard receives only a Token Studio entry point and selected aggregate capability/status information. It must not receive project names, configurations, source previews, detailed creation history, deployment internals or private project content.

Account authentication is not wallet authorization. Saving or loading a project must never connect a wallet, request a signature, prepare a transaction, change token settings or authorize a payment.

## 2. Current baseline

The current browser-local workspace uses `astrocrown.token-studio.projects.v1`, supports up to 25 total project records (including archived records), and applies a 512,000-character serialized-workspace ceiling plus a 32,768-character serialized-snapshot ceiling. These current local checks use JavaScript string length, not UTF-8 byte length; the server must enforce actual request and stored-payload byte limits independently. The workspace already supports rename, duplicate, archive/restore, delete and portable Token Blueprint import/export. DevNet deployment references are linked only after independent finalized readback. The local workspace is not account-bound and is not synchronized across devices.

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

## 5. Explicit local-to-Account synchronization

The Token Studio browser source now implements this flow; it is not operational until the Account D1 migration and Worker deployment are activated together in staging.

- Sync is available only when the page has the HTTPS Account Worker runtime marker. Static previews remain disabled.
- No sign-in probe, project listing, upload, download, or mutation occurs on page load, navigation, refresh, or passive account session restoration. All sync network requests begin only after the user presses **Sync with Account**.
- The current Account session is checked first. The client derives the workspace-prefixed API route from the shared Account UI helper; the server derives ownership solely from its authenticated session.
- Before any transfer, the confirmation preview names the destination Account and affected project names/actions. Cancel makes no project changes.
- The browser stores only the confirmed Account project revision, a SHA-256 fingerprint and a deletion marker in small Account-keyed synchronization metadata. The Account identifier is hashed for local key separation; project content is not copied into sync metadata.
- Local-only projects are uploaded with create-only revision zero. Account-only projects are downloaded as validated local copies. A local copy that has not changed since the previous sync can be restored from a newer Account revision; an Account copy that has not changed can be updated from the browser revision.
- When both copies changed after the last confirmed synchronization, the client does not choose last-write-wins. It shows a conflict with explicit **Keep browser copy** and **Use Account copy** actions. Both actions re-check the Account session and current revision; local timestamp checks protect against concurrent local edits.
- If a local deletion is detected, the remote copy is deleted only when its fingerprint still matches the last confirmed revision. A remote deletion is applied locally only when the browser copy has not changed since that revision. Otherwise the conflict is preserved for user choice.
- A failed API request, expired session, stale revision, name conflict, local storage error or interrupted operation never clears the local project or pending deployment recovery record. Completed project operations are recorded individually so a later sync can reconcile partial progress.
- No wallet connection, signature, transaction preparation, token operation, payment or supplier request is involved in saving or restoring a project.
- Portable Token Blueprint export/import remains independently available.

## 6. Account dashboard boundary

The Account dashboard card is an entry point, not a second Token Studio workspace. It may show a small, read-only capability summary or aggregate project count after a qualified Token Studio status source exists. It must not expose project names, token settings, source/instruction previews, transaction history or other detailed project data. The dashboard must not become the source of truth for Token Studio projects.

The Account dashboard card remains only an entry/status surface. It does not receive project names, configurations, source previews, deployment history or sync metadata. Do not claim that cross-device continuity exists until the migration and Worker are active in staging and the browser workflow has independently verified it.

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
3. [x] Add explicit local-to-account sync, remote restore and revision-conflict choices in source; the UI preserves local copies until remote readback is confirmed.
4. [ ] Apply the migration and deploy the matching Worker to staging through the approved workflow.
5. [ ] Qualify cross-device resume, multiple workspace isolation, concurrent edits, deletion propagation, quota boundaries and graceful local-only operation against the activated staging build.

Mainnet issuance and other chain adapters remain separate acceptance work; they do not replace the continuity milestone.
