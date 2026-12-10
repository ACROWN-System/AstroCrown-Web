# Independent Account Workspace Session Isolation

**Recorded:** 11 December 2026  
**Status:** Implemented and qualified on PR #264 head `fde9c09872ebde4aff68fa35014ed85e7933b886`; PR is open and ready for review. Not merged, not staging-deployed and not released.

## 1. Requirement

AstroCrown must support separate desktop windows in which users can work with distinct accounts without a sign-in, sign-out, refresh, wallet selection or account change in one window silently changing another window's account context.

A workspace identifier is routing context only. It is not an identity, credential, authorization grant or substitute for the immutable primary-owner wallet proof.

## 2. Implemented in this feature branch

### Browser workspace identity

- The account UI creates a 128-bit random workspace identifier with the browser cryptographic random generator and encodes it as a 22-character Base64URL value.
- The identifier is held in per-tab `sessionStorage`; it is not an authentication secret.
- All first-party API requests made through the account UI are routed through `/w/{workspace-id}/api/...`.
- The Account menu's **Open another workspace** action opens a new top-level browsing context with `noopener noreferrer` and a one-time fresh-workspace marker. The new context generates a different identifier instead of inheriting the current account context.
- Where session storage is unavailable, the non-secret identifier is retained in a URL query parameter so a refresh does not silently change workspace identity.

### Worker and session binding

- The Worker validates the workspace prefix and routes the request to the existing API handler after stripping only the workspace segment.
- The Worker carries the workspace context on the internal request object. Client-supplied workspace IDs never authenticate a user.
- Each non-legacy workspace uses a unique session-cookie name and a cookie Path limited to `/w/{workspace-id}/`, with `HttpOnly`, `SameSite=Strict`, and `Secure` on HTTPS.
- The database session token hash is domain-separated by workspace ID. A token copied or replayed from workspace A therefore does not match the session hash in workspace B.
- Primary-wallet challenges issued in a workspace include its identifier in the challenge reference. The verifier rejects a challenge issued in another workspace, including a workspace challenge presented to the legacy root route.
- Administrator step-up, administrator wallet enrollment, additional-wallet linking and logout use the workspace-bound session hash and current workspace cookie.
- No D1 schema migration is needed for this initial approach. The existing token-hash column stores the domain-separated digest.

### Compatibility boundary

- Root `/api/...` requests retain the legacy cookie/hash context for existing test fixtures and non-workspace compatibility. The current account UI sends its API calls through workspace-prefixed routes and does not adopt an existing root-scoped session.
- A workspace does not inherit or migrate the old root cookie. The user must authenticate again with the permanent owner wallet when entering a new workspace.
- Legacy root compatibility is not the multi-workspace product path and must not be used by new account UI code. A later release decision may retire legacy root account sessions after compatibility and expiry considerations are reviewed.

## 3. Security properties and boundaries

- The workspace identifier is random, non-secret routing metadata. Possession or knowledge of it never proves account ownership.
- Authentication still requires a fresh, origin-bound, one-use wallet challenge and independent server-side verification of the exact wallet signature.
- Session tokens remain in HttpOnly cookies; no JavaScript-readable bearer token or session token is introduced.
- Cookie Path scoping is supplemented by distinct cookie names and workspace-bound database hashes. It is not treated as the sole authorization control.
- Cross-workspace challenge replay, token-hash reuse, logout and session substitution must fail closed.
- Wallet provider state may still be shared by a browser extension across windows. The account-session isolation change does not by itself guarantee independent wallet-provider selections or protect blockchain assets from a compromised wallet key.
- The implementation does not add account recovery, owner-wallet replacement, social recovery, administrator takeover, seed-phrase handling, asset custody or transaction authority.
- This is an isolation mechanism for ordinary independent workspace routing and session selection, not an adversarial sandbox between scripts executing with authority on the same origin. Same-origin XSS or malicious same-origin code remains capable of abusing the authenticated authority available in the compromised page; Path-scoped cookies do not, by themselves, prevent same-origin XSS. Existing CSP, output encoding, dependency review, origin/CSRF checks and least-privilege API controls remain essential.
- A workspace identifier is not proof of identity and must never be treated as an authorization credential. The server still requires the matching HttpOnly session cookie, workspace-bound token hash and normal authorization checks.

## 4. Automated regression coverage added

The new `worker/tests/workspace-isolation.test.mjs` covers:

- strict workspace API path parsing and routing context;
- the explicit legacy root context;
- distinct workspace cookie names and cookie Path values;
- workspace-domain-separated session hashes;
- wallet authentication challenge binding to the issuing workspace;
- rejection of malformed workspace paths;
- browser-side per-tab identifier generation and the no-opener new-workspace action.

The Account Browser Wallet Qualification workflow now exercises three simultaneous top-level pages in one Chromium browser context with the same browser cookie jar and shared synthetic provider fixture. It creates two distinct synthetic owner-wallet accounts in separate workspaces, verifies both remain authenticated concurrently while a third workspace remains signed out, signs out the first workspace and verifies the second remains authenticated, then confirms the original owner can sign back into the original account. The run also verifies that each additional workspace acknowledges its own page-status notice, the first workspace's linked wallet cannot substitute for the primary owner, and the flow uses off-chain EIP-191 proofs only without uncaught JavaScript errors.

The tests are necessary but do not replace manual qualification with the intended real browser versions and actual wallet extensions/providers. In particular, synthetic provider tests cannot prove MetaMask/TronLink behaviour, browser-extension account selection across physical windows, hardware wallets, or every supported desktop/browser version.

## 5. Qualification completed on PR #264

**Result:** The complete three-window Chromium wallet/account qualification passed on runtime commit `fde9c09872ebde4aff68fa35014ed85e7933b886` on 11 December 2026. It used three top-level pages in one Chromium browser context and three distinct synthetic primary-owner wallets.

The end-to-end browser run verified:
- three separate workspace identifiers and separate page-status acknowledgements;
- the **Open another workspace** action opened a new top-level page with `window.opener === null`;
- workspace A and workspace B authenticated two different primary-owner wallets and received different AstroCrown account IDs;
- workspace C remained signed out;
- signing into B did not disturb A, and signing out of A left B authenticated;
- Genesis remained separate from standard account creation;
- the secondary wallet linked only after owner and candidate-wallet off-chain signatures;
- the linked secondary wallet could not substitute for the immutable owner wallet;
- the original owner wallet could sign back into the same account;
- the test observed no blockchain transactions and no uncaught browser JavaScript errors.

The Worker regression suite also passed. The new workspace tests cover strict workspace-path routing, explicit legacy routing, distinct cookie names and Path scopes, HttpOnly/SameSite cookie properties, domain-separated session hashes, challenge-to-workspace binding and rejection of malformed workspace paths. These are focused helper/source regression tests; they should not be described as a full adversarial cross-origin or session-expiry test.

The exact runtime commit also passed Account Staging Worker Qualification (248 Worker tests plus local schema/build/API/read-only-preflight stages), Wallet-Only Account UI and Independent Case Module Tests, Homepage Browser Smoke, Cloudflare Pages Static Preview Build, NOVA RSI Engine CI, NOVA RSI CodeQL Security Analysis and External Review Pipeline CI.

**Qualification boundary:** these results establish the feature branch's automated and local ephemeral qualification. They do not establish remote staging behaviour or a production release. Before staging, review the complete request routing, cookie issuance/deletion, session hashes and challenge flow on the exact merge commit, then run the separately authorized deployment preflight and browser verification.

## 6. Release boundary

- This branch does not change `main`, any deployed Worker or remote D1 database.
- No shared migration, staging deployment, production deployment, Genesis payment activation, transaction, token approval, billing setting, paid service or new infrastructure is authorized.
- The three-window feature-branch qualification is complete, but PR #264 is not merged or staged. The deployed website therefore still uses its existing single root-scoped session cookie and must not be described as supporting independent simultaneous account workspaces until a reviewed merge and separately authorized staging deployment are completed.
