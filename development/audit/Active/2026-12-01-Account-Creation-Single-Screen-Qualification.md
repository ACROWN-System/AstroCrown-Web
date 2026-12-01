# Account Creation Single-Screen Qualification

## 1. Work identification

- **Work ID:** AC-2026-12-01-SIGNUP-01
- **Feature:** Wallet-owned AstroCrown account creation
- **Repository:** ACROWN-System/AstroCrown-Web
- **Branch:** feature/single-screen-account-signup
- **Base commit:** ad2c17677b0f7474fc9f8969a3b8d91f16126fee
- **Qualified candidate source commit:** `d6ed715c99e7e7164c7d6eca9a3934a0aab25dd4`
- **Changed paths:** account prototype UI/CSS, browser qualification and regression tests, prototype README, governing account requirements, CI workflow triggers, and this qualification record
- **Date:** 2026-12-01
- **Development stage:** Integrated feature / browser and regression qualification complete
- **Environment:** Local Worker and local D1 in CI; no remote staging deployment
- **Work state:** QUALIFIED / READY TO MERGE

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
| A-008 | No remote D1 mutation, paid service, Cloudflare staging deployment or production promotion occurs. | Workflow/source review |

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
| Remote integration | Test deployed staging Worker and live wallets. | N/A for this change | No remote deployment, remote D1 mutation or live wallet integration was performed; Cloudflare staging remains explicitly manual and separately authorized |

## 7. Scope and limitations

The browser qualification uses synthetic EIP-1193 wallet-provider shims and local ephemeral databases. It does not establish live MetaMask/Rabby extension compatibility, hardware-wallet support, Solana/Bitcoin/TRON provider integration, production readiness, legal approval, or completion of the future Permission and Delegation Register. The browser setup installs only the pinned Chromium headless shell and avoids extra apt package downloads; the hosted Ubuntu runner successfully launched Chromium and completed the entire test.

The current backend stores the verified primary wallet identity and account session; this UX change does not add an owner-type field or delegation system.

## 8. Re-test and continuation

- Browser qualification completed successfully on source commit `d6ed715c99e7e7164c7d6eca9a3934a0aab25dd4`.
- All applicable pull-request checks completed successfully; the single review finding was corrected and its thread resolved.
- Any later change to account UI, Worker behavior, consent handling or browser qualification must repeat the applicable checks before merge or deployment.

## 9. Current decision

**QUALIFIED — READY TO MERGE.** The exact candidate source commit passed the real-browser local Worker/D1 qualification and all applicable CI checks. This qualifies the one-screen account-creation change for merge; it does not qualify live browser-extension compatibility, multi-chain account authentication, production readiness or delegated execution. Do not deploy the Cloudflare staging Worker as part of this change.
