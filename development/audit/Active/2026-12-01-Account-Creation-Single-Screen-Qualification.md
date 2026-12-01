# Account Creation Single-Screen Qualification

## 1. Work identification

- **Work ID:** AC-2026-12-01-SIGNUP-01
- **Feature:** Wallet-owned AstroCrown account creation
- **Repository:** ACROWN-System/AstroCrown-Web
- **Branch:** feature/single-screen-account-signup
- **Base commit:** ad2c17677b0f7474fc9f8969a3b8d91f16126fee
- **Qualified candidate source commit:** `d6ed715c99e7e7164c7d6eca9a3934a0aab25dd4`
- **Squash merge commit:** `72a827a0f05ace4291a55789491f81f7e31deff4`
- **Staging deployment run:** [46675622886](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46675622886)
- **Changed paths:** account prototype UI/CSS, browser qualification and regression tests, prototype README, governing account requirements, CI workflow triggers, and this qualification record
- **Date:** 2026-12-01
- **Development stage:** Merged to main / staging deployment and initial remote smoke checks complete
- **Environment:** Local Worker/D1 browser qualification plus separately authorized Cloudflare staging Worker and isolated remote D1 databases
- **Work state:** MERGED / STAGING DEPLOYED / REMOTE BROWSER QUALIFICATION OUTSTANDING

## 2. Intended outcome

Reduce unnecessary account-registration steps without weakening wallet ownership, consent, authentication or transaction-safety controls.

The signup screen should present the permanent-owner disclosure, both required acknowledgements and wallet selection in one continuous screen. Wallet-provider discovery may begin while the user reviews the disclosure because discovery is read-only. Public address access is requested only after the user explicitly selects a wallet. Account creation still requires a fresh wallet-specific off-chain ownership signature.

## 3. Acceptance criteria

| ID | Requirement | Verification |
|---|---|---|
| A-001 | The owner warning, two required acknowledgements and wallet selection are available in one signup screen. | Real-browser DOM and interaction test |
| A-002 | The former intermediate Continue and Back steps are removed. | Real-browser DOM assertion and source review |
| A-003 | Wallet discovery alone does not create an account or authenticated session. | Local Worker status request after explicit wallet connection |
| A-004 | The wallet-loss acknowledgement and Terms/Privacy acceptance remain independently mandatory. | HTML form validity and attempted submission with zero/one acknowledgement |
| A-005 | Account creation still completes only after the selected primary wallet signs the off-chain challenge. | Local Worker + Chromium synthetic-provider qualification |
| A-006 | Account signup does not enrol in Genesis or authorize payment, token approval, transfer or spending. | Existing Worker/API boundaries and browser regression |
| A-007 | No human-versus-AI owner selector or delegation setup is added to signup. | Source review |
| A-008 | The signup qualification workflow itself performs no remote D1 mutation; any later staging deployment is separate and manually authorized. | CI workflow/source review and deployment record in section 10 |

## 4. Applicable project requirements

- `development/account-continuity/WALLET-ONLY-ACCOUNT-AND-TRANSACTION-SAFETY-REQUIREMENTS.md`: wallet-owned, human- and AI-neutral account identity; fast signup; separate Genesis enrolment; authentication is not spending authority; future delegation is separate and recorded.
- `development/DEVELOPMENT-AND-AUDIT-CONVENTION.md`: least-complex change, evidence-bound verification and separate local/browser/integration evidence.
- OWASP ASVS 5.0.0 account authentication, session, input-validation and access-control criteria as applicable. This change does not claim a new ASVS control has been independently certified.
- WCAG 2.2 AA considerations: semantic form controls, visible labels, keyboard operation and focus/feedback behavior remain subject to browser qualification and review.

## 5. Preservation constraints

- Keep the permanent primary wallet as account identity and recovery anchor.
- Preserve exact server-side versioned validation and storage of both mandatory signup acknowledgements.
- Preserve off-chain wallet authentication; no transaction, approval, payment or gas request during signup.
- Preserve Genesis as a separately initiated programme flow with its own qualifying multipliers purchase.
- Preserve support for accounts owned by humans, bots and AI agents without requiring an owner-type selection.
- Do not introduce delegation configuration, delegated execution or persistent permission UI into signup.
- Do not alter account schema or database migrations for this UX change.

## 6. Evidence plan and current state

| Evidence class | Check | Result | Evidence / limitation |
|---|---|---|---|
| Static/source | Inspect changed signup UI, submit validation, event handling, CSS and governing account requirements. | PASS | Candidate source commit `d6ed715c99e7e7164c7d6eca9a3934a0aab25dd4`; obsolete multi-step test-plan wording corrected |
| Browser/manual | Run Chromium signup test against local HTTPS Worker and local D1 with synthetic EIP-1193 wallets. | PASS | [Browser qualification run 46669566528](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46669566528); all 13 recorded browser assertions passed |
| Security/negative path | Verify no session/account from wallet connection alone; block missing or partial consent; retain server-side versioned consent validation; confirm no transaction-capable wallet request. | PASS | Browser run plus [Worker qualification 46669566216](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46669566216); no live funds or remote D1 |
| Regression | Complete signup, acknowledge success, verify Genesis remains separate, link a secondary wallet, sign out, reject secondary-wallet login and restore the same account using the original owner wallet. | PASS | Covered by browser run 46669566528 and [account UI/case tests 46669566310](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46669566310) |
| Publication/security pipeline | Verify restricted Pages preview, CodeQL, NOVA RSI and external review pipeline. | PASS | [Pages preview 46669566480](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46669566480), [CodeQL 46669566791](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46669566791), [NOVA RSI 46669566361](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46669566361), [external review 46669566338](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46669566338) |
| Remote integration | Verify the deployed staging Worker, readiness notices, account API and Genesis activation boundaries. | PASS — initial smoke checks only | [Cloudflare staging deployment run 46675622886](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46675622886); full remote browser account creation/continuity and real wallet-extension compatibility remain outstanding |

## 7. Scope and limitations

The browser qualification uses synthetic EIP-1193 wallet-provider shims and local ephemeral databases. It does not establish live MetaMask/Rabby extension compatibility, hardware-wallet support, Solana/Bitcoin/TRON provider integration, production readiness, legal approval, or completion of the future Permission and Delegation Register. The browser setup installs only the pinned Chromium headless shell and avoids extra apt package downloads; the hosted Ubuntu runner successfully launched Chromium and completed the entire test.

The current backend stores the verified primary wallet identity and account session; this UX change does not add an owner-type field or delegation system. The staging Worker was deployed from the merged main commit. Deployment smoke checks are HTTP/API integration checks, not a real-browser registration test against the remote databases.

## 8. Re-test and continuation

- Browser qualification completed successfully on source commit `d6ed715c99e7e7164c7d6eca9a3934a0aab25dd4` and again on the squash merge commit `72a827a0f05ace4291a55789491f81f7e31deff4`.
- All applicable pull-request and post-merge main-branch checks completed successfully; the single review finding was corrected and its thread resolved.
- The separately authorized Cloudflare staging deployment completed successfully from merge commit `72a827a0f05ace4291a55789491f81f7e31deff4`; see section 10.
- A full remote browser account-creation and continuity qualification using synthetic identities and explicit test-data retention/cleanup controls remains outstanding. Live MetaMask/Rabby extension and hardware-wallet compatibility are not yet proven.
- Any later change to account UI, Worker behavior, consent handling or browser qualification must repeat the applicable checks before merge or deployment.


## 10. Separate Cloudflare staging deployment evidence

- **Workflow:** [AstroCrown staging deployment on main #24](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46675622886)
- **Result:** Success; authorization and deploy jobs both completed successfully.
- **Checked-out branch/commit:** `main` / `72a827a0f05ace4291a55789491f81f7e31deff4` (the one-screen signup squash merge).
- **Manual gates:** Both exact confirmations were present: `I_CONFIRMED_WORKERS_FREE_NO_CARD` and `I_AUTHORIZE_ASTROCROWN_STAGING_DEPLOY`.
- **Worker:** `astrocrown-account-staging-staging`
- **Staging origin:** https://astrocrown-account-staging-staging.sylvainbradford3.workers.dev/
- **Account D1:** `acrown-account-staging`, UUID `7c86d920-f370-4f7b-bbd7-0fceaee5f9e5`
- **Genesis/Supporter Programme D1:** `acrown-supporters-mainnet`, UUID `dd0ccbe8-9b54-4470-a352-07d5bc3ef398`
- **Cloudflare Workers usage model reported by account settings:** `standard`. This setting does not itself prove subscription or payment-method status; the owner supplied the free/no-card confirmation through the manual workflow gate.
- **D1 migrations:** Both isolated remote schemas were applied successfully.
- **Worker deployment:** Wrangler uploaded 5 files (35 already uploaded); the staging-only `RATE_LIMIT_HMAC_KEY` secret was installed.
- **Initial remote smoke checks:** Passed. These covered the Market Discovery and Genesis readiness pages, Coming Soon 404 fallback, public Genesis prelaunch status, staging acknowledgement enforcement, unauthenticated account status, signature-only wallet challenge, four wallet-authentication-family diagnostics, retired passkey-route 404, Genesis profile authentication boundary, three-network programme status with payment intake disabled, and wrong-Origin rejection.
- **Payment/billing/production boundary:** Deployment log confirms no billing changes, payment-method addition, paid upgrade, production deployment or automatic resource deletion.
- **Outstanding:** Full remote browser account-creation, sign-in, logout, wrong-wallet rejection and continuity qualification with synthetic identities; live wallet-extension compatibility remains separate.
- **Non-blocking warnings:** The deployment run emitted a Node.js 20 action-runtime warning for the pinned `actions/setup-node` v6.1.0 action. This follow-up updates all five affected workflows to the official Node.js 24-compatible `actions/setup-node` v7.1.0 release, pinned to commit `949feb2413d6458794dcd2491c4babbbce0c15c1`. Wrangler also emitted a generic multi-environment warning during the top-level non-targeted dry-run; the subsequent explicit `--env staging` dry-run and actual staging deployment succeeded. Node's `punycode` and experimental SQLite warnings were non-fatal.


## 9. Current decision

**MERGED AND DEPLOYED TO STAGING — INITIAL REMOTE SMOKE CHECKS PASSED.** The one-screen account-creation change is merged to `main`, and the corresponding Worker was deployed to the public staging origin. Local Chromium/Worker/D1 qualification passed on both the candidate and merge commit. The deployment workflow separately applied the isolated staging migrations, uploaded the Worker and verified the initial HTTP/API smoke checks. This does not establish full remote browser account creation/continuity, live browser-extension compatibility, production readiness or delegated execution.


## 11. Safe full remote-browser qualification path

The shared staging account database is not suitable for synthetic account creation. The account schema intentionally protects the permanent primary-wallet identity: the primary-wallet and wallet-identity registry tables reject deletion. Normal foreign-key cascade cleanup therefore cannot safely remove a synthetic test account from that shared database. The shared Genesis database also contains append-only programme and public-ledger records. No synthetic registration was made against either shared staging database.

A separate, manual-only qualification workflow has been prepared at `.github/workflows/account-remote-browser-qualification.yml`. It is restricted to `main` and requires both the current Free/no-card confirmation and a separate explicit authorization for this temporary remote qualification. The credential-free authorization job checks both gates before the protected `cloudflare-staging` environment supplies Cloudflare credentials.

For one workflow run and attempt, the resource manager generates unique names and provisions two fresh D1 databases through the Cloudflare D1 API: one for account records and one for the Genesis programme schema. Both use an APAC primary-location hint and disabled read replication. A run-specific Wrangler configuration binds only those two returned database UUIDs. It does not bind the shared staging database UUIDs or any production database. The Genesis schema remains in its default prelaunch state; no payment or token-transfer flow is invoked.

The workflow starts `wrangler dev --remote` with a unique temporary Worker preview name. The existing Chromium browser harness then runs with newly generated synthetic EIP-1193 wallets and a per-run random HMAC key. The browser test continues to cover signup consent, owner-wallet signature, separate Genesis status, secondary-wallet linking, sign-out, wrong-wallet rejection and restoration of the same account with its original owner. It does not request a transaction-capable wallet method or use funded addresses. The report now labels this mode as a Cloudflare remote preview with disposable remote D1 and explicitly marks shared staging and production database access as false.

Cleanup runs even when qualification steps fail. It inventories D1 databases and considers only the two exact names derived from that workflow run ID and attempt. Before deletion, it fetches each database by UUID and requires the returned UUID and name to match the expected pair. It does not delete by a broad prefix and will refuse mismatched identities. The generated local Wrangler configuration and temporary `.dev.vars` secret file are removed only when their content matches this run's expected identity marker.

The workflow is deliberately `workflow_dispatch` only. It has not been dispatched as part of this code change, and this follow-up has created no Cloudflare resources. The public staging Worker has not been redeployed or modified by this qualification preparation.

Cloudflare reference material used for the design:
- [Remote development with Wrangler](https://developers.cloudflare.com/workers/local-development/) — code runs in a temporary preview environment, and bindings connect to remote resources.
- [D1 database creation API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/) — exact database creation and location/replication settings.
- [Local development environment variables and secrets](https://developers.cloudflare.com/workers/local-development/environment-variables/) — keep development secrets in a local `.dev.vars` file rather than plaintext Wrangler variables.

**Current state:** workflow and resource-manager code are prepared for review; execution remains pending explicit manual dispatch after merge. Live MetaMask/Rabby extension, hardware-wallet and non-EVM wallet-provider compatibility remain separate qualifications.
