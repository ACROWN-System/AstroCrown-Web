# Market Discovery Page Readiness and Navigation Audit

**Audit ID:** ACW-AUDIT-MARKET-DISCOVERY-2026-12-01  
**Status:** AUTOMATED QUALIFICATION PASSED · MANUAL ACCESSIBILITY REVIEW PENDING  
**Repository:** ACROWN-System/AstroCrown-Web  
**Base commit:** a49c017be931b08476fcba9614224c85c4f8a312  
**Branch:** feature/market-discovery-page-readiness  
**Scope:** Market Discovery first-entry notice, page-specific status configuration and acknowledgement, Home navigation to future destinations, Genesis page notice, branded Coming Soon page, Worker fallback for unbuilt HTML routes, build transformations, tests and staging smoke checks.  
**Excluded from this phase:** Account creation and wallet sign-in implementation/UI changes. Those remain a separate subsequent workstream.

## 1. Intended outcome

Use Market Discovery as the first audited example of the page-readiness requirements. Each visitor-facing page must state its hosting environment, its own readiness, its relationship to ACROWN Launch Day, and the availability of each material action.

Unbuilt destinations should not look operational and should not end in a generic browser error. They should show the branded AstroCrown Coming Soon page. The original requested route must nevertheless retain HTTP 404 semantics until a real page exists.

## 2. Strategic and security constraints

- Preserve Market Discovery's local illustrative dataset, sample asset search, filtering, sorting and local previews.
- Do not describe illustrative market values, sentiment or rankings as live or verified market information.
- Preserve the pre-launch Genesis state: PRELAUNCH, qualifying payment acceptance disabled, no USDT should be sent, and no ACROWN purchases before official Launch Day.
- Preserve wallet-only account architecture. Off-chain message signing, where the staging account service explicitly requests it, proves wallet control for the stated account operation; it is not a transaction, transfer, approval, spending authorization or gas request.
- Do not change the account creation or wallet sign-in UI in this phase.
- Keep the change development-only. Do not deploy a Worker, mutate Cloudflare resources, change billing or payment settings, or make a production release.

## 3. Page-specific status source of truth

Each implemented page carries an inline JSON page-status record identified by `astro-page-status-config`. The shared notice script validates that record against page metadata before it removes the page's initial blocking state.

Required record fields include:
- stable page identifier and page name;
- environment, page/service readiness and launch relationship;
- notice version, effective date and last source-review date;
- audience, source of truth and verification scope;
- available and restricted functions;
- individual action capabilities and states;
- wallet/transaction details and material warnings.

The development source and each host's build pipeline deliberately retain different action states:
- **Development source:** pages are labelled DEVELOPMENT; account/Genesis wallet and profile actions are NOT YET AVAILABLE because no Worker runtime is attached to the source preview.
- **Worker staging build:** pages are transformed to STAGING, source-versioned configuration is advanced to v2 and the staging candidate build ID is recorded. Only this build promotes the qualified wallet account entry and Genesis profile/message-proof actions to TEST-ONLY.
- **Standalone Cloudflare Pages preview:** remains DEVELOPMENT and read-only with no account Worker or Genesis API; wallet/account/profile actions remain NOT YET AVAILABLE. Its 404 output is also the branded Coming Soon page.

The current page configurations are:
- **Market Discovery:** under development, illustrative preview, pre-launch information only. Local browsing/search/filter/sort/sample previews are enabled; wallet account entry is explicitly TEST-ONLY; live market data, trading, transfers, Genesis payment intake and pre-launch ACROWN purchases are disabled.
- **Genesis Programme:** under development, pre-launch information and controlled staging profile preview. Programme information is enabled; existing-account Genesis profile and wallet ownership proof are TEST-ONLY; qualifying payment intake, ACROWN pre-launch purchases and payment/transfer actions are disabled.
- **Future destinations:** Coming Soon information and return-home navigation are enabled; the requested future service and its account, wallet, data, trade, payment and transfer actions are NOT YET AVAILABLE. The future service's Launch Day relationship is explicitly undetermined until its own requirements are approved. Launch Day alone does not activate a future destination.

Development uses page-specific v1 notice versions. The staging build deliberately transforms the environment to STAGING and advances each affected page notice to v2. The shared global staging acknowledgement version is `2026-12-01-public-staging-v2`. These values must remain in sync between metadata and the inline configuration.

## 4. Acknowledgement, accessibility and fail-safe behavior

- The checkbox starts unchecked and the continue button starts disabled.
- Acknowledgement is scoped by page identifier and notice version in session storage. The Coming Soon page additionally scopes it by the requested normalized route.
- The staging acknowledgement is separately validated by the Worker and its signed short-lived cookie. It is not replaced by the page-local acknowledgement.
- Escape and backdrop interaction do not dismiss the notice. A clear leave/return link remains available.
- Reopening the status notice resets the checkbox and continue control.
- The shared script validates metadata, environment markers, notice versions, readiness enums, action capability states and required source fields before unblocking the page. Each status record also identifies its host/build mode; Worker staging records the candidate GitHub build identifier, while the static Pages preview identifies itself as CLOUDFLARE_PAGES_PUBLIC_PREVIEW.
- If the notice configuration is missing, invalid or contradictory, the notice displays a fail-closed state and keeps underlying page content blocked. If the script fails to load, the static fail-safe remains visible while the page content stays hidden, provided the shared stylesheet is available.
- The dialog has an accessible name and description, keyboard-visible focus treatment, a labelled 24 by 24 CSS pixel acknowledgement checkbox and a 54 pixel continue control. The full notice uses responsive layout and text wrapping.

Source review does not establish WCAG conformance. Browser, screen-reader, high-zoom, contrast and mobile-device review remain required.

## 5. Coming Soon and HTTP behavior

Home menu links and all 12 discovery cards that target unfinished services now open a destination-specific status popup in place. The same shared dialog is populated from the clicked link, so it identifies that destination's name and intended route and states:
- **Status:** NOT YET AVAILABLE.
- **Readiness:** UNDER DEVELOPMENT · NOT YET QUALIFIED.
- **Launch Day relationship:** TO BE DETERMINED; Launch Day alone will not activate the destination.
- **Available now:** review the popup, close it or open the full Coming Soon status page.
- **Not available:** the destination service, account actions, wallet operations, live data, trading, payments and transfers.

This applies to all 24 current unfinished-destination links across the Home navigation, wallet menu and discovery cards. Local same-page navigation, search, filters, sorting, favorites and sample asset previews remain functional. The popup is informational and does not request a second acknowledgement; the separate page-level notice continues to provide the required Home acknowledgement. The popup's secondary link opens the full destination-specific Coming Soon page, which retains its own page notice and requested route.

For a direct request to an unbuilt document route:
- the Worker attempts the requested static asset first;
- only GET/HEAD requests that accept HTML and look like document paths may receive the fallback;
- the fallback body is the branded Coming Soon document, with a root base URL so its shared stylesheet and script resolve correctly;
- the HTTP response remains 404 and carries `X-AstroCrown-Page-Status: coming-soon`, `X-Robots-Tag: noindex, nofollow` and no-store caching;
- missing JS, CSS, image and other extension-based assets are not substituted with HTML;
- API requests are handled separately and are not routed through the static-document fallback.

The status page is an informational placeholder, not an implementation of the future service.

## 6. Acceptance criteria

| ID | Requirement | Verification evidence needed |
|---|---|---|
| A-001 | Home first-entry notice is page-specific, readable and versioned | Build assertions and browser review |
| A-002 | Environment, readiness, launch relationship and individual action states are distinct | Configuration validation and rendered review |
| A-003 | Home local interactions remain intact | Regression tests and browser checks |
| A-004 | Every unfinished Home destination opens its own status popup with destination name, route, readiness and Launch Day dependency; full Coming Soon page remains accessible from that popup | Browser interaction test for all 24 destination links |
| A-005 | Acknowledgement is unchecked, page/version scoped and not dismissible by Escape/backdrop | JavaScript tests and keyboard browser review |
| A-006 | Direct unbuilt document routes show Coming Soon while retaining HTTP 404 | Worker unit and staging smoke test |
| A-007 | Missing assets and API routes do not receive the HTML fallback | Worker negative-path tests |
| A-008 | Missing/invalid/contradictory page configuration fails closed | Shared script review and negative-path tests |
| A-009 | Staging build keeps metadata and inline page configuration in sync | Staging build assertions |
| A-010 | Genesis clearly shows PRELAUNCH and disabled payment intake | Build assertions and existing Worker status qualification |
| A-011 | Standalone Cloudflare Pages preview uses its own read-only action states and branded Coming Soon 404 output | Static Pages build assertions · PASS |
| A-012 | Account creation/sign-in UI is unchanged | Diff review and existing wallet UI suite · PASS |
| A-013 | Accessibility and responsive criteria are met | Keyboard and 320px browser checks · PASS; screen-reader, high-zoom and manual contrast review · PENDING |\n| A-014 | Each unfinished navigation/card link opens an individual destination-status popup without navigating away | Dedicated browser loop over all 24 destination links · REQUALIFICATION PENDING |

## 7. Verification evidence

**Implementation revision verified:** `e1d8d00309530a046f9a83e89a52a27ea6647f5c`  
**PR:** [#236 · Page-specific readiness and Coming Soon flow](https://github.com/ACROWN-System/AstroCrown-Web/pull/236)

All seven required workflows completed successfully on that exact commit:

| Workflow | Run | Result |
|---|---:|---|
| Homepage Browser Smoke | 46500803294 | PASS |
| Account Staging Worker Qualification | 46500803348 | PASS |
| Cloudflare Pages Static Preview Build | 46500803381 | PASS |
| Wallet-Only Account UI and Independent Case Module Tests | 46500803412 | PASS |
| External Review Pipeline CI | 46500803366 | PASS |
| NOVA RSI Engine CI | 46500803370 | PASS |
| NOVA RSI CodeQL Security Analysis | 46500803627 | PASS |

### Browser evidence

The Chromium job ran three distinct browser checks:
- Existing Home preview smoke: **77 passed, 0 failed**.
- Dedicated Market Discovery and Coming Soon smoke: **38 passed, 0 failed**.
- Genesis mocked-wallet safety smoke: **27 passed, 0 failed**.

The new 38-check test directly opened `/development/` and verified the Home notice before interaction, unchecked acknowledgement, disabled Continue, accessible name/description, keyboard focus, DEVELOPMENT/readiness/launch/action status, Escape and backdrop lock, acknowledgement gating, all 12 discovery-card destinations and all 24 unfinished navigation links, destination-specific Coming Soon content, route identity, NOT YET AVAILABLE future action, undetermined Launch Day dependency, return-home navigation, same-session acknowledgement, reopening reset, and 320px mobile behavior. No JavaScript exceptions or external HTTP(S) requests occurred.

The Genesis mocked-wallet suite passed its acknowledgement gate, wallet discovery/display checks for EVM/TRON/Solana candidates, and confirmed that no signature, transaction, approval or transfer was requested. This is synthetic browser qualification, not proof against every installed wallet extension or live chain.

### Worker and build evidence

- Worker invariant suite: 209 tests passed; canonical Genesis schema suite: 4 tests passed.
- Canonical Genesis schema tests passed.
- Restricted Worker staging asset build and staged Genesis publication checks passed.
- Worker syntax and non-deploying bundle validation passed.
- Local account API smoke passed, including four-family wallet contract, wrong-origin rejection, retired passkey endpoint, anonymous Genesis profile rejection, Genesis PRELAUNCH/payment-disabled status, and environment isolation checks.
- Dedicated Worker unit tests passed: a missing HTML route receives the Coming Soon body while retaining HTTP 404 and status headers; missing JS/image assets are not rewritten; HEAD behavior remains bodyless.
- Static Cloudflare Pages publication allowlist and branded 404 build assertions passed.
- Wallet-only account regression, independent case tests, External Review, NOVA CI and CodeQL passed.

**Browser artifacts:** the current verification run uploaded the [Market Discovery/Coming Soon screenshots and report](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46500803294/artifacts/15418625997), [Genesis mock-wallet evidence](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46500803294/artifacts/15418605810), and [existing homepage report/screenshots](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46500803294/artifacts/15418465758).

## 8. Remaining manual review and closure

**Work state:** Automated qualification passed for the initial notice and Coming Soon implementation. The additional destination-specific click popups are in requalification.  
**Deployment:** NOT DEPLOYED. No Cloudflare staging Worker, D1 schema, production service, billing or payment setting was changed.  
**Still pending:** a human visual review of the uploaded desktop/mobile screenshots, screen-reader behavior, high-zoom text reflow, and manual contrast/accessibility assessment. The automated checks are not a WCAG conformance certification.

Do not mark this audit fully VERIFIED until the remaining manual accessibility review is recorded. After that review, the next separate workstream is account creation, followed by the Login popup readiness update.
