# AstroCrown Web Development & Audit Convention

## 1. Purpose

This convention defines the development and verification method for AstroCrown Web.

It is intended to keep implementation, testing, security verification, evidence, findings, remediation, and re-testing traceable to recognized external standards rather than to an ad-hoc project checklist.

Audits serve two complementary purposes: formative guidance throughout requirements, design, and implementation; and evidence-based qualification when a feature or the website is ready for its intended release. Development reviews are not expected to show every criterion as PASS while work is incomplete. They must expose gaps early, record them honestly, and guide proportionate improvement without weakening the release requirements that apply to user exposure.

This convention applies to development work performed inside `development/`.

The regular website at the repository root is not modified by this convention unless and until a verified development result is intentionally promoted.

## 2. External Reference Standards

### 2.1 Secure development

Primary reference:

- NIST SP 800-218, Secure Software Development Framework (SSDF) Version 1.1.

Use SSDF as the development-process reference for secure development practices, risk reduction, vulnerability prevention, and recurrence prevention.

Reference:
https://csrc.nist.gov/pubs/sp/800/218/final

### 2.2 Web application security verification

Primary reference:

- OWASP Application Security Verification Standard (ASVS) Version 5.0.0.

Use the stable ASVS release as the principal application-security verification reference for the web application.

ASVS requirement references must include the version, using the form:

`v5.0.0-<chapter>.<section>.<requirement>`

Example:

`v5.0.0-1.2.5`

Do not use an unversioned ASVS identifier when recording an audit result.

Reference:
https://owasp.org/projects/asvs

### 2.3 Software product quality

Quality reference:

- ISO/IEC 25010:2023, Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Product quality model.

Use this as the reference model for software/product quality characteristics where applicable.

Reference:
https://committee.iso.org/standard/78176.html

ISO/IEC 25010 is a reference model, not a claim of ISO certification.

## 3. Methodology

Development follows this traceable sequence:

Requirement
→ Design / decision
→ Implementation
→ Automated verification
→ Manual verification
→ Security verification
→ Quality verification
→ Evidence
→ Finding or pass
→ Remediation
→ Re-test
→ Promotion

A verification result must not be considered closed merely because code was changed.

A finding is closed only after the applicable verification has been repeated and the result supports closure.

## 4. Requirement Traceability

Each auditable requirement or project requirement should be traceable to:

- requirement identifier or project requirement;
- external standard reference, when applicable;
- affected file/component;
- verification method;
- evidence;
- result;
- finding identifier, if applicable;
- remediation;
- re-test result.

Where no external standard directly applies, identify the criterion as a project-specific requirement rather than presenting it as an external standard requirement.

## 5. Verification Methods

Use the least complex verification method that provides sufficient evidence.

Possible methods include:

- static inspection;
- automated test;
- HTML/CSS/JavaScript validation;
- browser functional testing;
- responsive-layout testing;
- accessibility testing;
- security testing;
- dependency/component analysis;
- manual inspection;
- negative testing;
- regression testing;
- reproducibility testing.

No single automated tool is considered sufficient to establish overall correctness or security.

Automated findings require interpretation and, where appropriate, manual confirmation.

## 6. Evidence Convention

Every significant verification should produce or reference evidence sufficient for another person to understand what was tested and what was observed.

Evidence may include:

- test output;
- command/tool result;
- browser observation;
- captured page state;
- source-code reference;
- repository commit;
- reproducible test procedure;
- relevant log;
- before/after comparison.

Evidence must identify the version or commit against which it was produced whenever that distinction matters.

Do not claim that a test was performed when no evidence or reproducible basis exists.

## 7. Result States

Use only these primary verification states:

- PASS — the applicable criterion was tested and the evidence supports the requirement.
- FAIL — the criterion was tested and the evidence demonstrates that the requirement is not satisfied.
- N/A — the criterion genuinely does not apply; record the reason.
- BLOCKED — the criterion could not be tested because a required dependency, environment, capability, or evidence source was unavailable.

Do not convert BLOCKED into PASS.

Do not silently omit an applicable requirement.

## 8. Findings

A finding should contain, at minimum:

- Finding ID
- affected component/file
- criterion or reference
- observed condition
- expected condition
- evidence
- reproduction method
- impact/risk description
- status

Severity must be based on documented impact and evidence rather than on intuition or appearance.

If a severity model is needed, its definition must be recorded before it is used to classify findings.

## 9. Remediation and Re-test

A remediation should identify:

- the finding being addressed;
- the change made;
- affected files/components;
- the verification required after the change.

After remediation:

1. repeat the original failing verification;
2. verify that the failure is resolved;
3. perform relevant regression checks;
4. record the new evidence;
5. close the finding only when the evidence supports closure.

A fix that creates a new failure remains unresolved.

## 10. Change Discipline

Development should minimize unnecessary code and structure.

Before adding code, determine whether the required behavior can be achieved with existing code or a simpler implementation.

Avoid:

- duplicate mechanisms;
- redundant event listeners;
- unnecessary dependencies;
- speculative abstractions;
- compatibility code without a demonstrated requirement;
- temporary fixes that become permanent without review;
- development artifacts outside `development/`.

Every added mechanism should have an identifiable purpose.

## 11. Technology and Implementation Candidate Evaluation

When multiple technologies, libraries, implementation approaches, or code candidates are considered, evaluate them using evidence-based verification rather than numerical scoring.

Use only these result states:

- PASS — the candidate satisfies the applicable criterion and the evidence supports that conclusion.
- FAIL — the candidate was tested and does not satisfy the applicable criterion.
- N/A — the criterion genuinely does not apply; record the reason.
- BLOCKED — the criterion could not be verified because required evidence, capability, or environment was unavailable.

Do not use:

- point scores;
- weighted averages;
- compensating scores;
- percentage-based acceptance;
- rankings or tiers as substitutes for requirement verification.

Mandatory criteria are eligibility gates. A candidate with a mandatory FAIL is not eligible for implementation. A mandatory BLOCKED result prevents a final acceptance decision until the missing evidence is obtained or the criterion is otherwise resolved. N/A requires a recorded justification.

Candidate evaluation follows:

Requirement
→ Candidate
→ Test
→ Evidence
→ PASS / FAIL / BLOCKED / N/A
→ Eligibility decision
→ Implementation
→ Re-test

Where several candidates satisfy all mandatory requirements, the decision should be based on the documented project requirements and evidence, including simplicity, maintainability, security, performance, compatibility, and unnecessary complexity where applicable. The purpose is to identify a candidate that satisfies the requirements with the least unnecessary mechanism, not to manufacture a numerical measure of quality.

Candidate evaluations should use the template in development/audit/templates/CANDIDATE-EVALUATION.md.

## 12. Development / Regular Website Boundary

Development work belongs under:

`development/`

The regular website remains at repository root.

Development files must not be treated as production/public website files merely because they work locally.

Promotion from development to the regular website is a separate controlled action and requires verification against the applicable criteria before promotion.

## 13. Audit Record Convention

When an audit record is created, use the following minimum structure. For feature work, use [FEATURE-DEVELOPMENT-AUDIT.md](audit/templates/FEATURE-DEVELOPMENT-AUDIT.md) as the working template and tailor it to the scope and risk. For page-level availability and acknowledgement disclosures, also apply [PAGE-READINESS-AND-ACKNOWLEDGEMENT-NOTICE-REQUIREMENTS.md](PAGE-READINESS-AND-ACKNOWLEDGEMENT-NOTICE-REQUIREMENTS.md).

### Scope

What is being examined?

### Criteria

Which project requirements and external references apply?

### Method

How was each criterion verified?

### Evidence

What demonstrates the observed result?

### Result

PASS / FAIL / N/A / BLOCKED

### Findings

What conditions require remediation?

### Remediation

What was changed?

### Re-test

What was tested after remediation and what was the result?

### Closure

Why is the finding considered closed, or why does it remain open?

## 14. Reference Version Policy

Use stable, explicitly identified versions for audit baselines.

Current baseline:

- NIST SSDF: SP 800-218, Version 1.1
- OWASP ASVS: Version 5.0.0
- ISO/IEC 25010:2023

If a reference standard changes, do not silently replace the baseline.

Record the new version and determine whether existing verification records need re-evaluation.

## 15. Important Limitations

Using these references does not constitute certification or accreditation.

AstroCrown Web must not claim:

- NIST certification;
- OWASP certification;
- ISO certification;

merely because these references are used.

The project may state that its development and verification process uses the identified standards as reference criteria when that statement is accurate.

## 16. Cross-Repository Engineering Quality Gate

The controls in this section and Section 17 are the minimum shared baseline for cross-repository work that explicitly adopts this convention, including AstroCrown, NOVA, and related project repositories. A target repository's stricter rules take precedence. This extension does not authorize changes to a target repository or bypass that repository's merge, security, deployment, or approval requirements.

Every non-trivial change must have observable acceptance criteria and use the least complex verification that actually proves them. The following are separate evidence classes and must not be conflated:

- **Static/source verification:** syntax, types, schema, YAML/workflow validity, linting, or code review.
- **Unit verification:** deterministic logic under controlled test inputs.
- **Contract verification:** request/response/configuration behavior against documented contracts and representative positive/negative fixtures.
- **Integration verification:** real interaction with the external dependency, service, model, browser, or runtime.
- **Promotion verification:** exact candidate commit and required CI gates have passed before merge/deployment/activation.

A passing unit test does not prove live-provider compatibility. An HTTP 2xx does not prove application-level correctness. A code change does not close a finding. Record which evidence class was run and which remains BLOCKED.

For AI-generated or AI-assisted changes, generated code is an untrusted candidate until the exact diff has been inspected, the acceptance criteria have been tested, and relevant regressions have passed. The model that generated the code is not independent validation of that code.

### Change acceptance checklist

Before implementation:

1. State the intended outcome, scope, preservation constraints, risks, and measurable acceptance criteria.
2. Inspect existing code, tests, project conventions, dependencies, workflows, and prior findings before creating a parallel mechanism.
3. For external behavior, establish the actual source-of-truth contract before coding (Section 17).
4. Identify the minimum tests and required evidence; distinguish offline tests from any live test.

Before promotion:

1. Inspect the complete diff, including tests, workflow triggers/permissions, logging, dependency changes, and documentation claims.
2. Run all required checks against the exact candidate commit, not a preceding commit.
3. Ensure the relevant CI workflow actually triggers for each changed source/config/workflow file.
4. Require the target repository's established review and main-branch gate. Do not assume the gate exists merely because a workflow file exists.
5. Record remaining failures, unknowns, and blockers. Do not promote an unresolved candidate by changing the test to match the implementation.

A trivial documentation correction may require only review and link/format checking. A provider/model contract change requires documented capability evidence and appropriately separated offline and integration tests. Apply proportionate gates rather than requiring a full production test for every low-risk change.

## 17. External API, SDK, Platform, and AI-Model Contract Gate

Before implementing or changing an API, service, library, model, SDK, workflow integration, GPU runtime, or externally controlled interface, create or update a small contract record in the change plan or audit record. At minimum it must identify:

The NOVA-owned proposal for universal root-cause enforcement and cross-user safe knowledge reuse is tracked in [NOVA PR #85](https://github.com/ACROWN-System/NOVA/pull/85). Until that design is implemented and wired into every supported entry point, it is a proposal—not an active universal enforcement guarantee.

- provider/platform and exact endpoint or API/version;
- exact library/SDK and version, when used;
- exact model or capability identifier, when relevant;
- authentication and required configuration names (never secret values);
- request fields, supported constraints and documented response semantics;
- the specific capability required by the application (for example JSON Mode, strict JSON Schema, tool calls, vision, structured output, or token-budget semantics);
- the authoritative source URL(s), date checked, and any conflicts or missing evidence;
- cost, quota, no-payment-method, licence, and other project eligibility constraints where relevant.

### Source hierarchy

Prefer current official API documentation, provider-maintained SDK documentation/examples, official model capability lists, and official changelogs. Inspect established community implementations only as secondary evidence or a source of hypotheses; confirm important behavior with authoritative documentation and tests. A package being popular or “OpenAI-compatible” does not establish support for every parameter or model capability.

Prefer an official or widely maintained SDK/client when it accurately supports the target endpoint and fits the project's dependency, licensing, and resource constraints. If direct HTTP is the simpler or safer choice, record the reason and validate the exact documented contract. This rule does not require adding a dependency merely to avoid the standard library.

### Model- and feature-specific capability gate

Capabilities belong to a specific model/provider/API combination, not to a model family or an endpoint in general. Do not infer that a model supports JSON Mode or strict schema output because it can return ordinary text or accepts a chat-completions request.

When a required capability is absent from the provider's current supported list or remains unverified, classify the model/task pairing as BLOCKED or CANDIDATE. Do not label it compatible, healthy, or production-ready until evidence satisfies the actual acceptance criterion. If ordinary text is acceptable, define and test that different contract explicitly; do not silently weaken a stricter requirement to make a test pass.

### Shared implementation and test gate

- Reuse the production adapter/request-contract module for smoke and integration testing wherever practical. Do not maintain a separate inline implementation of the same API contract without a documented reason.
- Keep unit tests deterministic and offline; include malformed/missing response fields and relevant error paths.
- Use response fixtures based on official examples and sanitized observed behavior. An invented “ideal” response fixture tests application logic only; it is not evidence that the external service behaves that way.
- Run a controlled live integration test only where authorized and safe. Never expose production secrets to untrusted pull-request code or print raw credentials/model inputs/outputs by default.
- Record HTTP transport status separately from response-shape validity, application-level validity, model capability, entitlement, and quota. These are different dimensions.
- For a failed experiment, change one material variable at a time where practical. Each repeat run must answer a new, stated question. Inspect the prior evidence first; if the next run cannot distinguish the hypotheses, research or classify the matter UNKNOWN/BLOCKED instead of asking for another speculative retry.

### CI, branch, and release gate

Workflow/configuration changes are code changes. CI path filters must cover relevant workflow/configuration files or use a broader reliable trigger. A workflow that only runs after a commit is not a merge gate by itself. For important repositories, configure and verify PR-required main-branch changes and the correct required status checks. When repository settings cannot be inspected, record the configuration as BLOCKED and do not claim it is enforced.

Live external integration tests may need different secret and permission treatment from ordinary PR tests. Do not execute arbitrary/untrusted candidate code with production credentials merely to obtain a live result. Use a reviewed trusted workflow, least-privilege secrets and a protected environment; otherwise document the limitation and retain an explicit integration/promotion gate.

## 18. Core Rule

The audit system exists to establish evidence, not reassurance.

A result must follow the evidence.

If evidence demonstrates a failure, record the failure.

If evidence is insufficient, record BLOCKED rather than assuming success.

If a requirement does not apply, record N/A with its reason.

If a change is made to resolve a failure, re-test it.

## 19. Persistent Investigation, Alternative Paths, and Continuity

The objective is to exhaust plausible, material investigation paths within the stated scope and constraints—not to stop after the first convenient explanation, successful automated check, unavailable tool, or initial risk label. Persistence means controlled progress supported by evidence, not blind repetition or unbounded experimentation.

### Investigation setup and candidate coverage

Before substantive work, record or update an auditable work record containing:

- the intended outcome, scope, acceptance criteria, preservation boundaries, and current source commit/version;
- known facts, assumptions, unknowns, and competing explanations;
- plausible solution and verification paths, including materially different alternatives and negative/adversarial cases;
- evidence already available, what each item proves, and what it does not prove;
- each attempted action/test, its result, the evidence reference, and the hypotheses it supports or rules out;
- remaining paths, unresolved risks, exact blockers, and the next concrete action;
- the conditions that justify closure, promotion, escalation, or a finding that remains BLOCKED.

Inspect existing documentation, implementation, test fixtures, issues, prior attempts, failures, dependencies, workflows, deployment records, and backups where relevant before repeating work or creating a parallel mechanism. Preserve contradictory evidence rather than forcing premature agreement. Do not discard an approach solely because its first description appears impossible, unlawful, unethical, unsafe, or misaligned; establish the actual facts, context, authority, jurisdiction where relevant, and applicable constraints before classifying it.

Enumerate material alternatives before selecting a candidate. The record must explain why an alternative was selected, rejected, deferred, or left blocked. It is not necessary to test every imaginable variation: pursue all plausible paths that could materially change the decision, and state any residual uncertainty rather than claiming exhaustive certainty without evidence.

### Hypothesis-driven attempts and tool failure

Every substantive retry should answer a stated question or test a changed hypothesis. Review prior outcomes first; avoid repeated attempts that cannot distinguish competing explanations.

When one tool, endpoint, environment, browser, credential, dependency, or evidence source is unavailable:

1. record the precise failure and what it does—and does not—establish;
2. check whether a materially different authorized route is available;
3. where relevant, use independent evidence such as official documentation, repository/API records, workflow logs and artifacts, a local build, deterministic tests, source inspection, or another supported interface;
4. distinguish a verified failure from an inability to observe or test it;
5. continue through the remaining useful routes, or record the specific unmet prerequisite and classify the affected verification as BLOCKED.

One failed access method is not proof that the target system is unavailable. Source inspection, static checks, CI success, artifact presence, successful deployment, live integration, and rendered browser behavior are different evidence classes. Never substitute one for another or claim an observation that was not made. If the exact live behavior cannot be observed, state that limitation, triangulate using available evidence, and preserve the unverified criterion for follow-up.

### Risk, legality, ethics, and alignment evaluation

Treat risk labels as questions to investigate, not as substitutes for factual analysis. Where a path raises legal, ethical, privacy, security, policy, or alignment concerns, separate:

- what is known and which facts remain uncertain;
- the potential benefit, harm, affected parties, and plausible misuse;
- applicable authority, consent, jurisdiction, contractual terms, and current rules where relevant;
- whether the path can be researched, modeled, simulated, or tested in an owned and authorized environment;
- which actions must not be performed, why, and which defensive or compliant adaptations preserve useful insight.

Do not conduct unauthorized access, harmful actions, deception, or prohibited execution merely to resolve a question. When live execution is not appropriate, continue with safe evidence gathering, threat modeling, controlled simulation, non-destructive testing, and analysis of defensive lessons. A concern that prevents one execution path must not automatically discard the underlying defensive objective or other compliant solutions. Record the boundary and continue on the safe paths.

Legal conclusions that depend on facts, jurisdiction, or changing rules require current authoritative research and appropriate qualification; do not declare something lawful or unlawful from surface resemblance alone. Likewise, an ethical or alignment judgment must identify the relevant stakeholders, values, consequences, and constraints rather than relying on a label alone.

### Interruption and resume checkpoint

Before ending a substantive work block, encountering a tool/session failure, or handing work to another person or process, update the durable work record with:

- the exact repository, branch, commit, changed paths, and review/deployment state;
- completed checks and their evidence, including failures and negative results;
- work not yet done and why it remains undone;
- all material alternatives already considered, the outcome of each, and those still open;
- current blockers and safe/authorized routes that remain available;
- the single clearest next action, with its required inputs and expected evidence.

Store this record in the repository's established development/audit location or another durable project-controlled record—not only in transient conversation text. On resumption, read the checkpoint and revalidate the current repository/branch/deployment state before acting, because the remote state may have changed. Resume from the last verified point; do not silently restart, repeat completed work, or assume a prior result remains current.

A durable checkpoint enables reliable resumption when work is interrupted; it does not imply that background work continues or that an ended session can restart itself without a new invocation.

### Completion and continuation rule

Continue while a plausible, material, safe and authorized route remains untested, or while obtainable evidence could change the decision. Stop an individual route only when evidence rules it out, its prerequisite is genuinely unavailable, its cost/risk is disproportionate to its decision value, or it crosses a clear execution boundary; document which reason applies and continue with other routes where possible.

A work item is complete only when its acceptance criteria have been tested to the level they require, material alternatives and risks have been evaluated, regressions have been considered, and the durable record states what remains unverified. If any material criterion remains unresolved, retain it as open/BLOCKED and name the next viable action. Persistence must not be confused with declaring success without evidence.


## 20. Execution-Environment Selection and Cloud-First Operations

This section records and operationalizes the established project direction for this workstream: use GitHub-hosted and other approved remote development environments by default; treat the owner's local workstation as an exception, not as the assumed build, test, or deployment host. This is not a new preference inferred by an assistant. It preserves the existing owner direction and makes its application explicit.

### Mandatory pre-action environment check

Before asking the owner to install software, run terminal commands, clone a repository, edit local files, or troubleshoot a workstation, the work plan must first identify the intended execution location for each material operation:

- connected repository/app tools;
- GitHub-hosted Actions or another existing hosted development runner;
- approved cloud development environment;
- remote provider dashboard/API;
- owner-local workstation.

Inspect existing repository workflows, scripts, remote environments, connected tools, and prior evidence before selecting a local path. A local script or a local-first README section is an implementation detail to review, not proof that the owner must run it locally.

For AstroCrown/NOVA work covered by the established cloud-first direction, GitHub-hosted or other approved remote execution is the default for repository inspection, builds, dependency installation, tests, static checks, browser automation where supported, and deployment preparation. Existing hosted workflows should be reused before creating a new workflow. A missing hosted capability should be evaluated as an implementation gap; it must not automatically be transferred to the owner's workstation.

### Local execution exception

Request owner-local execution only when a specific requirement cannot be satisfied through available remote tools or hosted runners, for example:

- physical authenticator, hardware key, wallet or device-specific behavior that cannot be represented by a supported virtual test;
- browser, operating-system, local network, peripheral or accessibility behavior that genuinely depends on the owner's device;
- a private file, local-only environment or credential that cannot safely be made available to a hosted runner;
- a demonstrated provider/tool limitation for which no materially different authorized remote route exists.

Before requesting local execution, record:
1. the exact operation that must be local;
2. why current connected tools and hosted workflows cannot perform it;
3. the smallest local action required;
4. what it will change and what it will not change;
5. the expected output/evidence;
6. how to stop and recover safely.

Do not ask the owner to install a runtime, package manager, CLI, browser or other development tool merely because an existing script assumes it. Prefer adapting the script/workflow to the approved hosted runner when safe and proportionate.

### Failure and recurrence control

If a local setup step fails, do not continue with a chain of speculative installation, PATH, policy or machine-configuration changes. Stop, preserve the exact error, inspect prior attempts, and re-evaluate hosted alternatives before another local attempt. Never weaken OS security settings merely to make a convenience path work.

Every substantive work plan must record the selected execution location and the reason. Any departure from the established cloud-first direction must be explicitly marked as a justified exception and remain open for owner confirmation where it increases owner effort, changes the machine, exposes credentials or creates persistent state.

### Credentials and hosted execution

Remote execution does not relax security boundaries. Use least-privilege credentials only in protected hosted environments; do not expose secrets to untrusted pull-request code, dependency installation, build steps, logs, artifacts or generated source. Separate ordinary CI from manually authorized external deployment. A hosted workflow is not a deployment authorization, and a passing local/hosted test is not live-provider or production evidence.

### Acceptance and audit

A work item that required avoidable owner-local setup while an adequate authorized hosted route existed must be recorded as a process deviation. Its prevention requires both:
- a documented pre-action environment-selection rule; and
- a reproducible workflow/check or review gate where the behavior can be tested automatically.

Where assistant/tool execution cannot yet be governed by a deterministic NOVA control, state that limitation. Do not describe a prompt, memory or documentation rule as universal runtime enforcement.

## 21. Continuous Development Audits and Release Qualification

Auditing must begin early enough to influence the design, not only after implementation is complete. Apply checks at the stages where they can provide useful evidence: requirements, interaction and visual design, early implementation, integrated feature testing, and feature/release qualification.

### Formative development review

A formative review is intended to find weaknesses and guide improvement while work is in progress. It is not a declaration that the feature is complete, and it does not require every eventual release criterion to PASS before development may continue.

Examples:
- assess proposed click/touch target dimensions, spacing, focus treatment, contrast, typography, hierarchy, and responsive behavior while the layout is still being designed;
- review keyboard and screen-reader interaction before a shared component is copied across pages;
- check terminology, status wording, disclosures, and factual claims while content is being drafted;
- review security boundaries, permissions, data flows, and error handling before connecting a new service;
- run lightweight performance checks before assets and dependencies become widespread.

Record the work stage and the evidence actually available. A requirement that cannot sensibly be tested yet is not automatically a failure.

### Work-tracking states and verification outcomes are different

Use the following work-tracking states to describe development progress:

- **NOT REVIEWED** — no assessment has yet been performed.
- **IN DEVELOPMENT** — the relevant design or implementation is not yet complete enough for final verification.
- **IMPROVEMENT REQUIRED** — a review found a quality gap or opportunity that should be addressed; this does not automatically prohibit unrelated or safely isolated development.
- **VERIFIED** — the requirement was assessed for the identified scope and version, and the available evidence supports the recorded conclusion.
- **BLOCKED** — a required dependency, environment, authority, or evidence source is unavailable.
- **N/A** — the item genuinely does not apply, with a recorded reason.

These labels do not replace the verification outcome states in Section 7. When a test is performed, its result remains **PASS**, **FAIL**, **BLOCKED**, or **N/A**. Record both dimensions where useful.

Examples:
- A button whose final dimensions have not yet been implemented may be **IN DEVELOPMENT**; it is not a tested FAIL.
- A measured target that fails an applicable target-size criterion is a verification **FAIL** and an **IMPROVEMENT REQUIRED** finding.
- A browser test that cannot run because the required browser or device is unavailable is **BLOCKED**, not PASS.
- A criterion not yet examined is **NOT REVIEWED**, not N/A.

Do not use a development-progress label to conceal a tested failure, and do not label unfinished work as verified.

### Proportionate review and risk handling

Select checks according to the feature's purpose, user exposure, impact, and technical risk. An early wireframe can receive a visual/accessibility review without requiring a deployed browser integration test. A new wallet-signature or payment boundary requires deeper security and negative-path testing before user exposure.

A finding does not automatically stop all development. Continue safe, isolated work while recording and addressing findings. However, a credible unresolved issue involving unauthorized actions, asset loss, account compromise, material privacy exposure, serious accessibility barriers, or materially misleading safety/service disclosures must be treated as a potential release or activation blocker for the affected functionality. Restrict exposure until the risk is resolved or an explicitly authorized, evidence-based disposition exists. Do not use a disclaimer or acknowledgement checkbox as a substitute for fixing an unsafe control.

### Feature-level readiness and website-level readiness

A feature can be intentionally made operational before ACROWN Launch Day while other pages or functions remain pre-launch, read-only, test-only, or under development. Qualify each feature for the functions and audience it is actually intended to serve. Do not impose one blanket readiness or network status on the entire website.

The official website launch is a separate, broader qualification of the complete public experience, including shared components, page status disclosures, navigation, security, accessibility, performance, content and operational consistency.

A feature-level PASS does not mean the entire website is launch-ready. A site-wide development warning does not, by itself, mean every separately qualified pre-launch service must be disabled.

## 22. Continuous Improvement, Real Benefit, and Strategic Alignment

A previous PASS is evidence about the assessed scope, implementation, and version at that time. It is not a declaration of perfection, a permanent freeze, or a restriction on future improvement.

A proposed improvement should proceed when it offers a genuine, justifiable benefit and aligns with AstroCrown's approved purpose, principles, intended direction, and content strategy. Consider, as applicable:

- the problem, user need, operational weakness, or opportunity being addressed;
- who benefits and how the benefit can be observed or tested;
- alignment with the current project requirements, architecture, terminology, and strategic direction;
- the quality dimensions improved, such as security, reliability, usability, accessibility, clarity, accuracy, performance, maintainability, or operational simplicity;
- implementation and maintenance cost, dependencies, complexity, privacy implications, new failure modes, and regression risk;
- whether an existing mechanism can deliver the benefit with less code or fewer dependencies.

Do not change a feature merely to make it look new, follow a fashion, increase a score, or add complexity without a demonstrated need. The expected benefit may initially be a hypothesis, but identify it as such and define how it will be checked. Do not present an untested expectation as a proven outcome.

Do not use a numerical score, weighted average, or popularity ranking as a substitute for the documented decision. Scores generated by external tools may be retained as measurements, but they do not establish that a change is valuable, compliant, safe, or strategically appropriate.

Any previously verified feature may be improved when new evidence, user feedback, defects, requirements, or a better justified approach warrants it. Reassess the affected requirements, inspect the complete change, repeat relevant tests, and run regression checks. Preserve the prior evidence and decision history; do not erase the fact that the earlier version passed.

## 23. Zero-Budget External Benchmarking

External benchmarking is encouraged when it provides useful, reproducible evidence or public visibility without conflicting with AstroCrown's budget, privacy, licensing, or security constraints.

The default eligibility conditions are:

- no payment, paid plan, subscription, paid API, mandatory payment method, or trial that can convert to a charge;
- no deployment or infrastructure upgrade solely to obtain a score;
- no disclosure of secrets, private account data, unpublished material, sensitive URLs, or non-public staging content to a third-party assessment service;
- current terms, rate limits, data handling, and usage conditions are checked before use;
- local or repository-hosted tools are preferred when they provide adequate evidence.

Possible free assessment routes include locally run Lighthouse checks, the W3C Markup Validation Service, WAVE's free online checker or browser extensions, and applicable OpenSSF Scorecard checks. Some providers also offer paid APIs or enterprise products; use only the genuinely free route and do not assume every feature of a named tool is free.

For each external result, record the tool and version, date, exact public URL or tested artifact, repository commit/build, device/browser/configuration, test conditions, raw result, limitations, and whether the result is repeatable. Compare like with like and do not cherry-pick a favorable run.

Automated benchmark scores are diagnostic evidence, not certification and not proof of overall quality. Accessibility tools must be combined with appropriate manual evaluation. For web interfaces, use **WCAG 2.2 Level AA** as the principal accessibility target where applicable, recording criterion-level evidence and justified exceptions. In particular:
- WCAG 2.2 Success Criterion 2.5.8 defines a 24 by 24 CSS-pixel minimum pointer target with stated exceptions; the minimum is not a reason to avoid larger, more comfortable controls where practical.
- WCAG 2.2 Success Criterion 1.4.3 defines minimum text contrast requirements, including 4.5:1 for normal text and 3:1 for large-scale text.
- WCAG 2.2 Success Criterion 1.4.11 addresses non-text contrast for relevant user-interface components and graphical objects.

References:
- https://www.w3.org/TR/WCAG22/
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast
- https://wave.webaim.org/
- https://www.w3.org/WAI/test-evaluate/tools/list/

Publicly sharing a benchmark result is optional and must be accurate. State what was tested, when, against which version and conditions, and what the score does not establish. Do not imply certification, complete WCAG conformance, security assurance, or guaranteed search visibility from a tool score.

## 24. Page-Level Readiness, Status Notices, and Acknowledgement

Apply the separate [Page Readiness and Acknowledgement Notice Requirements](PAGE-READINESS-AND-ACKNOWLEDGEMENT-NOTICE-REQUIREMENTS.md) whenever a page presents an availability state, warning, disclaimer, network limitation, launch restriction, or acknowledgement gate.

The governing principles are:

1. Environment/hosting status, page/service readiness, launch timing, and individual action availability are separate dimensions. Do not collapse them into one site-wide label.
2. Each page must communicate its own current status and the functions that are available, restricted, read-only, test-only, or disabled.
3. A staging deployment means the page is hosted in a staging environment; it does not establish that every feature is live, production-ready, or available for real-world use.
4. A test-network warning applies to the actions and services that actually require test networks. It must not inaccurately describe a pre-launch service that uses an off-chain mainnet wallet signature or another permitted operation.
5. The page-specific acknowledgement is an informed notice step, not wallet authentication, transaction authorization, spending permission, a Terms/Privacy acceptance, or a substitute for technical access controls.
6. The notice and its acknowledgement interaction must itself be included in visual, responsive, content, accessibility, privacy, and security reviews.

Do not implement a generic notice that labels the whole website TEST NETWORKS ONLY when individual pages have different approved readiness and action states. If a required page notice is missing, stale, contradictory, or cannot be resolved to an approved source of truth, do not silently show a reassuring status or enable the affected restricted functionality.

## 25. Legitimate-Path Coverage and False-Positive Prevention

This section applies to feature design, implementation, integration, testing and qualification across AstroCrown development. It is especially important for any mechanism that can reject, block, deny, flag, hide, rate-limit, restrict, classify or otherwise interrupt a user's legitimate action. It also applies to ordinary positive user journeys: a feature is not well-tested merely because its error cases are covered.

### 25.1 Positive-path testing is a first-class requirement

For every feature or material change, identify and test:

- the ordinary, expected user journey;
- every supported legitimate input and interaction class;
- legitimate edge cases, uncommon formats and less frequent but valid workflows;
- common/high-frequency workflows and important end-to-end journeys;
- recovery paths for interruptions, provider errors, refreshes, retries, account/network changes and other relevant conditions;
- invalid, hostile, malformed or unsupported inputs, separately from valid-but-unusual inputs.

Test from rare and boundary legitimate cases through to the most common user journeys. Do not assume that a path is invalid merely because it is unusual, unfamiliar, infrequently used, or different from the developer's preferred workflow.

Where practical, build a known-good corpus from authoritative specifications, official SDK/parser test vectors, controlled synthetic fixtures and verified examples. Keep invalid/negative cases in a separate corpus. Do not mix the two or let an invalid-input generator accidentally define what counts as valid.

### 25.2 False positives are defects, not proof of stronger security

For any rule that makes a decision about user input or activity, classify the evidence and consequence:

- **Confirmed invalid/incompatible:** an authoritative contract or deterministic rule proves the action cannot be valid or is incompatible. A hard block may be appropriate, particularly where proceeding could cause asset loss, security compromise or irreversible harm.
- **Valid or supported:** the input or action satisfies the applicable contract. It must pass; an unnecessary block is a defect.
- **Ambiguous or inconclusive:** available evidence does not prove the action is invalid. Do not convert uncertainty, heuristic suspicion, missing optional metadata, a provider outage, stale lookup or an unfamiliar but supported case into a definite error. Prefer a proportionate explanation, verification request or reversible step where suitable.
- **Confirmed false positive:** a legitimate action was incorrectly blocked, denied, hidden, flagged or materially degraded. Record the exact conditions safely, remediate the rule, and add a regression case before closing the finding.

Do not use a heuristic as if it were authoritative proof. Do not make the system more restrictive simply to make negative-test counts look better. A security control that repeatedly prevents legitimate actions can itself create security, trust, retention and business risk.

For irreversible or high-impact operations, maintain strong protection against technically impossible actions and non-overridable security/platform boundaries while being conservative about claiming that a user's choice is invalid. A mismatch with the user's apparent goal, recipient request or likely best interest is not automatically a security violation. When the action is technically valid, permitted and concerns the user's own decision, prefer a clear warning with an informed override over an automatic block. Hard-block thresholds must be supported by evidence appropriate to the impact.

### Proportionate warnings and user verification

When evidence identifies a meaningful concern but does not establish that the user's action is invalid, use a proportionate warning rather than a false error or automatic block.

A useful warning should:
- identify the actual signal that triggered it, without exaggerating what the system knows;
- explain the specific mistake the signal could represent and the plausible consequence;
- tell the user exactly what to double-check or how to verify it;
- offer a clear path to edit/cancel, and where the action remains valid, an explicit user-confirmed path to continue after checking;
- distinguish “we detected a definite problem” from “we could not verify this” and “this is unusual but may be valid.”

Do not make a warning sound like a confirmed error. Do not make the user accept generic, unexplained warnings. Avoid showing repeated or low-value warnings for unchanged conditions; unnecessary warnings create alarm fatigue and make important warnings easier to ignore. Normal, supported actions without a meaningful risk signal should proceed through the ordinary user experience.

Use the following decision boundary:

- **Block without override:** the action cannot be validly constructed or executed under the authoritative technical contract; required input is malformed/incomplete for the selected protocol; the action is unauthorized; it attempts an exploit, bypass, abuse or other prohibited security-sensitive behaviour; or it violates a clearly documented non-overridable platform rule designed to protect other users or system integrity.
- **Warn with informed override:** the action is technically valid and permitted, but a concrete signal suggests it may be contrary to the user's own intended outcome, may result in a loss, or differs from information supplied by a recipient/payment request. Explain the actual discrepancy and plausible consequence, offer a clear way to review/change it, and allow the user to continue after a separate explicit acknowledgement.
- **Proceed normally:** the action is supported and no meaningful risk signal exists. Do not add warnings merely because the user's valid choice is unusual.
- **Uncertain:** explain what cannot be verified. Do not turn a guess, heuristic or missing external data into a definite error. Where the action remains technically valid and permitted, allow the user to decide after an appropriate warning.

An informed override is not permission to bypass authentication, authorization, protocol validity, safety controls protecting other people, or platform security requirements. It is also not a liability waiver. Record warning/override evidence only where proportionate and necessary for transaction/support traceability; do not use it to shift AstroCrown's own responsibilities to the user or refuse legitimate support.

For every feature offering an override, test both sides of the control:
- a valid, permitted user choice with a warning can continue after an explicit, informed user action;
- the same control cannot be used to bypass an invalid protocol state, authentication, authorization, abuse prevention, prohibited security-sensitive action or a control protecting another user;
- cancelling or editing remains straightforward, and the warning does not misrepresent uncertainty as certainty;
- any acknowledgement record is limited to what is necessary to explain the user's choice and support the transaction; it is not treated as a waiver of rights or a substitute for AstroCrown's own obligations.

### Post-action verification and learning

When a user proceeds after a warning, verify what actually happened where reliable, proportionate evidence is available. Do not treat the user's choice to continue as proof that the warning was wrong, and do not treat a technically successful operation as proof that the user's intended goal was achieved.

For each relevant case, assess two separate questions:

1. **Was the warning accurate and useful?** Did the evidence that triggered it genuinely indicate the stated discrepancy or risk at the time?
2. **Did the action achieve the user's intended outcome?** Did the operation execute, and is there reliable evidence—such as a recipient confirmation or other appropriate evidence—that the user's intended result was achieved?

Use distinct outcomes, including **WARNING ACCURATE / USEFUL**, **CONFIRMED FALSE POSITIVE**, **USER OUTCOME ACHIEVED BUT WARNING SIGNAL WAS ACCURATE**, and **INCONCLUSIVE**. Do not force an outcome classification when evidence is incomplete. For example, an on-chain transaction confirmation proves execution on that chain; it does not, by itself, prove that the address belongs to the intended person.

Where appropriate, offer optional, unobtrusive feedback after the action. Keep user-reported feedback distinct from independently verified evidence. Do not make feedback mandatory, repeatedly interrupt the user, or require it to unlock ordinary functionality.

Keep only the minimum evidence necessary to investigate and improve the warning: rule/version, concrete signal, user's selected action, relevant operation reference/status and optional feedback. Apply data minimization and applicable retention controls. Never record wallet secrets or unrelated private information.

When a false positive is confirmed:
- record the observed conditions and evidence;
- inspect the affected rule, source data, parser, threshold or assumptions;
- correct the implementation/policy where justified;
- add a reproducible regression test representing the legitimate action;
- run positive, negative and relevant regression suites again;
- examine whether other users or features may have been affected.

Do not penalize or lower a user's trust status merely because they overrode a warning. Post-action verification exists so AstroCrown can learn when its own judgement was wrong, not to punish a user for a permitted decision.

This is a shared quality obligation: evaluate the accuracy of warnings and restrictions after real outcomes, not only whether users obeyed them.

The response must be proportionate to the evidence and the potential harm, not merely to how unusual an input looks.

### 25.3 Broad and scalable test coverage

Use test techniques appropriate to the input space and risk:

- deterministic unit, integration and end-to-end examples for known cases;
- property-based testing with generators for valid and invalid inputs;
- fuzzing and mutation testing for boundary conditions and unexpected combinations;
- differential testing against authoritative specifications or maintained reference implementations where appropriate;
- combinatorial testing across supported networks, assets, wallets, browsers, account states, locales, input methods and feature settings;
- replay of sanitized, consented, real-world defect cases where lawful and privacy-safe.

For large input spaces, use seeded, reproducible runs. A practical test strategy may use a bounded, fast corpus on every change and much larger scheduled or release-qualification runs—including millions of generated cases where useful and computationally proportionate. Millions of random invalid strings alone are not meaningful coverage: generators must deliberately produce valid cases as well as invalid, ambiguous, boundary and adversarial cases.

Store the random seed, generator/version, tested configuration, result summary and minimized reproduction for any discovered defect. Every confirmed failure becomes a permanent regression case. Avoid sending real-value transactions or exposing user secrets to test a hypothesis; use synthetic fixtures, local environments and test networks unless a separately approved qualification requires otherwise.

### 25.4 Measure and report both sides of correctness

For decision-making controls, report at least:

- valid/known-good cases tested and how many passed;
- false positives observed (legitimate cases incorrectly rejected or flagged);
- invalid/negative cases tested and how many were correctly detected;
- false negatives or unsafe acceptance cases observed;
- coverage boundaries, unknowns, blocked tests and external dependencies.

The target for the qualified known-good corpus is zero false blocks. Any observed false positive must be investigated and must not be dismissed as an acceptable side effect without a documented, evidence-based risk decision and appropriate authorization. Report the actual tested corpus and conditions; do not imply that a finite run proves zero false positives across every possible future input.

For ordinary features that do not classify or block user actions, apply the same principle by testing supported positive user journeys and measuring whether the feature actually completes the intended task without unnecessary friction.

### 25.5 Release and change gate

Before a material feature or decision rule is promoted:

1. Define authoritative validity rules and supported user behaviours before implementing the restriction.
2. Review the known-good corpus with product, engineering and security perspectives; include legitimate rare cases, not only the expected happy path.
3. Run positive, negative, boundary, regression and relevant cross-product tests on the exact candidate revision.
4. Inspect every hard-block condition and every user-visible error for evidence, accuracy, clarity and a workable recovery path.
5. Record false positives, false negatives, untested combinations and unresolved uncertainty honestly.
6. Do not promote an unresolved high-impact false-positive defect or an unsafe false negative merely because the majority of tests pass.

A test count, benchmark score or green CI result cannot replace inspection of whether the test cases represent legitimate user behaviour. Test quality matters as much as test volume.

## 26. Durable User Value and Retained Trust

AstroCrown should distinguish between attracting users and remaining valuable to them.

Marketing, incentives, novelty and feature launches may help a platform attract attention or first-time use. Long-term adoption depends on users continuing to receive genuine value and having sound reasons to trust the platform. Product decisions should therefore assess both:

- **Acquisition:** why would a person discover, try and choose this feature or service?
- **Retention and non-regret:** after using it, why would the person continue choosing it, and what avoidable frustration, unfairness, uncertainty, unreliability or loss of control could make the person leave?

Prioritize durable reasons to stay: consistent usefulness, dependable operation, fair and understandable rules, accurate information, privacy and security, accessible design, transparent costs, user control, interoperability where intended, and legitimate tasks that work without arbitrary obstruction.

Do not rely on attention, temporary rewards, lock-in, manufactured urgency or friction that makes leaving difficult as substitutes for lasting value. Do not treat every user departure as user error; investigate whether product behaviour created a preventable reason to leave.

No process can honestly guarantee that a platform will become or remain the world's most popular, or that it will never lose popularity. The practical ambition is to maximize the conditions for enduring adoption and systematically remove avoidable reasons for users to distrust, regret or abandon the platform. For every substantial product decision, ask both **“What gives people a reason to come?”** and **“What ensures we do not give them an unnecessary reason to leave?”**

## 27. Discovering, Verifying, and Reusing Never-Failed Success Patterns

AstroCrown should not only investigate failures and what works frequently. It must actively search for methods, behaviours, designs, decisions and workflows that **have never failed to achieve the specified, legitimate outcome in the observed cases under defined conditions**.

This is intentionally stricter than “usually works”, “works repeatedly”, “has a high success rate”, “is popular” or “works most of the time”. The priority is to discover what has a zero-failure observed record for the desired outcome, including uncommon or overlooked approaches that ordinary popularity signals may hide.

### 27.1 Define the exact outcome and conditions

Before searching, specify:
- the precise, legitimate outcome sought;
- what objectively counts as success and what counts as failure;
- the relevant action or method being examined;
- the audience, context, environment, time window and conditions;
- the evidence that can establish whether the outcome was achieved;
- a suitable baseline or comparison, where available.

Do not substitute visibility, popularity, clicks, engagement, activity or a proxy metric for the actual desired outcome unless that proxy is itself the goal. A widely copied method may be popular without being the method that never fails to achieve the result.

### 27.2 Distinguish what people like from what people do not dislike

Positive attraction and negative rejection are separate dimensions. A product, feature, message or behaviour can be liked by many people and still be strongly disliked by others. High popularity, high engagement or a large number of positive reactions must never be used to conceal or cancel out negative reactions.

Investigate both questions independently:
- **What do people like or actively choose?** This helps explain attraction and preference.
- **What do people not dislike, reject or find needlessly frustrating?** This helps identify broad acceptance and avoidable sources of dissatisfaction.

Give special priority to discovering experiences, qualities and behaviours with **zero observed negative reactions in a sufficiently tested, clearly defined scope**, including uncommon approaches that are overlooked because they are not the most popular. Classify the evidence separately from the never-failed outcome categories:

- **NO OBSERVED DISLIKE IN QUALIFIED SCOPE:** the relevant audience had meaningful exposure and a fair opportunity to respond; the defined negative-reaction measures recorded zero confirmed negative responses across the stated sample, time window and conditions.
- **LIMITED NO-DISLIKE EVIDENCE:** no negative response has been observed, but exposure, sample diversity, feedback opportunity or observation period is too limited to support a meaningful conclusion.
- **MIXED REACTION:** positive responses coexist with confirmed negative reactions. Report both; do not call the experience universally accepted or dislike-free.
- **UNOBSERVED / INCONCLUSIVE:** there is insufficient evidence. Silence, lack of complaints, low usage or lack of awareness does not establish that people do not dislike something.

Define the relevant audience and context before drawing conclusions. No finite test can prove that no person anywhere will ever dislike an experience. A zero-negative-response result must always be described as observed within a stated scope, not as a universal guarantee.

Measure negative reactions directly where possible, for example explicit dislike, complaints, requests to disable/remove a feature, negative feedback, or clearly attributable frustration. Use behavioural signals such as abandonment, repeated dismissal, muting, avoidance or support contact carefully: these may have other causes and must not automatically be labelled dislike without supporting evidence. Give users accessible, low-friction ways to express preferences and negative feedback without pressuring them to respond.

Do not let positive totals mathematically cancel negative experiences. Report positive attraction, negative reaction, neutral response and unknown/unobserved cases separately. Examine whether dislike is concentrated in a particular user group, context, accessibility need, device, locale or workflow instead of hiding it in an overall average.

For a durable product foundation, prioritize choices that deliver genuine value while avoiding widely shared sources of frustration, distrust, unnecessary friction, loss of control, confusing behaviour, unfairness or surprise costs. Where preferences legitimately differ, make optional experiences configurable or personalized rather than forcing one preference on everyone. The goal is not to remove every distinctive feature because someone somewhere may dislike it; the goal is to avoid preventable rejection and make differences of preference easy to accommodate.

A feature can be both popular and disliked. AstroCrown must never treat popularity alone as proof of broad acceptance, and must never mistake the absence of recorded complaints for proof that nobody dislikes it.


### 27.3 Give priority to methods with zero observed failures

Search common approaches and less obvious or uncommon approaches for a method whose observed record shows that it achieved the defined outcome every time it was used under the relevant conditions.

Classify the evidence precisely:

- **NEVER-FAILED IN OBSERVED SCOPE:** every observed eligible use achieved the defined outcome; zero failures are present in the recorded evidence. Record the sample size, independent cases, observation period and exact conditions.
- **LIMITED ZERO-FAILURE EVIDENCE:** no failure has yet been observed, but the sample or diversity of conditions is too small to establish meaningful reliability. Keep investigating and do not overstate the evidence.
- **SUCCESSFUL BUT HAS OBSERVED FAILURES:** the method has achieved the outcome, but at least one eligible failure is known. It may be useful as a fallback or comparison, but it does not satisfy the never-failed priority.
- **UNVERIFIED / INCONCLUSIVE:** there is not enough trustworthy evidence to classify the method.

A method with a 99%, 90% or otherwise high success rate is not a never-failed method if even one eligible failure is known. Do not blur these categories or describe “usually works” as “never fails”.

Do not infer reliability from one selected success, a highlight reel, testimonials without denominators, or examples chosen only because they worked. Record how many times the method was actually attempted, how many times it achieved the outcome, known failures, missing observations, selection bias and whether the examples are independent. A very small sample with zero observed failures remains limited evidence, not proof of a dependable pattern.

### 27.4 Discover what others overlook and understand why it works

Do not restrict discovery to the most popular, visible or commonly imitated behaviour. Investigate less obvious approaches and compare them with popular approaches. Look for what the successful cases have in common, including sequence, timing, audience, context, rules, quality, trust, prerequisites or other conditions.

Where evidence permits, identify the underlying mechanism rather than copying only the visible surface:
- Which element appears necessary to achieve the result?
- Which elements are incidental?
- Why does the method work in those conditions?
- What could make it stop working?
- Are there counterexamples or hidden conditions that explain apparent failures?

A successful method's underlying principle may transfer to another context even when its surface form does not. Do not assume that a method proven in one environment will work in another without checking the conditions.

### 27.5 Verify the zero-failure record before reuse

Before treating a candidate as a reusable never-failed method:
1. Define its eligible use cases and exclusions before evaluating the result.
2. Reconstruct or reproduce its observed successes where possible, using reliable evidence rather than recollection alone.
3. Seek independent observations and deliberately test relevant edge cases and different conditions.
4. Check for failures, near-misses, hidden costs and unintended consequences; do not omit inconvenient observations.
5. Verify in another relevant context before broad transfer, while preserving the original context's separate result.
6. Record exactly where the method has zero observed failures, where evidence is limited, and where the method has failed or remains untested.

A method may qualify as NEVER-FAILED IN OBSERVED SCOPE for one clearly defined context and not qualify for a broader one. The label must always name the scope. If one eligible failure is discovered, remove or revise the never-failed classification for that scope, investigate the cause and retain the history.

“Never failed” describes the recorded evidence within specified conditions; it is not a promise that the method can never fail in the future or under every possible circumstance. Do not turn a zero-failure sample into an absolute guarantee.

### 27.6 Reuse the strongest verified pattern first

When several approaches are available, prioritize a sufficiently evidenced NEVER-FAILED IN OBSERVED SCOPE method whose conditions match the present task. Do not choose a merely popular or high-success-rate alternative over a better-supported never-failed method just because the latter is uncommon.

If no sufficiently evidenced never-failed method is known or applicable:
- say that no qualifying method has yet been established;
- assess the strongest remaining alternatives honestly, preserving their observed failure rates and limitations;
- run a proportionate, low-risk experiment to discover or validate a better method;
- do not relabel an approach with known failures as never-failed merely to fill the gap.

Recheck the pattern's scope, legality, privacy, fairness, accessibility, safety and unintended effects before applying it. Never reuse a pattern to justify spam, deception, coercion, manipulation, privacy violations, evasion of platform protections or harm to others.

### 27.7 Maintain a never-failed evidence library and keep verifying

For every candidate, record:
- the precise outcome and eligible conditions;
- the method and hypothesized underlying mechanism;
- evidence sources, sample size, observed successes and failures;
- independent replications and observation period;
- exact scope for any zero-failure classification;
- known exceptions, limitations, side effects and ethical considerations;
- last verification date and conditions requiring re-testing.

After adoption, continue checking whether the method still achieves the intended outcome. If a failure occurs, investigate it immediately, update the evidence classification and determine whether the scope or mechanism changed. Do not conceal the failure to preserve the label. Keep the prior record so AstroCrown can learn both what worked and when it stopped working.

### 27.8 Apply this discovery priority across AstroCrown

Apply the never-failed search to legitimate outcomes across product design, user experience, onboarding, accessibility, support, creator tools, developer workflows, quality assurance, reliability, security, cost efficiency, recommendations, operations and business processes.

Where user-generated or behavioural data informs discovery, use only data AstroCrown is permitted to process for that purpose, minimize collection and retention, and protect identifiable/private information when sharing general lessons.

The governing question is:

**“Which method has never failed to achieve this exact legitimate outcome in the observed cases under matching conditions, including methods most people overlook; what makes it work, and how can we reproduce it without importing hidden failures or harm?”**

This does not replace learning from failures. It adds a stricter positive-discovery priority: seek the methods with zero observed failures, learn their mechanism and conditions, and continue checking that they remain effective.
