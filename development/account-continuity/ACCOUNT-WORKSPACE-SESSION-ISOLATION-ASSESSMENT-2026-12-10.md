# Independent Account Workspace Session Isolation — Technical Assessment

**Recorded:** 10 December 2026  
**Status:** Technical assessment and proposed direction; not yet an implementation approval or proof of qualification.  
**Depends on:** Wallet identity and account-authentication foundation in PR #254; owner-confirmed workspace requirements in the Account and Wallet Entry UX Specification, section 7.

## 1. Current implementation observed

The current Worker uses one `acrown_account_session` HttpOnly cookie with `Path=/`. The Worker resolves the active account by hashing that cookie and looking up the matching `auth_sessions` row. Account UI requests use same-origin fetch with credentials and fixed `/api/...` paths.

Consequently, separate windows in the same browser profile share the same origin cookie jar. Signing into another account in one window can replace the session cookie seen by the other window; signing out can clear the same cookie and delete the session. A client-side window identifier or `sessionStorage` value alone cannot isolate this server authentication context.

This is a real architectural gap against section 7.3. The existing single-session implementation must not be described as supporting independent account workspaces.

## 2. Design constraints

Any solution must:

- Keep the immutable primary owner wallet as the only account sign-in identity.
- Keep account authentication separate from wallet connection, additional-wallet capabilities and transaction authority.
- Keep session credentials HttpOnly and out of JavaScript-readable storage.
- Bind every authenticated request to both a server session and the intended workspace context.
- Ensure sign-in, sign-out, refresh, account switching and administrator step-up in one workspace cannot mutate another workspace's session.
- Avoid accepting a client-supplied workspace ID as authentication or authorization.
- Preserve origin checks, CSRF protections, short session lifetime, server-side expiry and revocation.
- Keep wallet-only connections independent from account workspaces.
- Remain compatible with the current $0/free-tier constraint and existing Worker/D1 deployment model.
- Avoid a new external identity provider, paid hosting dependency, or unnecessary infrastructure.

## 3. Options considered

### A. Separate browser profiles or OS user profiles

This provides browser-native cookie isolation without changing the Worker. It is a useful immediate manual workaround, but it does not deliver the requested multi-workspace experience inside one browser profile and adds user friction. It is not the product solution.

### B. Separate workspace origins

A distinct origin per workspace would naturally isolate cookies and web storage. However, this requires a suitable AstroCrown-controlled domain and wildcard host routing/certificates. The current known staging address is a workers.dev hostname and no AstroCrown-owned domain has been established in the project context. This option is not currently the low-cost default.

### C. Workspace-prefixed paths with path-scoped HttpOnly cookies

**Promising $0-compatible candidate for a controlled prototype.**

- Give each workspace a high-entropy, non-secret routing identifier and a distinct URL prefix such as `/w/{workspace-id}/`.
- Scope that workspace's HttpOnly session cookie to exactly `Path=/w/{workspace-id}/`, rather than `Path=/`.
- Route account API calls through the same workspace prefix, for example `/w/{workspace-id}/api/account/status`. The Worker validates the prefix and workspace identifier, then dispatches the request through the existing API handlers while retaining the original workspace context.
- Add a workspace binding to the server-side session record. Authentication must require both a valid session token and an exact match between the session's workspace binding and the request's workspace identifier. The identifier itself is never proof of identity.
- Ensure the browser sends only the cookie scoped to the matching workspace path. Workspace IDs must have one strict fixed format and must not be nested or prefix-ambiguous.
- Keep public and wallet-only endpoints outside the account-session scope unless they explicitly require workspace context.
- Make a new workspace action create a fresh workspace identifier and open it without inheriting the source window's URL/session context. Use a no-opener navigation path or a one-time server-issued workspace bootstrap ticket; do not rely on copying or cloning `sessionStorage`.
- Logout clears only the current workspace's cookie and revokes only its session. The cookie deletion must use the exact same Path attribute as issuance.
- Do not silently migrate or inherit a legacy root-scoped account session into a new workspace. A user must perform fresh owner-wallet authentication in each new workspace.

This approach retains HttpOnly cookies and the same origin, but it requires broad, carefully tested changes to API URL construction, Worker path dispatch, session issuance/lookup, logout, administrator step-up, and all session-bound endpoints. It is a candidate, not a selected architecture.

### D. JavaScript-readable per-window bearer tokens

Rejected as the default. Moving the account session token into `sessionStorage` and attaching it to an authorization header could distinguish windows, but it exposes bearer credentials to JavaScript and increases the impact of an XSS flaw. Do not adopt this merely to avoid the routing work.

## 4. Recommended next engineering sequence

1. Build an inventory of every authenticated API path and every helper that reads, issues, refreshes, revokes or clears the account session.
2. Prototype option C in an isolated branch and local Worker/D1 only. Do not change shared D1 or Cloudflare resources.
3. Add schema and API tests proving that a session bound to workspace A is rejected on workspace B even if a valid token is deliberately replayed there.
4. Verify cookie issuance and deletion paths, browser cookie selection, refresh, expiry, logout and account switching in separate desktop windows.
5. Extend administrator step-up and linked-wallet management tests so each operation is bound to the correct workspace session.
6. Verify the existing single-workspace flow remains compatible or document a deliberate migration boundary.
7. Run the full Account Staging Worker Qualification and Chromium browser qualification against the exact commit. Do not treat unit tests or mocked windows as proof of browser cookie isolation.
8. Only after evidence and review should the implementation be considered for staging promotion.

## 5. Required multi-window qualification

Use at least three separate desktop windows in one browser profile and three distinct synthetic primary-owner accounts. Verify:

- Each window signs into and displays only its own account and owner wallet.
- A newly opened workspace does not inherit the source account session.
- Refresh and navigation preserve the correct workspace session.
- Signing into, switching or signing out of one workspace leaves the other two unchanged.
- A session token from one workspace is rejected on another workspace's path.
- A cookie for one workspace is not sent to another workspace's API path.
- Replaying a valid challenge or request across workspaces is rejected.
- Additional linked wallets cannot authenticate as primary owners.
- Wallet provider account/network changes abort the affected operation rather than substituting an identity.
- Administrator step-up, wallet linking and revocation remain scoped to the correct account session.

## 6. Explicit non-actions

This assessment does not implement or enable concurrent sessions, alter the account database, change wallet ownership/recovery rules, authorize Genesis payments, enable transaction automation, deploy a Worker, migrate a shared D1 database, provision a domain, or authorize paid services. It does not supersede the owner-confirmed UX requirements; it evaluates a possible technical route to satisfy them.
