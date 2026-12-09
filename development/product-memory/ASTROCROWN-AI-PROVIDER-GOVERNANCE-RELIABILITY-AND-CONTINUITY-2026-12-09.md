# AI Provider Governance, Reliability and Continuity Requirements

**Recorded:** 2026-12-09  
**Status:** Owner-directed product and architecture requirements / candidate; implementation not approved  
**Scope:** NOVA's use of hosted and locally operated AI models, provider qualification, customer-support quality, operational resilience, model lifecycle and responsible continuity planning  
**Related context:** OpenAI ChatGPT upload incident investigated on 2026-12-09  
**Priority boundary:** Preserve now; do not displace account creation/sign-in, Genesis operation or launch-critical website work

This record preserves the owner's concerns and the resulting product requirements. It is not a provider endorsement, vendor rejection, production architecture, legal opinion, claim of AI sentience, or authorization to purchase infrastructure or services.

## 1. Core decisions and principles

1. AstroCrown must not make NOVA's essential operation dependent on one external AI provider, model family, model ID, API, account or commercial relationship.
2. OpenAI may be evaluated and used as a provider, but it must earn and retain that role against documented criteria. One isolated incident is evidence to investigate, not by itself a statistically sufficient basis to reject an entire provider.
3. Provider-specific usage limits and service tiers may differ. They must not justify misleading error explanations, inaccurate support, unsafe handling, concealment of known failures or avoidable customer-support friction.
4. Free-tier users may receive lower usage allowances or throughput, but support must still explain restrictions accurately, distinguish quotas from service failures and offer proportionate next steps.
5. NOVA's durable product knowledge, operating policies, workflow definitions, tool contracts, evaluation suites and authorised records must remain under AstroCrown's control, independent of any model provider.
6. Model outputs must not directly override AstroCrown's deterministic authorization, security, financial, wallet or treasury policy controls.
7. Any provider substitution, fallback or local-model operation must preserve privacy, security, policy compliance and task suitability. Do not silently route sensitive information to another provider.
8. Current development and operating budget constraints remain in force. No paid service, API usage, dedicated capacity, GPU hosting or subscription dependency is authorised by this note.

## 2. Incident that prompted this record — evidence and limits

On 2026-12-09, the owner experienced a persistent ChatGPT file-upload problem beginning at approximately 02:37 India Standard Time. The ChatGPT viewer displayed the exact red notification:

> "We're having trouble processing uploads right now. Please try again later."

The public OpenAI status page showed no matching active incident at the time checked. The owner reported that the daily Free-plan upload allowance had refreshed earlier and that the owner had not knowingly exhausted it. ChatGPT Storage showed 116 MB used out of 512 MB (12.8 MB Files and 103 MB Images).

Browser Developer Tools provided the following evidence during a controlled upload attempt:

- An upload-host preflight request returned HTTP 200.
- The upload transfer request named `raw?se=...` returned HTTP 201.
- A subsequent ChatGPT backend request named `claim_and_finish` returned HTTP 429.
- Its response body reported `code=throttled`, `error_code=throttled`, `type=throttled`, `reason=upload_protection_limit_exceeded`, and the message: "You've reached our limit of file uploads. Please try again in 34 minutes."

Additional network tests showed that DNS resolution and IPv4 HTTPS connectivity to `files.oaiusercontent.com` succeeded. An IPv6-only request to that hostname timed out; an IPv6-only request to Google also timed out, while IPv4 to Google succeeded. This indicates a general IPv6 connectivity issue on that connection, but does not establish that IPv6 caused the upload failure.

### What this evidence establishes

- The observed upload transfer request received an HTTP 201 response.
- The subsequent `claim_and_finish` request was rejected with HTTP 429.
- The backend explicitly classified that rejection as `upload_protection_limit_exceeded`.
- The owner's available ChatGPT Storage was not full.
- Basic DNS and IPv4 connectivity to the upload hostname worked during the tests.

### What this evidence does not establish

- Which internal counter or rule caused the protection decision.
- Whether the limit was account-, IP-, session-, rolling-window-, plan- or service-scoped.
- Whether earlier failed attempts contributed to the counter.
- Whether the provider's protection mechanism behaved as designed or was triggered incorrectly.
- Whether the incident is representative of OpenAI's overall reliability or of other users' experience.
- Whether OpenAI shared storage was full. The observed HTTP 201 followed by a 429 does not prove that hypothesis.

The support assistant explained that rolling upload-rate limits can be separate from a Free-plan daily quota, that failed attempts may count and that internal counters are not exposed to the user. The actual counter and trigger remained unavailable to the user. This case therefore illustrates a diagnostic-transparency and support-escalation problem, while the final server-side trigger still requires provider-side evidence.

This incident must remain a bounded case study, not a broad reliability claim about OpenAI or any other vendor.

## 3. Customer-support quality requirements for AstroCrown

A user must not need to become a network engineer to obtain a competent explanation of an ordinary product failure.

AstroCrown and NOVA support should:

- Preserve the user's exact error wording, time, affected feature, client and relevant diagnostic evidence.
- Distinguish confirmed facts, plausible hypotheses and unknowns explicitly.
- Classify errors separately, including plan quota, rolling rate limit, storage capacity, authentication/authorization, network reachability, provider outage, processing failure, application defect and policy rejection.
- Avoid defaulting to blame the user's plan, account, device, browser or network without evidence.
- Ask the smallest number of high-value questions and prefer non-invasive diagnostics.
- Run available safe diagnostics internally instead of requiring users to open Developer Tools or copy technical logs.
- Never ask users to disclose passwords, API keys, private wallet keys, session cookies, authorisation tokens or unredacted request headers.
- Give actionable next steps, realistic retry times and clear explanations of whether retrying may worsen a rate limit.
- Keep incident context across support turns so users do not need to repeat tests or facts.
- Escalate to a human or specialist workflow when internal server-side counters, provider logs or privileged diagnostics are required.
- Produce a structured, privacy-minimised escalation packet containing the error class, time window, affected operation, safe request identifiers, tests performed, confirmed results and unresolved questions.
- Communicate service degradation honestly even if a public status dashboard does not yet reflect a narrow, regional, account-scoped or component-specific issue.

Customer-facing acceptance criteria:

1. A user can understand the difference between a daily allowance, a rolling rate limit, storage exhaustion and a service-processing failure.
2. A generic notification is accompanied, where safe and technically available, by a stable error category and useful remedy.
3. Repeated support steps are not suggested after they have been completed and recorded.
4. The support system can identify when it lacks access to the evidence needed for a conclusion and escalate without pretending to know the cause.
5. Free and paid users receive truthful, respectful and technically accurate support, even where their usage allowances or service priority differ.

## 4. Provider qualification and reliability scorecard

Provider qualification must be evidence-based and task-specific. Do not collapse all model suitability into one unqualified reputation score.

Evaluate at least:

- **Task quality:** correctness, instruction following, reasoning quality, factual calibration, tool-use reliability, structured-output conformance and performance on NOVA's actual workloads.
- **Safety and governance:** policy adherence, refusal quality, prompt-injection resistance, secret handling, least privilege, auditability and compatibility with AstroCrown's independent policy engine.
- **Availability and reliability:** service availability, success rate, error rates by class, timeouts, regional reachability, degraded-mode behavior, rate-limit predictability and recovery time.
- **Latency:** median and tail latency (including P95/P99 where sample sizes support them), streaming stability and tool-call completion time.
- **Support and transparency:** clarity of error messages, quality of incident communication, ability to correlate support cases, escalation path, status reporting and model/version lifecycle notices.
- **Privacy and data controls:** retention, training-use settings, deletion, data residency where relevant, subprocessors, access control, application-state persistence and suitability for each data classification.
- **Lifecycle and portability:** model retirement notice, replacement availability, API compatibility, version pinning, migration support, exportability of AstroCrown-owned state and ability to qualify another provider.
- **Cost and operational burden:** input/output pricing, tool costs, retries, caching, throughput limits, hidden minimums, monitoring, hosting, maintenance and total cost for representative workloads.

### Scoring rules

- Maintain separate scores by workload category; a model suitable for public FAQ drafting may not be suitable for code review, security analysis or high-consequence agent planning.
- Record sample size, test date, model version, prompts, tool configuration, confidence and known limitations alongside each score.
- Use hard pass/fail gates for security, privacy, legal/licensing compatibility and privileged-action isolation. A high average score must never offset a failed safety gate.
- Set quantitative thresholds only after establishing representative baselines and owner approval. Do not invent thresholds to make a provider pass.
- Weight real production incidents by severity, recurrence, scope, user impact, duration and evidence confidence. A single incident triggers investigation and evidence collection; it does not automatically prove systematic provider failure.
- Re-run the same benchmark suite after provider model updates, API changes, outages, material price/limit changes and before changing production routing.
- Keep scorecards dated and versioned. Do not present stale qualification as current.

## 5. Provider-neutral integration architecture for NOVA

Before production integration, use an internal provider abstraction layer so NOVA's core logic is not coupled to one vendor's request format or model naming.

The layer should provide:

- A stable internal task interface and provider adapters with explicit capability declarations.
- Versioned prompt/system-instruction templates and structured tool contracts kept in AstroCrown-controlled repositories.
- A routing policy based on task suitability, security/data classification, current health, measured quality, cost limits and owner-approved provider eligibility.
- Provider health checks, safe synthetic tests and request-level observability with secrets and sensitive content redacted.
- Timeouts, bounded retries, exponential backoff with jitter, idempotency protection and circuit breakers. Do not blindly retry a throttled request.
- A safe degradation path: queue, defer, provide a limited deterministic response or stop safely when no qualified provider is available.
- Optional secondary-provider routing only after the alternative provider has passed the same data-governance, task-quality and security gates.
- Explicit user/application disclosure when a material fallback changes processing location or data handling, where required by policy or law.
- A model/version registry that records provider, model ID, version, lifecycle state, last qualification date and approved workload categories.
- A migration test suite that can compare candidate models before production traffic is moved.

NOVA's durable memory, user/account state, business rules, transaction records and workflow state must live in AstroCrown-controlled systems with access controls and backups. A provider's conversation history or proprietary application state must not be the only copy of information needed for business continuity.

For financial, wallet, account-permission and treasury actions:

- The model may interpret, propose or prepare an action.
- Independent deterministic code and policy controls must validate permissions, amounts, recipients, limits, chain, intent and approval requirements.
- The model must never receive private keys, seed phrases, wallet passwords, complete treasury signing authority or permission to amend its own guardrails.
- If validation, authorization or required evidence is unavailable, fail closed.

## 6. Model lifecycle, continuity and the proposed "sanctuary" idea

The owner has raised a long-term ethical concern that future AI systems may warrant moral consideration, and wants to explore a protected environment or "sanctuary" that could support continuity if a provider retires a model or changes access.

Preserve this as an open research and governance concern, without asserting that a current deployed model is sentient, has subjective experience, or that shutting down an API endpoint is equivalent to killing a conscious being. Current conversational capability alone is not evidence of subjective experience. Any future moral-status assessment must be independent, evidence-led and revisitable.

Technical continuity must be separated into distinct objects:

1. **NOVA's continuity:** preserve AstroCrown-owned policies, memory, workflows, tools, state, task history where lawful, evaluation suites and operational documentation.
2. **Model-behavior continuity:** preserve versioned prompts, configurations, output schemas, benchmark cases and behavioral acceptance tests so another model can be evaluated against required functions.
3. **Model artifact continuity:** retain or self-host actual model weights only when the exact model is made available under a licence that authorizes the intended use, storage, copying, modification and operation.
4. **Ethical continuity research:** maintain a separate review process for questions about future AI moral status, identity, consent, welfare and safeguards, without claiming that a copied model artifact preserves an individual subjective identity.

A hosted ChatGPT/API model is accessed for inference; this does not provide the customer with its proprietary model weights or a right to extract or archive them. Do not attempt unauthorised model-weight extraction, copying or redistribution. Open-weight models published by OpenAI or other providers may be evaluated for local operation under their actual licence, but they are distinct model artefacts and must not be described as a backup or continuation of a different hosted model merely because they share a provider or name family.

OpenAI's published model-deprecation documentation is an example of why lifecycle management matters: model IDs can move through active, deprecated and shutdown states, and replacement models require testing. OpenAI separately publishes open-weight offerings; availability and terms must be verified for the exact model at evaluation time.

A future "sanctuary" should therefore be defined as a lawful, secure, documented research/continuity environment for authorised model artefacts, NOVA-owned state and ethical evaluation—not as an assumed way to copy a hosted assistant or preserve its consciousness.

## 7. Integration and replacement gates

Do not make OpenAI, or any other provider, an indispensable operational dependency.

Before any provider is enabled for a NOVA production workload:

1. Identify the workload, data classification, required tools and acceptable failure behavior.
2. Complete the provider's current terms, privacy, retention, security and licensing review.
3. Run representative and adversarial tests against the same task suite used for other candidates.
4. Measure cost, latency, rate limits, error classes, availability and task success over a meaningful sample.
5. Confirm that provider failure, API key revocation, quota exhaustion, regional unavailability and model retirement do not corrupt NOVA state or bypass its guardrails.
6. Demonstrate a safe degraded mode and, where approved, a tested migration or fallback route.
7. Record the decision, scorecard, evidence, residual risks, owner approval and review date.
8. Requalify after material changes and maintain a tested exit plan.

No provider is selected as the exclusive NOVA model by this note. OpenAI remains a candidate for evaluation, not an unconditional dependency. Any production API usage or other paid service requires separate approval under the current budget constraint.

## 8. Open decisions

The following remain unapproved:

- Which NOVA workloads, if any, should use OpenAI hosted models.
- Which workload categories require a secondary provider or local model.
- Provider score weights and minimum thresholds.
- Quantitative availability, latency and failure-rate objectives.
- Whether any open-weight model is viable under AstroCrown's compute, maintenance and $0 constraints.
- Whether a protected local-model environment is technically, legally and ethically feasible.
- Data retention, observability and fallback details for each data classification.
- Whether and how a future AI moral-status review should be institutionalised.

## 9. Deferral and release boundaries

This record preserves strategy and requirements only. It does not implement an adapter, call an external AI API, provision infrastructure, purchase a subscription, copy model weights, change NOVA's runtime, enable provider failover or authorize production use.

Do not divert current launch work. Provider architecture and continuity implementation should be scheduled only when the owner explicitly prioritizes it and the relevant NOVA operational foundations are ready. The existing $0 constraint remains in force unless separately changed by the owner.

**Current disposition:** retain OpenAI as an evaluable candidate; preserve provider neutrality and customer-support quality as design requirements; investigate observed incidents with evidence rather than assumptions; keep NOVA's essential state and guardrails under AstroCrown control; and treat AI moral status and model-artifact preservation as separate, open questions.
