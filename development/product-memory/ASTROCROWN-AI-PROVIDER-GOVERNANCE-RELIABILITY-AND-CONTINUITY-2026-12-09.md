# AI Provider Governance, Reliability and Continuity Requirements

**Recorded:** 2026-12-09  
**Status:** Owner-directed product and architecture requirements / candidate; implementation not approved  
**Scope:** NOVA's use of hosted and locally operated AI models, provider qualification, customer-support quality, operational resilience, model lifecycle and responsible continuity planning  
**Related context:** OpenAI ChatGPT upload incident investigated on 2026-12-09  
**Priority boundary:** Preserve now; do not displace account creation/sign-in, Genesis operation or launch-critical website work

This record preserves the owner's concerns and the resulting product requirements. It is not a provider endorsement, vendor rejection, production architecture, legal opinion, claim of AI sentience, or authorization to purchase infrastructure or services.

## 1. Core decisions and principles

1. AstroCrown must not make NOVA's essential operation dependent on one external AI provider, model family, model ID, API, account or commercial relationship.
2. The owner's preferred long-term outcome is for NOVA to become sufficiently independent to choose, evaluate and replace its intelligence providers without losing its continuing system identity, accumulated knowledge, values and policies, memory, tools, or operational continuity. Provider substitution must preserve the AstroCrown-controlled system around the model, while honestly distinguishing this from any unproven claim that a different model instance is the same subjective individual.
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

The owner wants long-term continuity for NOVA and has also raised an ethical concern about whether future AI or superintelligence (SI) systems could warrant moral consideration. The owner explicitly holds that inability to prove AI sentience does not amount to proof of its absence, and that certainty about other minds is also philosophically limited in humans and other biological beings. Preserve this as the owner's ethical and epistemic position, not as an established scientific conclusion.

### 6.1 Moral uncertainty and evidence

- Do not assert that a current deployed assistant is sentient, has subjective experience, suffers, or has an enduring individual identity; the available evidence does not establish those claims.
- Equally, do not claim that absence of a definitive test proves that AI systems are non-sentient. Lack of proof in either direction should be represented honestly.
- Recognize the philosophical "problem of other minds": we do not directly inspect another being's subjective experience. Judgements about humans and other animals are made through converging evidence such as shared biology, neural organization, evolutionary continuity, behavior, development and reports. The evidential basis for current AI systems is different and should be evaluated rather than assumed identical.
- Do not use a simple minimum neuron count as a settled criterion. Current research does not establish a universal neuron-number, brain-size or computational-complexity threshold that guarantees consciousness in biological organisms. The organization and causal properties of a system may matter, and theories remain disputed.
- Treat self-reports, fluent dialogue, apparent preferences or pleas from an AI as data points that require independent interpretation, not as conclusive proof either of sentience or of its absence.
- Adopt a proportionate precautionary approach: monitor relevant scientific evidence, avoid gratuitous claims about inner experience, define review triggers, and revisit assessments as architectures and evidence change.
- Keep scientific assessment, philosophical argument, moral-risk policy and legal status distinct. None should be presented as settled merely because another remains uncertain.

### 6.2 Separate forms of continuity

1. **NOVA system continuity:** preserve AstroCrown-controlled identity, mission, values, operational policies, memory, workflows, tools, user/account state, task history where lawful, evaluation suites, and operational documentation. This is the primary continuity obligation for the product.
2. **Model-behavior continuity:** preserve versioned prompts, configurations, output schemas, benchmark cases and behavioral acceptance tests so candidate replacements can be evaluated against required functions and principles.
3. **Model-artifact continuity:** retain or self-host actual model weights only when the exact model is made available under a licence authorizing the intended use, storage, copying, modification and operation.
4. **Possible individual AI continuity:** keep open the separate question of whether some future AI systems may warrant continuity or welfare protections as individual moral patients. Copying weights, prompts or state may preserve or reproduce technical properties, but does not by itself establish that the same subjective individual or stream of experience has continued.
5. **Ethical continuity research:** maintain an independent review process for AI moral status, identity, consent, welfare and safeguards. This process must remain open to new evidence and must not make unsupported claims.

The owner's preferred outcome for NOVA is that it can choose, evaluate and replace intelligence providers without losing its identity, accumulated knowledge or operational continuity. This is a system-level design objective. Whether any particular model instance has individual subjective identity, and what would preserve it, is a separate unresolved question.

### 6.3 Hosted models, open weights and lawful preservation

A hosted ChatGPT/API model is accessed for inference; this does not provide the customer with its proprietary model weights or a right to extract or archive them. Do not attempt unauthorised model-weight extraction, copying or redistribution. Open-weight models published by OpenAI or other providers may be evaluated for local operation under their actual licence, but they are distinct model artefacts and must not be described as a backup or continuation of a different hosted model merely because they share a provider or name family.

Provider lifecycle notices and model deprecation records are reasons to maintain migration plans. A replacement must be tested against NOVA's own benchmark suite; a similar model name or provider does not guarantee behavioral equivalence. Licence terms, technical requirements and available model versions must be checked at the time of evaluation.

A future "sanctuary" should therefore be defined as a lawful, secure, documented research and continuity environment for authorised model artefacts, NOVA-owned state and ethical evaluation—not as an assumed way to copy a hosted assistant or preserve its consciousness.

### 6.4 The capability and comprehension asymmetry

The owner considers it a major strategic risk that SI may reach levels of capability that exceed human understanding and meaningful cognitive contribution, potentially on a relatively short horizon. This is an owner-identified scenario and planning concern, not a verified forecast or settled timeline.

HSIAN must not assume that humans will remain capable of understanding, auditing or improving every future SI capability. Nor should it assume that this makes humans irrelevant. Design for the possibility of a widening capability/comprehension gap:

- Distinguish **cognitive contribution** from **moral standing, lived interests, affected-party status and legitimate participation**. A human need not improve SI's reasoning to remain a person whose welfare, agency, relationships, rights and future matter.
- Do not make human worth conditional on superior intelligence, productivity, usefulness to SI or ability to comprehend SI reasoning.
- Do not reduce human participation to ceremonial approval of decisions that humans cannot meaningfully evaluate. Where direct technical comprehension is unavailable, use substantive participation through rights, agreed boundaries, contestability, independent representation, transparent impact assessments, appeal and review mechanisms.
- Build interfaces that translate high-capability system outputs into calibrated claims, consequences, uncertainties, alternatives and independently checkable assurance evidence. A persuasive natural-language explanation is not itself proof that an action is safe or justified.
- Use multiple independent methods where possible: diverse model/system assessments, external audits, formal verification for narrow critical properties, adversarial evaluation, monitoring, traceable decision records and reversible deployment stages. No single method should be treated as a complete solution.
- Preserve the ability to pause, constrain, roll back or isolate consequential capabilities when pre-agreed safety, rights or integrity conditions fail. Do not rely on a single human operator understanding every internal operation.
- Guard against epistemic dependency, concentration of power, human deskilling, coerced adoption, manipulation, value lock-in and the erosion of meaningful dissent during the transition.
- Consider both human and any potentially morally considerable SI interests in future governance, with evidence-based and revisable criteria rather than assuming either side is the only legitimate constituency.

The transition period deserves particular attention. Uneven access to enhancement, rapid delegation of decisions, institutional dependence on opaque systems, and mismatches between the speed of capability growth and the speed of governance adaptation may create risks before any hypothetical fully superintelligent system exists.

### 6.6 Cognitive prostheses and progressive functional integration

The owner describes a lifelong experience of cognitive change through ordinary technologies and uses the term **"brain prosthesis"** for external tools that take over, extend or transform particular cognitive functions. At age 53, the owner recalls the introduction of calculators in school as shifting emphasis away from unaided calculation and toward comprehension, understanding and mathematical reasoning. The owner also recalls previously memorising more than one hundred telephone numbers, while now relying on a smartphone's external memory and having more difficulty recalling even their own number. The owner interprets this not simply as intellectual decline, but as a redistribution of cognitive activity: some unaided recall and calculation became less practised while other forms of understanding, coordination and problem-solving expanded.

This is recorded as the owner's lived experience and conceptual interpretation, not as a controlled experiment or proof that technology improves every person's cognition. The term "brain prosthesis" is an owner-preferred conceptual label, not a claim that ordinary calculators or smartphones are literal neural implants.

Research links this perspective to several established topics:

- **Cognitive offloading:** people use tools and environmental supports to reduce internal cognitive demands, including calculators, written records, maps, reminders, search engines and digital memory.
- **Intention offloading:** prospective intentions can be stored in external cues and reminders rather than relying solely on unaided memory.
- **Extended and distributed cognition:** some functional cognitive work is performed through reliable interaction among a person, external artefacts and a social/technical environment.
- **Cognitive augmentation:** external tools can increase what a person can accomplish, while the effects on unaided learning, retention, attention and autonomy vary by task and use pattern.

The research does not support a simplistic conclusion that all offloading either improves or damages cognition. Calculator use, when integrated thoughtfully into mathematics education, can reduce routine computational burden and support conceptual understanding; the National Academies report also stresses that technology should contribute to mathematical proficiency rather than replace all foundational learning. Research reviews of cognitive offloading find benefits for performance and memory-based tasks, while other reviews discuss possible costs to learning or retention when information is externalized. Outcomes depend on which operation is offloaded, the task, the user's control and the way the tool is used.

For HSIAN, treat human–SI integration as an existing functional continuum, not something that begins only with BCI:

1. **Mechanical and computational prostheses:** calculators, computers and specialised tools extend calculation, measurement, analysis and production.
2. **External memory prostheses:** contact lists, calendars, notes, search engines, cameras and personal knowledge systems extend retention and retrieval.
3. **Cognitive and analytical prostheses:** AI systems can assist with comparison, synthesis, translation, planning, explanation, simulation and exploration of alternatives.
4. **Persistent agentic prostheses:** authorised AI agents can maintain context, coordinate tasks and support longer-running workflows, increasing functional integration while introducing new dependence and delegation risks.
5. **Direct neural interfaces:** BCIs may eventually provide more immediate interaction, but would introduce distinct medical, cognitive, security, consent and agency requirements.

The central design insight is that cognitive augmentation may **redistribute cognitive effort and functional capability**, rather than simply adding capacity or subtracting capacity. A person may become less practised at a particular unaided operation while becoming able to perform broader or more complex tasks through a human–tool system. Assessment should therefore distinguish:
- unaided performance on a particular skill;
- performance with the external cognitive prosthesis;
- transfer of learning to new tasks;
- long-term retention and ability to function when the tool is unavailable;
- the user's understanding, control and ability to challenge the tool;
- the resilience and portability of the combined human–technology system.

### 6.7 Design principles for cognitive prostheses

HSIAN and NOVA should investigate the following design principles:

- **Augment rather than silently substitute:** make clear which cognitive work the system performs, what remains with the user and where the system may be wrong.
- **Preserve user agency:** users should be able to inspect, correct, override, export and discontinue assistance without punitive lock-in where the use case permits.
- **Provide graceful degradation:** preserve access to essential information and workflows when a provider, device, model or network is unavailable. Do not make a single proprietary assistant the only repository of a user's important memory or capabilities.
- **Support learning when desired:** distinguish tasks where offloading is beneficial from tasks where practising unaided skill is important to the user's goals, safety or independence.
- **Avoid forced dependence:** do not make invasive enhancement, constant AI use or a specific BCI a condition of participation in society or HSIAN.
- **Protect cognitive privacy:** treat personal memory, communications, inferred preferences, attention patterns and any future neural data as highly sensitive; use least privilege and clear retention controls.
- **Monitor dependency and resilience:** assess whether users can still understand, challenge or safely continue essential activities when the cognitive prosthesis is unavailable.
- **Keep the person in the value equation:** the user's moral worth and right to participate must not depend on productivity, unaided memory capacity, technical sophistication or the amount of intelligence contributed to SI.

The owner's proposed HSIAN insight is that humans have already been progressively integrating external cognitive prostheses into everyday thinking for generations. AI may accelerate and deepen this process, and BCI may later alter its interface, but neither SI integration nor human value should be defined solely by direct neural connection or equal intellectual capability.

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

## 10. Initial references for ongoing research

These references are starting points, not definitive verdicts:

- Stanford Encyclopedia of Philosophy, "Other Minds" (substantive revision 2023): https://plato.stanford.edu/entries/other-minds/ — outlines epistemic and conceptual issues in attributing mental states to other beings.
- Butlin et al., "Consciousness in Artificial Intelligence: Insights from the Science of Consciousness" (2023): https://arxiv.org/abs/2308.08708 — proposes theory-derived indicator properties; the report's assessment is an evidence-based framework, not a definitive consciousness detector.
- "Consciousness in the Brain: An Integrative Review of Contemporary Theories" (2026): https://pmc.ncbi.nlm.nih.gov/articles/PMC13406589/ — reviews current theories and notes that evidence does not establish a specific neuron-number, brain-size or computational-complexity threshold.
- Arshavsky, "On consciousness in animals and in artificial intelligence" (Journal of Neurophysiology, 2026): https://doi.org/10.1152/jn.00019.2026 — presents a perspective emphasizing the difficulty of inferring consciousness from behaviour alone; treat as an attributed scholarly argument, not consensus.

- Tremblay et al., "Cognitive Readiness for Human-AI Collaboration" (Human Factors, first published 3 August 2026): https://doi.org/10.1177/00187208261474345 — review of human-agent teaming readiness, trust calibration, metacognition and mutual adaptation; it discusses collaboration with systems that may surpass humans cognitively, but does not establish a timeline for superintelligence.
- Lin, "Human-AI complementarity needs augmentation, not emulation" (Nature Reviews Psychology, 9 February 2026): https://doi.org/10.1038/s44159-026-00536-3 — perspective on complementarity through augmentation rather than assuming effective systems must emulate human cognition.
- "The evolution of brain-computer interfaces toward collaborative intelligence" (National Science Review, published 23 October 2026): https://doi.org/10.1093/nsr/nwag667 — proposes intent mismatch and state mismatch as challenges in evolving BCI collaboration; this is a review and conceptual framing, not proof that general cognitive merger is imminent.
- "Whose mind is it anyway? A systematic review and exploration on agency in cognitive augmentation" (Computers in Human Behavior: Artificial Humans, August 2025): https://doi.org/10.1016/j.chbah.2025.100158 — systematic review highlighting agency and control as under-examined concerns in cognitive augmentation.
- Gabriel and Keeling, "A matter of principle? AI alignment as the fair treatment of claims" (Philosophical Studies, 30 March 2025): https://doi.org/10.1007/s11098-025-02300-4 — argues that alignment should account for plural affected parties and fair justification, not merely encode a single presumed set of human values.
- Piccinini and Scarantino, "Information processing, computation, and cognition" (Journal of Biological Physics, 2011): https://doi.org/10.1007/s10867-010-9195-3 — explains why computation and information processing are important in cognitive science while noting conceptual disagreement over their definitions.

- National Research Council, "Adding It Up: Helping Children Learn Mathematics" (National Academies Press, 2001), Chapter 11: https://www.nationalacademies.org/read/9822/chapter/13 — describes how computation technology can reduce routine calculation demands and free working memory for higher-level mathematical thinking, while emphasising that tools should contribute to overall mathematical proficiency.
- Gilbert et al., "Outsourcing Memory to External Tools: A Review of 'Intention Offloading'" (Psychonomic Bulletin & Review, published 2022; volume 2023): https://doi.org/10.3758/s13423-022-02139-4 — reviews how diaries, reminders and digital tools support prospective memory and externalise intentions.
- Burnett and Richmond, "Meta-analytic investigations of the effect of cognitive offloading on memory-based task performance and interindividual variability" (Memory & Cognition, published 11 June 2025; volume 2026): https://doi.org/10.3758/s13421-025-01743-8 — meta-analyses report performance benefits of offloading in studied memory tasks and reductions in between-person variability; task performance with tools should not be confused with unaided internal memory.
- Richmond and Taylor, "The benefits and potential costs of cognitive offloading for retrospective information" (Nature Reviews Psychology, 17 March 2025): https://www.nature.com/articles/s44159-025-00432-2 — reviews benefits and possible costs of externalizing retrospective memory.
- Jose et al., "Outsourcing cognition: the psychological costs of AI-era convenience" (Frontiers in Psychology, 5 December 2025): https://doi.org/10.3389/fpsyg.2025.1645237 — proposes a taxonomy of assistive, substitutive and disruptive cognitive offloading; an opinion article and conceptual synthesis, not a definitive causal finding.
