# Page Readiness and Acknowledgement Notice Requirements

**Document ID:** ACW-PAGE-STATUS-001  
**Status:** INTERNAL DEVELOPMENT REQUIREMENTS — proposed for review  
**Applies to:** Every AstroCrown page or route presented to visitors, including account, Genesis, informational, read-only, pre-launch, test-only, and under-development pages.  
**Implementation status:** This document specifies requirements; it does not itself mean that a runtime notice component has been implemented or qualified.

## 1. Purpose

AstroCrown may operate selected services before ACROWN Launch Day while other pages, capabilities, or on-chain functions remain under development, read-only, disabled, test-only, or launch-gated.

The website must communicate those differences accurately. A single site-wide warning must not incorrectly describe every page or operation.

Each page must present a temporary, page-specific status and disclosure notice before the visitor accesses the page content or its gated functions. The visitor must actively acknowledge the notice using an initially unchecked checkbox. The notice must accurately describe the environment, the page's readiness, the launch relationship, and the availability of the actions on that page.

The acknowledgement is a communication and access-flow control. It is not a substitute for security controls, wallet authentication, transaction confirmation, legal review, or separate consent requirements.

## 2. Keep four status dimensions separate

A page must not compress different facts into one ambiguous word such as LIVE, TEST, or PRE-LAUNCH. Maintain these dimensions independently.

### 2.1 Hosting environment

Identify where the current page is running:

- **DEVELOPMENT** — a development build or development environment.
- **STAGING** — a hosted, non-production candidate environment.
- **PRODUCTION** — the production environment intended for public service.

A page being hosted or reachable does not mean all of its functionality is operational. A label such as LIVE · STAGING may only mean that the candidate is hosted and reachable in staging; its surrounding text must make that limited meaning explicit.

### 2.2 Page or service readiness

Identify the condition of the page or service in the stated environment:

- **OPERATIONAL** — available for the exact functions identified in the notice.
- **READ-ONLY** — information can be viewed, but the notice identifies which changes or actions are unavailable.
- **UNDER DEVELOPMENT** — implementation or qualification is incomplete; access must be restricted to explicitly approved preview, demonstration, or read-only behavior.
- **TEST-ONLY** — the stated functionality is restricted to controlled testing and must not be represented as a live public service.
- **TEMPORARILY UNAVAILABLE** — a previously available function is suspended; explain the affected scope without implying that unrelated services are unavailable.

Do not use OPERATIONAL as a claim that every planned feature on the page is complete.

### 2.3 Relationship to ACROWN Launch Day

Identify the launch dependency independently of hosting and service readiness:

- **AVAILABLE BEFORE LAUNCH** — the exact stated service or function is intended to operate before ACROWN Launch Day.
- **PRE-LAUNCH INFORMATION ONLY** — information is available before launch, but the relevant operational function is not yet enabled.
- **LAUNCH-GATED** — the stated function cannot be used until the launch condition is satisfied.
- **POST-LAUNCH ONLY** — the function is intended to become available only after launch.
- **NOT APPLICABLE** — the feature has no ACROWN Launch Day dependency; record why.

A page can contain more than one function with different launch relationships. Record the relationship per function when necessary.

### 2.4 Individual action availability

For each material action, state whether it is:

- **ENABLED** — available in the current environment and under the stated conditions.
- **DISABLED** — deliberately unavailable.
- **TEST-ONLY** — available solely for an identified test purpose and environment.
- **READ-ONLY** — viewing is allowed but the action cannot change data or move assets.
- **NOT YET AVAILABLE** — planned or expected, but not currently usable.

The notice must not imply that a disabled or future action is available merely because its button or description appears on the page. Disabled actions must also be disabled in the actual application and enforced server-side where applicable.

## 3. Required notice content

Every page notice must be concise, specific, readable, and based on an approved source of truth. Include the following where relevant:

1. Page or service name.
2. Hosting environment and its meaning.
3. Current page/service readiness.
4. Relationship to ACROWN Launch Day.
5. What the visitor can currently do.
6. What is disabled, restricted, read-only, test-only, or not yet available.
7. Applicable network and asset details for blockchain-related functions.
8. Whether a wallet interaction is an off-chain message signature or an on-chain transaction.
9. Material warnings, risks, limitations, and disclaimers.
10. Effective date and notice version.
11. Links to relevant current policies, technical explanations, or further disclosures.

Do not show empty, irrelevant warnings simply to fill the notice. Explain the conditions that actually apply to the page and its available actions. Keep important warnings visible rather than burying them behind a generic disclaimer link.

### 3.1 Network and wallet wording

A blanket **TEST NETWORKS ONLY** warning must not be applied to the entire website when different pages have different network and action states.

For example, wallet account authentication may use a mainnet address but request only an off-chain message signature. That action is not an on-chain transaction. The notice should state, where accurate, that the signature:

- proves control of the selected wallet address for account authentication;
- does not submit a blockchain transaction;
- does not transfer assets or create a token allowance;
- does not authorize spending;
- does not require gas.

A feature that actually performs test-network transactions must identify the applicable test network and clearly prohibit treating those test transactions as production activity. Never label a mainnet transaction as a test solely because the surrounding website is staging.

### 3.2 Examples of distinct page conditions

These examples illustrate how the dimensions can differ; they are not a declaration that a particular page has passed qualification.

**Account registration and sign-in:** The service may be intended to operate before ACROWN Launch Day. The deployment environment could still be STAGING. If the wallet action is an off-chain authentication signature, explain that it is not a transaction, does not require gas, and does not authorize spending. Do not describe the whole account service as test-network-only merely because other AstroCrown functions are still being tested.

**ACROWN Genesis Programme:** The programme may provide pre-launch information and separately qualified account-bound profile functions while payment acceptance remains disabled. The notice must explicitly state that Genesis payment acceptance is disabled and that no ACROWN purchases are available before launch. Do not imply that a visible payment-related description or future capability is currently enabled.

**Test-only transaction demonstration:** The notice identifies the test network, test assets, permitted test actions, and the fact that test assets do not represent production payment or entitlement.

**Under-development page:** Access is limited to the explicitly approved preview or read-only scope. A warning checkbox must not be used to expose an unfinished or unsafe transaction, account, or administrative control.

## 4. Acknowledgement interaction

The visitor must acknowledge the current notice before the page's protected content or functions become accessible.

Requirements:

1. Present the notice when the visitor first enters that page in the current browser session, before the page's gated content or actions can be used.
2. The checkbox must be unchecked by default.
3. Use a clear statement such as: **I have read and understood the current status, warnings, and applicable disclosures for this page.**
4. Keep the continue/acknowledge action disabled until the checkbox is selected.
5. Provide a clear way to leave the page or return to a safe location without acknowledging.
6. Do not allow clicking the backdrop, pressing Escape, browser focus changes, or another hidden path to bypass the acknowledgement. Escape may close the dialog only by taking the visitor out of the gated page or returning to the same blocked state.
7. Scope acknowledgement to the specific page identifier and notice version. Acknowledging one page must not acknowledge every page.
8. Re-present the notice after a material change to the page's readiness, available actions, network, warning, disclaimer, or other acknowledged content. Increase the notice version when such a change requires renewed acknowledgement.
9. Do not require a wallet connection, wallet signature, payment, or personal information merely to acknowledge a page notice.
10. Keep the acknowledgement record minimal. The default design should use session-scoped state. Any longer retention or server-side record must have a documented purpose, privacy review, and retention rule.

The acknowledgement records that the visitor activated the control. It does not prove that the visitor understood the text, and it must not be described as a legally binding signature unless that separate legal and technical basis has been established.

### 4.1 Do not bundle unrelated consents

The page-notice acknowledgement must remain distinct from:

- Terms of Use acceptance;
- Privacy Policy acceptance;
- wallet-loss and account-recovery acknowledgement during account creation;
- marketing or optional communications consent;
- wallet message signing;
- transaction, token-approval, payment, or spending authorization.

Do not use one checkbox to combine these independent purposes. The page notice cannot replace the two separate mandatory account-creation acknowledgements required by the wallet-only account specification.

## 5. Access control and enforcement

The notice is a user communication and navigation gate, not a security boundary by itself.

- Enforce permissions, payment flags, account ownership, launch restrictions, and disabled operations in the application and server, not only by hiding buttons or displaying a notice.
- An acknowledgement must not enable a function whose backend or programme state is disabled.
- An under-development or test-only label must be accompanied by actual restrictions that prevent unauthorized or unintended use.
- Do not rely on a disclaimer to excuse an unsafe or misleading interaction.
- If the approved notice configuration is missing, stale, contradictory, or cannot be loaded, do not silently display a reassuring status or enable the affected restricted function. Show a safe unavailable state and preserve the reason for investigation.

## 6. Page notice source-of-truth record

Each page should have one reviewable configuration or record containing, at minimum:

| Field | Purpose |
|---|---|
| Page identifier | Stable route or page ID |
| Environment | DEVELOPMENT, STAGING, or PRODUCTION |
| Service readiness | Current page/service state |
| Launch relationship | Pre-launch, launch-gated, post-launch, or not applicable |
| Action capabilities | Availability state for each material action |
| Notice version | Version acknowledged by the visitor |
| Effective date | Date the notice takes effect |
| Last verified | Date and evidence for checking the stated status |
| Source of truth | Approved specification, feature flag, or operational record |
| Available functions | What the visitor can currently do |
| Restricted functions | What is disabled, limited, read-only, test-only, or unavailable |
| Network/action details | Chain, asset, signature/transaction distinction, where relevant |
| Disclosures | Current page-specific warnings and disclaimers |
| Audience | Public, preview, test participant, or another explicitly defined group |

The notice must be derived from an approved page configuration and verified service state, not guessed from the URL, hostname, visible buttons, or a generic site-wide banner. Record the deployment/build version when it affects the meaning of the status.

## 7. Accessibility and visual-quality requirements

The notice is a critical shared interface component and must receive its own development audit and release qualification.

Assess it against WCAG 2.2 Level AA where applicable, including:

- programmatic dialog name, role, description, and state;
- correct focus placement when opened, containment while modal, and focus restoration when closed or the visitor leaves;
- full keyboard operation and visible focus;
- screen-reader announcement of the heading, status, checkbox, and actions;
- understandable reading order and plain-language content;
- sufficient text and non-text contrast;
- responsive layout at narrow viewport widths and high zoom;
- no clipped text or inaccessible controls;
- sufficiently large and separated checkbox and button targets;
- no reliance on color alone to communicate readiness or risk;
- clear status wording that does not depend on animation, sound, or hover.

Use WCAG 2.2 Success Criterion 2.5.8 as the minimum pointer-target reference: 24 by 24 CSS pixels, subject to the criterion's stated exceptions. Prefer larger touch targets where practical. Also assess text contrast under 1.4.3 and relevant non-text contrast under 1.4.11.

The checkbox label must itself be clickable, the control must be operable by keyboard, and the selected state must be visually and programmatically clear. The visitor must be able to read the full notice without horizontal scrolling or losing access to the required acknowledgement control.

References:
- https://www.w3.org/TR/WCAG22/
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast

## 8. Review, versioning, and change control

Review the notice whenever any of the following changes:

- deployment environment or public availability;
- page/service readiness;
- launch relationship or launch condition;
- enabled, disabled, read-only, or test-only functions;
- chain, token, treasury, transaction, signature, or payment behavior;
- important warnings, disclaimers, policies, or user obligations;
- page audience or access restrictions.

The page owner must verify the notice against implementation, backend configuration, current project specifications, and relevant deployment evidence. The person or process authoring a notice must not claim a function is available solely because the UI contains a button or because a deployment succeeded.

Preserve previous versions and their evidence. Material changes require a new notice version and renewed acknowledgement. A minor typographical correction that does not change meaning may be recorded without forcing re-acknowledgement, provided the project can demonstrate that the meaning was unchanged.

## 9. Page notice development and release checklist

Before implementation:
- [ ] Identify the page, intended audience, and exact functions covered.
- [ ] Establish the environment, service readiness, launch relationship, and action state separately.
- [ ] Identify source-of-truth evidence for every public status claim.
- [ ] Identify applicable network, signature, transaction, payment, privacy, and safety disclosures.
- [ ] Define the acknowledgement scope and notice-version behavior.
- [ ] Record accessibility, responsive, and content acceptance criteria.

During development:
- [ ] Review notice wording before the page is complete.
- [ ] Test the modal, checkbox, continue action, and leave action with pointer and keyboard.
- [ ] Test narrow screens, zoom, contrast, screen-reader output, and focus behavior.
- [ ] Test changed, missing, stale, and contradictory notice configuration.
- [ ] Verify the notice does not unlock disabled functions or bypass server-side controls.

Before public release:
- [ ] Confirm the exact candidate version and deployment environment.
- [ ] Confirm every stated capability against actual implementation and server state.
- [ ] Verify all material disclosures and linked policy versions.
- [ ] Verify that each page has the correct notice and cannot inherit an inaccurate site-wide warning.
- [ ] Complete relevant accessibility, security, functional, responsive, and regression tests.
- [ ] Record evidence and unresolved findings; do not turn BLOCKED into PASS.

## 10. Boundaries

This document does not itself implement the notice, approve legal text, enable any pre-launch service, enable Genesis payment acceptance, authorize an ACROWN purchase, or change deployment settings.

All runtime changes must be made in the appropriate development area, separately reviewed, tested, and qualified against these requirements before promotion.
