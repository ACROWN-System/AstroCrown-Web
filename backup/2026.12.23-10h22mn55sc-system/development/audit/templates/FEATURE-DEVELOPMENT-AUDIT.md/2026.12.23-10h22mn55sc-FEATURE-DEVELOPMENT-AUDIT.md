# Feature Development Audit Template

Use this template for proportionate, continuous reviews of a page, feature, shared component, public-content change, or material technical change. It supports both formative development guidance and final feature qualification. Remove sections that genuinely do not apply and record why; do not remove an applicable requirement merely because it is inconvenient.

## 1. Work identification

- **Audit / work ID:**
- **Feature / page / component:**
- **Repository:**
- **Branch:**
- **Base commit:**
- **Candidate commit:**
- **Changed paths:**
- **Work owner:**
- **Reviewer:**
- **Date opened / last reviewed:**
- **Intended audience:**
- **Development stage:** Requirements / Design / Early implementation / Integrated feature / Feature qualification / Website release
- **Environment under review:** Local / Development / Staging / Production / Not yet available
- **Work-tracking state:** NOT REVIEWED / IN DEVELOPMENT / IMPROVEMENT REQUIRED / VERIFIED / BLOCKED / N/A

## 2. Intended outcome and acceptance criteria

**Problem, user need, or opportunity**

Describe the actual condition that should improve.

**Intended outcome**

State what the feature or change must accomplish and what it must not do.

**Observable acceptance criteria**

| ID | Requirement / expected outcome | How it will be verified | Evidence required |
|---|---|---|---|
| A-001 |  |  |  |
| A-002 |  |  |  |

**Preservation constraints**

List existing behavior, security boundaries, compatibility, terminology, data, routes, deployment, or other conditions that must remain unchanged.

## 3. Real benefit and strategic alignment

**Who benefits and how?**

**What evidence or test will demonstrate the benefit?**

**Alignment with AstroCrown's purpose and direction**

Identify the applicable approved project goals, specifications, principles, or governance decisions.

**Quality dimensions improved**

Select and explain only those that apply: security, reliability, usability, accessibility, clarity, accuracy, performance, maintainability, operational simplicity, compatibility, or other justified dimension.

**Cost and consequence review**

- New code, dependencies, services, or operational complexity:
- Maintenance and future compatibility:
- Privacy, security, and safety implications:
- Regression risk and affected users:
- Simpler alternative considered:
- Why the expected benefit justifies the cost and risk:

**Decision:** Proceed / Refine / Defer / Reject / Blocked  
**Reason and evidence:**

Do not invent a numerical score, weighted average, or ranking. An expected benefit that has not yet been demonstrated must be identified as a hypothesis.

## 4. Applicable references and requirements

| ID | Requirement or external reference (include version) | Applicability and reason | Verification method |
|---|---|---|---|
| R-001 |  |  |  |
| R-002 |  |  |  |

Where relevant, consider NIST SP 800-218 SSDF 1.1, OWASP ASVS 5.0.0, ISO/IEC 25010:2023 as a quality reference model, and WCAG 2.2 Level AA. These references do not imply certification. Use exact versioned requirement IDs when recording clause-level verification.

## 5. Development review matrix

Keep work progress separate from test outcomes. Use the work-tracking states defined in the Development & Audit Convention. When a test has been performed, record PASS, FAIL, BLOCKED, or N/A as its verification result.

| ID | Review area / criterion | Work state | Verification result | Evidence / observation | Finding ID / next action |
|---|---|---|---|---|---|
| D-001 | Functional behavior and user journey |  |  |  |  |
| D-002 | Visual hierarchy, layout, typography, and consistency |  |  |  |  |
| D-003 | Pointer/touch target dimensions and spacing |  |  |  |  |
| D-004 | Text contrast, non-text contrast, and color-independent cues |  |  |  |  |
| D-005 | Keyboard operation, visible focus, and focus order |  |  |  |  |
| D-006 | Screen-reader semantics and accessible names/states |  |  |  |  |
| D-007 | Responsive behavior, zoom, and reflow |  |  |  |  |
| D-008 | Content accuracy, terminology, disclosures, and status claims |  |  |  |  |
| D-009 | Security, permissions, authentication, and negative paths |  |  |  |  |
| D-010 | Privacy, data minimization, retention, and logging |  |  |  |  |
| D-011 | Performance, asset weight, and loading behavior |  |  |  |  |
| D-012 | Maintainability, simplicity, and dependency justification |  |  |  |  |
| D-013 | Regression and compatibility with existing behavior |  |  |  |  |

Add criteria that materially apply to the actual feature. Do not mark unimplemented work as FAIL merely because it is unfinished; do not mark a tested failure as IN DEVELOPMENT to hide the result.

## 6. Evidence plan and completed checks

| Evidence class | Planned check | Result | Exact candidate/version | Evidence link or reproducible procedure | Limitation |
|---|---|---|---|---|---|
| Static/source |  |  |  |  |  |
| Unit/offline |  |  |  |  |  |
| Contract |  |  |  |  |  |
| Integration |  |  |  |  |  |
| Browser/manual |  |  |  |  |  |
| Accessibility |  |  |  |  |  |
| Security/negative-path |  |  |  |  |  |
| Regression |  |  |  |  |  |

Do not imply that unit tests prove live integration, that a successful deployment proves browser behavior, or that an automated accessibility score proves accessibility.

## 7. Findings and improvement register

| Finding ID | Observed condition and evidence | Expected condition | Impact / risk | Work status | Required correction | Re-test |
|---|---|---|---|---|---|---|
| F-001 |  |  |  |  |  |  |

Use the repository's established evidence-based severity approach. Do not invent a numerical severity model. Distinguish release/activation blockers from improvements that may be addressed while other safe work continues.

## 8. Page status and disclosure review (when applicable)

- [ ] Environment is stated separately from feature readiness.
- [ ] Page/service readiness is accurate.
- [ ] ACROWN Launch Day relationship is explicit where relevant.
- [ ] Each material action is identified as enabled, disabled, test-only, read-only, or not yet available.
- [ ] Network, asset, signature, transaction, payment, and gas wording is accurate.
- [ ] Current warnings and disclaimers match the implementation.
- [ ] Required acknowledgement is page- and notice-version-specific.
- [ ] The acknowledgement is not treated as wallet authentication, transaction approval, or Terms/Privacy consent.
- [ ] Missing or stale status configuration fails safely.

See [Page Readiness and Acknowledgement Notice Requirements](../../PAGE-READINESS-AND-ACKNOWLEDGEMENT-NOTICE-REQUIREMENTS.md).

## 9. External benchmark record (optional)

| Tool / version | Date | Tested URL or artifact | Commit/build | Configuration | Raw result | Limitations |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

Confirm that the selected tool path is genuinely free, has no payment-method or paid-tier requirement for the intended use, and is appropriate for the data being submitted. Record automated results as diagnostics, not certification or overall proof of quality.

## 10. Re-test and regression

- Original finding(s) addressed:
- Exact change and changed paths:
- Candidate commit:
- Original failing verification repeated:
- Relevant regression checks:
- New findings introduced:
- Evidence and result:
- Remaining BLOCKED or unverified criteria:

A finding closes only when the required re-test supports closure. A previous PASS does not remove the right or need to improve the feature later.

## 11. Feature qualification or development continuation decision

**Current decision:** Continue development / Continue with restrictions / Ready for feature qualification / Qualified for the stated release scope / Do not expose or activate / Blocked

**Requirements that must pass before the intended public exposure:**

**Requirements still in development:**

**Open findings and accepted limitations:**

**Why the current decision aligns with AstroCrown's intent and the evidence:**

**Who authorized any residual risk or exception, and under what scope:**

## 12. Closure and continuity checkpoint

- Completed work:
- Verified checks and evidence:
- Failed checks:
- BLOCKED checks and exact reason:
- Deferred improvements and justification:
- Alternatives examined:
- Remaining risks:
- Exact repository / branch / commit:
- Next concrete action:
- Conditions for closure or promotion:

Do not claim that an unfinished feature is complete. Do not claim that a completed feature makes the entire website ready for official launch.
