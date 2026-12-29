# Token Studio Account Continuity — Architecture Proposal

**Status:** Design proposal only; no persistence API or database change is implemented.
**Reviewed against:** Token Studio mainline commit `1d3e97fcc8330b3a203fcb32c52fe7f94ba4d4ca`
**Scope:** Account-backed project continuity for Token Studio.

## 1. Objective and ownership

Allow a user to resume Token Studio projects after sign-out, on another browser or on another device, without rebuilding their configuration.

Token Studio remains the authoritative product workspace and owns the project schema, lifecycle, validation, deployment references and user experience. The Account system supplies authenticated account identity and, if separately approved, a narrowly scoped persistence transport. The Account dashboard receives only a Token Studio entry point and selected aggregate capability/status information. It must not receive project names, configurations, source previews, detailed creation history, deployment internals or private project content.

Account authentication is not wallet authorization. Saving or loading a project must never connect a wallet, request a signature, prepare a transaction, change token settings or authorize a payment.

## 2. Current baseline

The current browser-local workspace uses `astrocrown.token-studio.projects.v1`, supports up to 25 total project records (including archived records), and applies a 512,000-character serialized-workspace ceiling plus a 32,768-character serialized-snapshot ceiling. These current local checks use JavaScript string length, not UTF-8 byte length; the server must enforce actual request and stored-payload byte limits independently. The workspace already supports rename, duplicate, archive/restore, delete and portable Token Blueprint import/export. DevNet deployment references are linked only after independent finalized readback. The local workspace is not account-bound and is not synchronized across devices.

The Account Worker already provides same-origin authenticated sessions, path-scoped browser-workspace sessions and an authenticated Mainnet read-only RPC gateway. Its per-browser workspace identifier is routing/session-isolation metadata, not a durable account identifier. Project records must therefore be keyed to the server-authenticated account, never to a client-supplied account ID or browser workspace ID.

## 3. Proposed storage boundary

If approved after review, use a dedicated Token Studio persistence table in the existing Account D1 database rather than placing project data in profile JSON, wallet records, session records or unrelated product tables. A separate database is not assumed.

Candidate row fields:

- `account_id`: foreign key obtained only from the authenticated server-side account context.
- `project_id`: cryptographically random opaque Token Studio project identifier, unique within the account.
- `schema_version`: explicit project snapshot format version.
- `project_name`: validated display name.
- `project_json`: validated Token Studio project snapshot and permitted public deployment references.
- `revision`: monotonically increasing optimistic-concurrency version.
- `created_at`, `updated_at`: server timestamps.
- `deleted_at`: nullable deletion marker only if a bounded tombstone is needed to synchronize deletion across devices.

Use an account-scoped unique key on `(account_id, project_id)` and an index for account/project update ordering. Never accept `account_id`, owner identity or authorization scope from the request body as authority.

The server must enforce the existing product limits or a separately approved equivalent: at most 25 total project records per account, including archived records, and an independently defined aggregate payload budget based on measured UTF-8 bytes. Bound each request before parsing, validate the full project shape server-side, reject unknown or oversized fields, and preserve exact integer/string representations in on-chain references.

Persist only information needed to restore the Token Studio project: user-selected configuration, supported options, project lifecycle state, NOVA decisions/explanations that are part of the saved project, quote versions, outstanding tasks and public on-chain references. Do not persist general help-chat transcripts. Never persist private keys, seed phrases, wallet credentials, provider secrets or signed transaction payloads.

## 4. Proposed API contract

All endpoints remain same-origin and under the existing workspace-prefixed Account Worker route. The server authenticates the current session and derives the account identity before accessing project data.

- `GET /api/token-studio/projects`: list minimal project summaries for the authenticated account.
- `GET /api/token-studio/projects/{projectId}`: retrieve one validated project owned by that account.
- `PUT /api/token-studio/projects/{projectId}`: create or update a project with an expected revision.
- `DELETE /api/token-studio/projects/{projectId}`: delete the selected project and propagate deletion safely to other devices.

A revision mismatch returns a conflict response; it must not silently overwrite a newer project. The client presents the conflict and lets the user choose which version to retain. Do not use last-write-wins for token configuration or deployment records.

The API must reuse the Worker's existing session, origin/CSRF protections, request-size limits, no-store response policy, per-account rate limiting and secure headers. Add endpoint-specific limits and authorization tests. The API must not broaden the existing Mainnet RPC proxy or create a general-purpose data endpoint.

## 5. Local-to-account synchronization

- Keep the existing browser-local workspace available as a local-draft mode.
- Do not silently upload local projects when a user signs in.
- Offer an explicit user-controlled import/sync step that previews the number of projects and any name/ID conflicts before transfer.
- Preserve the local copy until the account copy has been confirmed by a successful readback.
- A failed, interrupted or ambiguous save must not discard the local project or deployment recovery record.
- On another device, list and load only projects belonging to the authenticated account.
- Keep portable Token Blueprint export/import available independently of Account access.

## 6. Account dashboard boundary

The Account dashboard card is an entry point, not a second Token Studio workspace. It may show a small, read-only capability summary or aggregate project count after a qualified Token Studio status source exists. It must not expose project names, token settings, source/instruction previews, transaction history or other detailed project data. The dashboard must not become the source of truth for Token Studio projects.

The first dashboard entry card may accurately explain that current drafts are browser-local and that account synchronization is not yet enabled. Do not claim that cross-device continuity exists until the authenticated storage API and browser qualification are complete.

## 7. Required qualification before persistence implementation

Before any schema or Worker change:

1. Review the existing Account D1 schema, pinned staging database identity, migration convention, Worker authorization flow and retention/deletion requirements.
2. Approve the exact storage table, endpoint contract, quotas and data-retention policy.
3. Obtain separate explicit authorization for the staging D1 migration and associated Worker implementation. This proposal does not authorize either action.
4. Use isolated synthetic test data and disposable test databases for ordinary CI; do not create synthetic accounts or project records in the shared staging database. Preserve the pinned staging D1 identity: never recreate, adopt by database name, replace or silently rebind it.
5. Qualify cross-account isolation, same-account multi-workspace access, cross-device resume, stale revision conflicts, duplicate requests, deletion propagation, session expiry, malformed payloads, quota exhaustion and interrupted writes.
6. Verify that Token Studio remains usable in local-draft/export mode when Account services are unavailable.

No production D1, schema, migration, deployment, secret, paid provider, additional infrastructure or external service change is authorized by this document.

## 8. Delivery sequence

1. Add the Account dashboard entry point and clearly state the current browser-local limitation.
2. Complete and approve this architecture and data-boundary review.
3. Implement the Account-backed persistence API only after separate authorization.
4. Add explicit local-to-account sync and cross-device resume flows.
5. Qualify the exact staging build after separate staging-deployment authorization.

Mainnet issuance and other chain adapters remain separate acceptance work; they do not replace the continuity milestone.
