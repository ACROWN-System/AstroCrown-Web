# Market Discovery Page Readiness and Navigation Audit

**Audit ID:** ACW-AUDIT-MARKET-DISCOVERY-2026-12-01  
**Status:** IN DEVELOPMENT  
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

Home menu links and all 12 discovery cards that target unfinished services now lead to a destination-specific Coming Soon URL with the destination name and intended route in the query.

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
| A-004 | Unfinished Home destinations lead to the branded Coming Soon page | Link inventory and browser navigation |
| A-005 | Acknowledgement is unchecked, page/version scoped and not dismissible by Escape/backdrop | JavaScript tests and keyboard browser review |
| A-006 | Direct unbuilt document routes show Coming Soon while retaining HTTP 404 | Worker unit and staging smoke test |
| A-007 | Missing assets and API routes do not receive the HTML fallback | Worker negative-path tests |
| A-008 | Missing/invalid/contradictory page configuration fails closed | Shared script review and negative-path tests |
| A-009 | Staging build keeps metadata and inline page configuration in sync | Staging build assertions |
| A-010 | Genesis clearly shows PRELAUNCH and disabled payment intake | Build assertions and existing Worker status qualification |
| A-011 | Standalone Cloudflare Pages preview uses its own read-only action states and branded Coming Soon 404 output | Static Pages build assertions |
| A-011 | Account creation/sign-in UI is unchanged | Diff review and existing wallet UI suite |
| A-012 | Accessibility and responsive criteria are met | Manual keyboard, screen-reader, zoom, contrast and mobile review |

## 7. Current verification state

**Work state:** IN DEVELOPMENT.  
**Automated checks:** Candidate tests and build assertions have been authored, but no passing result is claimed until the PR workflows run against the exact candidate commit.  
**Browser review:** BLOCKED / NOT YET PERFORMED in this task. Rendered appearance, focus containment/restoration, screen-reader behavior, high zoom and mobile touch targets have not been manually verified.  
**Deployment:** NOT DEPLOYED. No Cloudflare staging or production action was performed for this work.

## 8. Remaining closure work

1. Run the staging site build, Worker tests, wallet-only regression suite, security analysis and related pull-request workflows.
2. Review and remediate any failing workflow or code-review findings.
3. Complete real-browser review for initial Home notice, checkbox gating, reopening behavior, keyboard escape/backdrop handling, all future links, direct unbuilt route, Genesis notice and mobile layout.
4. Record evidence and dispositions for any blocked or not-applicable criteria.

Do not mark this audit VERIFIED until the relevant automated and manual evidence is recorded. A green workflow is not proof of visual browser accessibility. An unavailable browser test remains BLOCKED, not PASS.
