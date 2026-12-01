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
- **Development stage:** Merged to main / staging deployed / isolated remote-D1 browser qualification passed
- **Environment:** Local Worker/D1 browser qualification plus separately authorized Cloudflare staging Worker and isolated remote D1 databases
- **Work state:** MERGED / STAGING DEPLOYED / REMOTE D1 BROWSER QUALIFIED / LIVE WALLET-EXTENSION COMPATIBILITY OUTSTANDING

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
| Remote integration | Verify the deployed staging Worker, readiness notices, account API and Genesis activation boundaries. | PASS — staging smoke checks and isolated remote-D1 Chromium application qualification | [Staging deployment run 46675622886](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46675622886); [remote-D1 browser qualification run 46707087475](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46707087475). The browser run used a local Wrangler Worker with both D1 bindings connected to isolated Cloudflare D1 databases; it did not execute Worker code on Cloudflare's edge. Live wallet-extension compatibility remains outstanding |

## 7. Scope and limitations

The browser qualification uses synthetic EIP-1193 wallet-provider shims and local ephemeral databases. It does not establish live MetaMask/Rabby extension compatibility, hardware-wallet support, Solana/Bitcoin/TRON provider integration, production readiness, legal approval, or completion of the future Permission and Delegation Register. The browser setup installs only the pinned Chromium headless shell and avoids extra apt package downloads; the hosted Ubuntu runner successfully launched Chromium and completed the entire test.

The current backend stores the verified primary wallet identity and account session; this UX change does not add an owner-type field or delegation system. The staging Worker was deployed from the merged main commit. Deployment smoke checks are HTTP/API integration checks, not a real-browser registration test against the remote databases.

## 8. Re-test and continuation

- Browser qualification completed successfully on source commit `d6ed715c99e7e7164c7d6eca9a3934a0aab25dd4` and again on the squash merge commit `72a827a0f05ace4291a55789491f81f7e31deff4`.
- All applicable pull-request and post-merge main-branch checks completed successfully; the single review finding was corrected and its thread resolved.
- The separately authorized Cloudflare staging deployment completed successfully from merge commit `72a827a0f05ace4291a55789491f81f7e31deff4`; see section 10.
- A full remote-D1 browser account-creation and continuity qualification using synthetic identities and exact test-data cleanup controls passed on 2026-12-01; see section 14. This verifies the application code against real Cloudflare D1 persistence while the Worker executes locally under Wrangler. It does not qualify Cloudflare edge execution. Live MetaMask/Rabby extension and hardware-wallet compatibility are not yet proven.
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

**MERGED AND DEPLOYED TO STAGING — LOCAL AND REMOTE-D1 BROWSER QUALIFICATION PASSED.** The one-screen account-creation change is merged to `main`, and the corresponding Worker was deployed to the public staging origin. Local Chromium/Worker/D1 qualification passed on both the candidate and merge commit. The deployment workflow separately applied the shared staging migrations, uploaded the Worker and verified its initial HTTP/API smoke checks. A later manually authorized Chromium qualification also passed against two isolated disposable Cloudflare D1 databases, verifying signup, separate Genesis status, secondary-wallet linking, logout, wrong-wallet rejection and restoration through the original owner wallet. In that remote-D1 test the Worker code ran locally under Wrangler; Cloudflare edge-runtime execution, live browser-extension compatibility, production readiness and delegated execution remain separate qualifications.


## 11. Safe full remote-browser qualification path

The shared staging account database is not suitable for synthetic account creation. The account schema intentionally protects the permanent primary-wallet identity: the primary-wallet and wallet-identity registry tables reject deletion. Normal foreign-key cascade cleanup therefore cannot safely remove a synthetic test account from that shared database. The shared Genesis database also contains append-only programme and public-ledger records. No synthetic registration was made against either shared staging database.

A separate, manual-only qualification workflow has been prepared at `.github/workflows/account-remote-browser-qualification.yml`. It is restricted to `main` and requires both the current Free/no-card confirmation and a separate explicit authorization for this temporary remote qualification. The credential-free authorization job checks both gates before the protected `cloudflare-staging` environment supplies Cloudflare credentials.

For one workflow run and attempt, the resource manager generates unique names and provisions two fresh D1 databases through the Cloudflare D1 API: one for account records and one for the Genesis programme schema. Both use an APAC primary-location hint and disabled read replication. A run-specific Wrangler configuration binds only those two returned database UUIDs. It does not bind the shared staging database UUIDs or any production database. The Genesis schema remains in its default prelaunch state; no payment or token-transfer flow is invoked.

The workflow starts a local Wrangler Worker process, with both the account D1 binding and Genesis D1 binding configured as remote bindings (`remote: true`). The AstroCrown Worker code executes locally on the GitHub runner, while its database operations are sent to the isolated D1 databases on Cloudflare. This avoids uploading or creating a temporary Worker script and does not require Workers Scripts or Workers Admin permissions. The existing Chromium browser harness then runs with newly generated synthetic EIP-1193 wallets and a per-run random HMAC key. The browser test covers signup consent, owner-wallet signature, separate Genesis status, secondary-wallet linking, sign-out, wrong-wallet rejection and restoration of the same account with its original owner. It does not request a transaction-capable wallet method or use funded addresses. The report explicitly marks shared staging and production database access as false. This qualifies application logic against real remote D1 persistence, but it does not qualify execution on Cloudflare's edge runtime; that remains a separate test.

Cleanup runs even when qualification steps fail. It inventories D1 databases and considers only the two exact names derived from that workflow run ID and attempt. Before deletion, it fetches each database by UUID and requires the returned UUID and name to match the expected pair. It does not delete by a broad prefix and will refuse mismatched identities. The generated local Wrangler configuration and temporary `.dev.vars` secret file are removed only when their content matches this run's expected identity marker.

The workflow is deliberately `workflow_dispatch` only. At the time this workflow was introduced it had not yet been dispatched. Its first successful end-to-end remote-D1 browser run is recorded in section 14. The workflow provisions and removes only its exact run-specific disposable D1 databases; it does not create or deploy a Cloudflare Worker script. The public staging Worker is not changed by this qualification path.

Cloudflare reference material used for the design:
- [Remote development with Wrangler](https://developers.cloudflare.com/workers/local-development/) — code runs in a temporary preview environment, and bindings connect to remote resources.
- [D1 database creation API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/) — exact database creation and location/replication settings.
- [Local development environment variables and secrets](https://developers.cloudflare.com/workers/local-development/environment-variables/) — keep development secrets in a local `.dev.vars` file rather than plaintext Wrangler variables.

**Historical state after run #11:** the manual workflow's first remote-preview approach failed at Worker upload authorization before the browser harness started. The remote-D1-binding correction was subsequently merged as commit `4fe66b556d2532d19b5572a1d7b5e830d2a1742e`; run #12 then exercised the updated startup path and exposed a separate readiness-probe mismatch, recorded in section 13. Live MetaMask/Rabby extension, hardware-wallet and non-EVM wallet-provider compatibility remain separate qualifications.


## 12. Remote qualification run #11 failure and credential-scope correction

**Run:** [AstroCrown remote browser qualification 46698361726.1](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46698361726)  
**Commit:** `1fc1f941c9b5a4ec38bcdd6e9371568aec3c9fa8`  
**Result:** remote Worker preview did not start; the browser harness was not reached.

The run successfully provisioned both isolated D1 databases:
- Account: `acrown-rbq-46698361726-1-account`, UUID `050987c6-b92e-4b58-9c55-164db2c768f4`
- Genesis: `acrown-rbq-46698361726-1-genesis`, UUID `4996566e-43a0-47d7-99de-10d194ee469b`

All seven account migrations and all seven Genesis migrations completed successfully. Wrangler then failed while opening its temporary Worker asset upload session at `/accounts/{account_id}/workers/scripts/acrown-rbq-46698361726-1/assets-upload-session`, returning **"No access to the specified resource."** The log shows that both remote D1 bindings and the generated local HMAC secret were loaded correctly. The failure therefore occurred at Cloudflare Worker preview upload authorization, before the AstroCrown Worker could start or any account/browser test could run.

The workflow completed its cleanup job and deleted both exact temporary D1 databases listed above. The shared account staging D1, shared Genesis D1, public staging Worker and production resources were not used or changed. No payment, billing or subscription setting was changed.

Cloudflare's current documentation explains that remote development uploads Worker code to a temporary preview environment. Wrangler authorization follows the API token's Worker permissions, and a token scoped to an individual Worker cannot perform operations on a different Worker. Cloudflare's API-token documentation identifies `Workers Scripts Write` as the permission for writing Worker scripts; its Workers preview GitHub Actions guidance likewise requires Worker Scripts edit permission and access to preview resources:
- [Cloudflare remote development](https://developers.cloudflare.com/workers/local-development/)
- [Cloudflare Workers roles and permissions](https://developers.cloudflare.com/workers/authorization/)
- [Cloudflare API token permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)
- [Cloudflare Workers preview GitHub Actions guidance](https://developers.cloudflare.com/workers/previews/examples/)

The likely cause is that the existing `CLOUDFLARE_API_TOKEN_02` is sufficient for the isolated D1 operations and the already-existing staging Worker, but is not scoped to create/upload a different generated Worker preview name. The failure response alone does not reveal the token's complete permission policy, so this remains a permission-scope diagnosis rather than a claim that the token's settings were directly inspected.

### Workflow correction

After reviewing Cloudflare's updated granular role model, the workflow avoids requesting Workers Scripts Write or Workers Admin access for a test that only needs real D1 persistence. Cloudflare recommends local Worker execution with remote bindings for most development workflows; D1 supports remote binding connections in `wrangler dev`.

The revised approach is:
- `CLOUDFLARE_API_TOKEN_02` remains the only Cloudflare API token used. It already provisions and migrates D1 successfully in run #11.
- The generated Wrangler config marks both temporary D1 bindings `remote: true`. The local Worker calls those exact temporary D1 resources on Cloudflare.
- The Worker itself runs locally on the GitHub runner. `wrangler dev --remote` is not used, no Worker script is uploaded, and no Cloudflare Worker is created or changed.
- The workflow prepares the evidence directory before any remote resource work and retains Wrangler's remote-binding startup log on both success and failure.

This keeps Cloudflare permissions limited to the existing D1-management capability used to create, migrate, query and remove these disposable databases. It does not expand access to any Worker, route, KV namespace, R2 bucket, billing setting or production resource.

**Qualification boundary:** this path tests the AstroCrown account code against actual remote Cloudflare D1 databases and verifies real remote data persistence through Chromium. The application code executes in the local Wrangler runtime, not on Cloudflare's edge. The already-deployed shared staging Worker has passed its separate HTTP/API smoke checks, but a new edge-runtime preview test would require a dedicated pre-created Worker or additional Worker-management authorization and is not part of this low-privilege test.

**State at the end of run #11:** the remote-binding correction was merged as commit `4fe66b556d2532d19b5572a1d7b5e830d2a1742e`, using the existing D1 credential without a new Cloudflare secret. The first manually authorized rerun is documented in section 13.


## 13. Remote browser qualification run #12: staging acknowledgement readiness-probe mismatch

**Run:** [AstroCrown remote browser qualification 46702993083.1](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46702993083)  
**Commit:** `4fe66b556d2532d19b5572a1d7b5e830d2a1742e`  
**Result:** the local Worker process started and Wrangler established the remote-binding connection; the Chromium browser harness was not reached because the workflow's preliminary readiness probe treated the intentional staging safety response as a server-start failure.

The run successfully:
- Provisioned the two run-specific D1 databases and applied all account and Genesis migrations.
- Generated a Wrangler configuration showing `DB` and `SUPPORTERS_DB` as D1 bindings in `remote` mode.
- Logged `Establishing remote connection`, `Starting local server` and `Ready on https://127.0.0.1:8787`.
- Entered the local Worker's account API route, which returned HTTP 428 for the unauthenticated `GET /api/account/status` readiness request.
- Completed cleanup and deleted only the exact temporary databases created by this run.

The HTTP 428 is intentional application security behaviour, not a D1 failure. For public staging, the Worker requires the visitor to acknowledge the current, versioned page-specific safety notice before account APIs are available. Until the acknowledgement cookie is issued, the request guard deliberately returns HTTP 428. The Chromium harness already follows the correct user journey: it opens the homepage, verifies the staging notice, checks the acknowledgement control, selects Continue, and only then requests `/api/account/status`.

The workflow's startup probe was incorrect: it called the protected account-status endpoint before the browser had a chance to acknowledge the notice, and `curl -f` treats HTTP 428 as a failure. It then repeated the same protected request until its readiness timeout. The browser step was consequently skipped. No account was created and no wallet signature was requested.

### Exact cleanup evidence

- Temporary account D1: `acrown-rbq-46702993083-1-account`, UUID `5f90d564-83c4-45a1-b31a-15c4df7c2a0b` — deleted.
- Temporary Genesis D1: `acrown-rbq-46702993083-1-genesis`, UUID `9340263a-46f9-4dfb-97b0-e90fce72bb29` — deleted.
- Wrangler log and run-context evidence were uploaded as artifact [15515364217](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46702993083/artifacts/15515364217).
- The shared account staging D1, shared Genesis D1, public staging Worker and production resources were not used or changed. No billing, subscription or payment-method setting was changed.

### Corrective change

The readiness probe must use the public homepage (`GET /`) and validate the static Worker runtime and page-status dialog markers. It must not call `/api/account/status` or issue a staging acknowledgement on the user's behalf. Chromium remains responsible for acknowledging the notice through the real UI before it exercises account endpoints. This preserves the required user consent and keeps the server-side 428 guard intact.

A regression test is added to ensure the readiness step checks only the public homepage and that the browser harness still explicitly checks and continues through the current staging notice. The later authenticated and unauthenticated account-status assertions remain in the browser test, after the acknowledgement flow.

**Historical qualification boundary after run #12:** Wrangler's configuration and logs confirmed that both bindings were configured as remote and the local server started. Migrations were applied through the D1 management API, but the Chromium test did not run because of the premature HTTP 428 probe. That outstanding work was completed successfully in run #13, section 14. The correction changed only the workflow's preflight probe; it did not weaken application access control or change the deployed staging Worker.


## 14. Remote browser qualification run #13: end-to-end application qualification passed

**Run:** [AstroCrown remote browser qualification 46707087475.1](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46707087475)  
**Date:** 2026-12-01  
**Branch / commit:** `main` / `296e59c711c15dc269a63a6e13baf57c6ac428dc`  
**Trigger:** `workflow_dispatch`, with both required owner confirmations accepted  
**Duration:** 1 minute 41 seconds  
**Result:** **SUCCESS** — authorization, resource provisioning, migrations, Wrangler startup with remote D1 bindings, complete Chromium browser qualification, Worker shutdown, resource cleanup and evidence upload all completed successfully.

### Isolated Cloudflare resources and cleanup

- Account D1: `acrown-rbq-46707087475-1-account`, UUID `8364c754-ad72-4131-a85a-c7527e81ab78` — created for this run, migrated, used by the browser scenario, and deleted by cleanup.
- Genesis D1: `acrown-rbq-46707087475-1-genesis`, UUID `162ce76b-b35b-45b8-85ff-c529704d9086` — created for this run, migrated, used by the browser scenario, and deleted by cleanup.
- Temporary Wrangler configuration used only `DB` and `SUPPORTERS_DB` bindings to those exact database UUIDs, both in `remote` mode. The Wrangler log explicitly identifies the account and Genesis database names and reports both as D1 Database / remote.
- The run-specific local Worker process name was `acrown-rbq-46707087475-1`. It ran on the GitHub runner; no Cloudflare Worker script was uploaded or deployed.
- The workflow stopped the local Worker, removed both exact disposable D1 databases and removed the run's locally owned temporary configuration/secrets. Both database deletion actions are recorded as successful in the workflow summary.
- Shared account staging D1, shared Genesis D1 and production databases were not accessed. No funded wallets, blockchain transactions, billing, subscription or payment-method changes occurred.

### Browser evidence: all 13 assertions passed

The uploaded `report.json` records `result: PASSED`, `remote_cloudflare_access: true`, `shared_staging_database_access: false`, `production_database_access: false`, `funded_wallets: false` and `blockchain_transactions: false`.

The 13 recorded browser checks were:
1. Open the HTTPS local Worker homepage.
2. Acknowledge the page-specific staging notice through the real UI and local Worker.
3. Confirm the single-screen signup presents the permanent-owner warning, both required acknowledgements and wallet choice.
4. Connect a wallet and expose its selected address without creating an account or authenticated session.
5. Confirm the wallet-loss and Terms/Privacy acknowledgements remain independently mandatory.
6. Acknowledge the successful account-creation dialog before using dashboard actions.
7. Confirm a valid account identifier and the selected permanent primary owner after signup.
8. Access the account's Genesis profile and confirm the account is not automatically enrolled.
9. Link a secondary wallet only after the owner and secondary wallet both provide off-chain signatures.
10. Sign out and confirm the server account session is ended.
11. Attempt sign-in with the linked secondary wallet and confirm rejection; the verification response was HTTP 409.
12. Sign in again with the original owner wallet and confirm restoration of the exact same account and owner identity.
13. Confirm that only off-chain EIP-191 signing methods were used and that the browser recorded no uncaught JavaScript errors.

The report confirms:
- Synthetic test account identifier: `AC-8FBAF0BC86`.
- `owner_wallet_immutable: true`.
- `secondary_wallet_linked: true`.
- `secondary_wallet_cannot_authenticate: true`.
- `genesis_enrolment_remains_separate: true`.
- Five message-signing events were recorded.
- Wallet RPC methods were limited to `eth_accounts`, `eth_chainId`, `eth_requestAccounts`, `personal_sign` and `wallet_requestPermissions`. No transaction-capable RPC method appears in the report.

### Evidence artifact and scope

- GitHub artifact: [account-remote-browser-qualification-46707087475-1](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46707087475/artifacts/15519551139)
- Artifact ID: `15519551139`; reported archive size: approximately 1.18 MB.
- Contents include the sanitized browser report, full-page account screenshot, homepage response, run context and Wrangler remote-binding log.

**Qualification conclusion:** this is the first successful end-to-end browser signup and owner-continuity qualification while using actual isolated Cloudflare D1 databases for account and Genesis persistence. It closes the remote-D1 application/browser qualification outstanding after run #12. It does **not** establish Cloudflare edge-runtime execution because the Worker code ran locally under Wrangler; nor does it establish compatibility with live MetaMask/Rabby extensions, hardware wallets or Solana/Bitcoin/TRON wallet providers. Those remain separate test scopes. The public staging Worker and its shared databases were not modified by this run.
