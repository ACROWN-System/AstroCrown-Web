# Account Creation Single-Screen Qualification

## 1. Work identification

- **Work ID:** AC-2026-12-01-SIGNUP-01
- **Feature:** Wallet-owned AstroCrown account creation
- **Repository:** ACROWN-System/AstroCrown-Web
- **Branch:** feature/single-screen-account-signup
- **Base commit:** ad2c17677b0f7474fc9f8969a3b8d91f16126fee
- **Candidate commit:** Pending pull-request qualification
- **Changed paths:** account prototype UI/CSS, browser qualification script, prototype README
- **Date:** 2026-12-01
- **Development stage:** Integrated feature / feature qualification
- **Environment:** Local Worker and local D1 in CI; no remote staging deployment
- **Work state:** IN DEVELOPMENT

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
| Static/source | Inspect changed UI, submit validation, event handling and CSS diff. | IN DEVELOPMENT | Review on the pull-request candidate |
| Browser/manual | Run Chromium signup test against local HTTPS Worker and local D1 with synthetic EIP-1193 wallets. | BLOCKED pending CI | Does not prove compatibility with installed MetaMask, Rabby, hardware wallets or non-EVM providers |
| Security/negative path | Verify no session/account from wallet connection alone; block missing or partial consent; server continues enforcing exact consent versions. | BLOCKED pending CI | Existing server checks are unchanged |
| Regression | Complete signup, acknowledge success, verify Genesis remains separate, verify primary-wallet continuity and logout behavior. | BLOCKED pending CI | Exact candidate commit must pass workflow |
| Remote integration | Test deployed staging Worker and live wallets. | N/A for this change | No remote deployment or live wallet integration is required or authorized by this UX-only task |

## 7. Scope and limitations

The browser qualification uses synthetic wallet-provider shims and local ephemeral databases. It does not establish live MetaMask/Rabby extension compatibility, hardware-wallet support, Solana/Bitcoin/TRON provider integration, production readiness, legal approval, or completion of the future Permission and Delegation Register.

The current backend stores the verified primary wallet identity and account session; this UX change does not add an owner-type field or delegation system.

## 8. Re-test and continuation

- Repeat the existing browser wallet qualification on the exact pull-request candidate.
- Inspect all required checks and any failing job logs.
- Re-test the complete signup and account-continuity flow if any correction is made.
- Update this record with the exact tested commit and evidence links after checks complete.

## 9. Current decision

**Continue with restrictions.** The one-screen implementation is a candidate only. Do not merge or promote it until the exact browser qualification and applicable required checks have passed. Do not deploy the Cloudflare staging Worker as part of this change.
