# AstroCrown Staging Deployment #20 · Page Fallback Qualification Repair

**Audit ID:** ACW-AUDIT-STAGING-FALLBACK-2026-12-01  
**Status:** AUTOMATED QUALIFICATION PASSED · STAGING REDEPLOYMENT PENDING  
**Repository:** ACROWN-System/AstroCrown-Web  
**Base commit:** 862bece593277177bac17051e29a41f09a06697c  
**Repair branch:** fix/staging-page-status-asset-fallback  
**Related workflow:** [AstroCrown staging deployment on main #20](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46517457258)

## 1. Observed failure

The staging workflow passed its manual authorization gate, local Worker tests (209/209), allowlisted staging-site build and default-config dry-run. It then applied the staging configuration, uploaded the Worker and installed the staging-only rate-limit/acknowledgement secret.

The Worker upload completed successfully:
- Worker: `astrocrown-account-staging-staging`
- Staging origin: `https://astrocrown-account-staging-staging.sylvainbradford3.workers.dev`
- Uploaded Worker version ID: `8e822924-978c-4c0d-9f8c-4f9aa3e5fd8c`

The final remote smoke test stopped at the unbuilt-document-route assertion:
`An unbuilt document route did not receive the page-status 404 fallback.`

The smoke-test code grouped the HTTP status and `X-AstroCrown-Page-Status` header into one assertion and did not print their observed values. The exact response therefore remains unconfirmed from run #20's log; the failure must not be attributed to a specific HTTP status without a new diagnostic result.

## 2. D1 identity reconciliation

Both exact UUIDs were present in the failed deployment job's environment. The failure was not caused by a missing Supporter Programme D1 variable.

| Database | UUID supplied to run #20 |
|---|---|
| `acrown-account-staging` | `7c86d920-f370-4f7b-bbd7-0fceaee5f9e5` |
| `acrown-supporters-mainnet` | `dd0ccbe8-9b54-4470-a352-07d5bc3ef398` |

Preserve both identities. Do not recreate either database, adopt a different database by name, delete resources automatically, or run duplicate migrations as a diagnostic action.

## 3. Repair included in this branch

1. The Worker now inspects a bounded chain of same-origin static-asset redirects for HTML document requests. If the final destination is missing, or the redirect chain cycles, the existing branded Coming Soon response is used with HTTP 404 and the page-status headers. Existing canonical redirects to real assets are preserved. External redirects, API routes, non-document requests, scripts and images are not followed by this fallback logic.
2. The fallback now requests the canonical extensionless `/coming-soon` asset path rather than `/coming-soon.html`. Under Cloudflare's `auto-trailing-slash` behavior, a direct `.html` request can redirect to the extensionless URL; the fallback must receive the actual page response rather than treat that redirect as an unsuccessful fallback response.
3. Browser-independent Worker tests cover a redirect ending at a missing page, a canonical redirect to an existing Genesis page, a same-origin redirect cycle, and the `.html` alias redirecting to the extensionless Coming Soon asset. GET and HEAD fallback paths both use the canonical route.
4. The Wrangler asset behavior is explicit: `run_worker_first: true`, `html_handling: auto-trailing-slash`, and `not_found_handling: none`.
5. The deployment smoke failure now reports the observed status, status header, content type and resolved URL, without disclosing secrets.
6. After generating the exact remote staging Wrangler configuration and before either remote D1 migration, the deployment script runs a non-deploying Wrangler dry-run with `--env staging`. The prior dry-run only checked the top-level config.
7. D1 summary wording now says to keep the verified UUIDs pinned; it no longer implies the Supporter Programme UUID was missing when it was supplied.

**Evidence qualification:** run #20 did not record the raw HTTP status/header or resolved URL from the failed request, so the exact runtime redirect sequence remains unconfirmed. The extensionless fallback correction is based on Cloudflare's documented `auto-trailing-slash` behavior and is now directly covered by a regression fixture.

## 4. Required qualification before another deployment

- Worker asset tests must pass, including the same-origin redirect and cycle cases.
- The full Worker suite, including the deployment guard and staging smoke-contract tests, must pass.
- The exact named staging-config dry-run must pass before the deployment script reaches either remote D1 migration.
- All required repository CI/security workflows must pass on the merge candidate.
- The next manually authorized staging run must print the exact missing-route HTTP status and status header if the assertion fails again.

## 5. Safety and scope

- No additional Cloudflare resources were created by this repair branch.
- No D1 UUID was changed.
- No production Worker or paid product was enabled.
- No billing/payment method or account setting was changed.
- The existing staging deployment from run #20 is retained for inspection; no automatic deletion or cleanup is authorized by this audit.
- Genesis remains PRELAUNCH and payment acceptance remains disabled.

## 6. Automated verification

**Final PR head verified:** `d1c3dc3a34d8180066e1ecab540374db883b5c08`  
**Implementation revision exercised by Worker regression suite:** `8a6d9027aa374695b9f276ee20b630b6b33e7095`  
**Pull request:** [#237 · Repair staging page-status asset fallback](https://github.com/ACROWN-System/AstroCrown-Web/pull/237)

All five required workflow families completed successfully on the final PR head. The Worker qualification also passed again after the audit-only commit:

| Workflow | Run | Result |
|---|---:|---|
| Account Staging Worker Qualification | 46520785147 · #1348 | PASS |
| Wallet-Only Account UI and Independent Case Module Tests | 46520785163 · #2301 | PASS |
| NOVA RSI Engine CI | 46520784959 · #2639 | PASS |
| NOVA RSI CodeQL Security Analysis | 46520785027 · #2046 | PASS |
| External Review Pipeline CI | 46520785028 · #2020 | PASS |

Worker qualification totals:
- Worker invariant suite: **215 passed, 0 failed**.
- Canonical Genesis schema suite: **4 passed, 0 failed**.
- Restricted staging asset build and script validation passed.
- Local account API smoke and environment-isolation checks passed.
- The workflow validation confirmed the staging deployment workflow parses and retains the read-only Account 02 preflight contract.
- The external workflow checks and CodeQL completed successfully.

The qualification run is a CI/local validation only. It did not execute the manual Cloudflare staging deployment workflow, remote D1 migrations, or another secret upload. The staging Worker is still the version deployed in run #20 and must not be described as updated by this PR.

**Closure condition:** Do not label staging deployment qualification successful until a subsequent manually authorized staging workflow passes the unbuilt-route fallback smoke check and the remaining remote account qualification steps are completed.
