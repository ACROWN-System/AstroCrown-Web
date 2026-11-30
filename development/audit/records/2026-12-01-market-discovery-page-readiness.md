# Market Discovery Page Readiness and Navigation Audit

**Audit ID:** ACW-AUDIT-MARKET-DISCOVERY-2026-12-01  
**Status:** IN DEVELOPMENT  
**Repository:** ACROWN-System/AstroCrown-Web  
**Base commit:** a49c017be931b08476fcba9614224c85c4f8a312  
**Branch:** feature/market-discovery-page-readiness  
**Scope:** Home first-entry notice, page-specific readiness acknowledgement, Home navigation to unfinished destinations, Genesis page readiness, static missing-page fallback, staging build and Worker handling.  
**Excluded from this phase:** Account creation and wallet sign-in implementation/UI changes. Those remain a separate subsequent workstream.

## 1. Intended outcome and benefit

Make the Market Discovery Home page the first practical implementation of the page-status requirements. Visitors should understand the hosting environment, the Home page's readiness, its relationship to ACROWN Launch Day, and which actions are currently available or disabled. Every Home navigation item leading to an unfinished destination should open a destination-specific status notice rather than a generic browser error or an apparently operational page.

This improves clarity, reduces misleading service-availability claims, makes future page development more consistent, and avoids applying a blanket test-network restriction to unrelated off-chain account authentication.

## 2. Strategic alignment and preservation constraints

- Preserve AstroCrown's pre-launch direction and the distinction between pre-launch services and ACROWN Launch Day-dependent functions.
- Preserve the Genesis Programme status: PRELAUNCH, qualifying payment acceptance disabled, and no ACROWN purchases before launch.
- Preserve the wallet-only account architecture. A wallet signature is not a transaction, spending authorization, payment, token approval or gas request.
- Preserve current Home local interactions (search, filtering, sorting and local asset previews) and account modal behavior.
- Do not modify account signup/sign-in UI in this phase.
- Minimize new code and dependencies by sharing one page-status component across Home, Genesis and missing destinations.
- No production deployment, paid service, payment method, billing change or Cloudflare staging deployment.

## 3. Page readiness dimensions

Every page notice must distinguish:
1. Hosting environment: DEVELOPMENT or STAGING, not conflated with feature readiness.
2. Page/service readiness: illustrative preview, pre-launch information/profile preview, or not-yet-available destination.
3. ACROWN Launch Day relationship: pre-launch, launch-gated, or not applicable.
4. Individual action availability: available local interactions versus disabled live market, trade, payment, transfer and purchase operations.

The Home page must state that market figures and rankings are illustrative and not a live market feed. The Genesis page must explicitly state that payment acceptance is disabled and users must not send funds. A destination placeholder must identify the requested destination as not yet available and expose no service actions.

## 4. Acceptance criteria

| ID | Requirement | Verification |
|---|---|---|
| A-001 | Home first-entry notice is page-specific, clear and readable | Source inspection, staging build assertions, browser review |
| A-002 | Environment, readiness, launch relationship and action availability are distinct | Notice content checks |
| A-003 | Home local interactions remain unchanged | Existing functional tests and regression review |
| A-004 | Home navigation to unfinished destinations opens a status page | Link inventory and browser test |
| A-005 | Each destination receives route-specific page acknowledgement in the current session | JavaScript logic and browser test |
| A-006 | Direct document navigation to an unbuilt route returns a status page with HTTP 404 | Worker unit/integration test |
| A-007 | Asset/API 404 responses do not receive the HTML fallback | Worker negative tests |
| A-008 | Staging global acknowledgement continues to gate account APIs | Existing Worker qualification tests, updated notice version |
| A-009 | Genesis has its own page status notice without enabling payments | Build tests and Worker staging test |
| A-010 | Account signup/sign-in UI is unchanged | Diff review and existing wallet UI suite |
| A-011 | Dialog, checkbox and continue action meet applicable accessibility criteria | Automated checks plus manual browser/keyboard review |

## 5. Initial evidence and known gaps

- Repository policy and reusable feature-audit template are now in main.
- Current Home popup described the entire site as an unfinished visual preview and contained broad warnings that did not distinguish the Home page, account authentication, Genesis, or network action states.
- The staging build rewrote that popup with a blanket TEST NETWORKS ONLY notice and injected a second global staging banner.
- The existing Genesis page contained a status banner but no page-specific acknowledgement dialog.
- The Worker did not provide an AstroCrown status fallback for missing HTML routes.
- Home concept cards and several navigation items routed to same-page previews rather than a clear not-yet-available destination.

These are initial source observations, not browser verification results.

## 6. Evidence plan

- Static/source review of changed Home markup, shared notice CSS/JS, Genesis markup, build allowlist and Worker fallback.
- Node syntax check for the shared JavaScript and Worker.
- Restricted website build and staging site assertions.
- Worker unit tests for document-route fallback and unchanged asset/API 404 behavior.
- Existing wallet-only account and Genesis qualification workflows.
- Browser verification for initial popup, checkbox gating, keyboard focus, mobile layout, internal destination links, route-specific status, Genesis notice and missing-route fallback.

## 7. Current work state

**Work status:** IN DEVELOPMENT.  
**Verification results:** NOT YET RUN for the candidate commit.  
**Browser status:** BLOCKED until an approved browser environment is available; no browser observation is claimed.  
**Deployment status:** Not deployed.  
**Next action:** Complete implementation, inspect the exact diff, run applicable PR workflows and review findings.

## 8. Closure requirements

Do not mark this audit VERIFIED or close it until the applicable build, Worker, regression and browser criteria have evidence. A green automated workflow does not prove rendered browser accessibility or real user navigation behavior. Record an unavailable browser test as BLOCKED rather than PASS.
