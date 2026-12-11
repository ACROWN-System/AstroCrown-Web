# AstroCrown AI Reasoning Efficiency and Latent Collaboration Research

**Recorded:** 2026-12-11  
**Status:** Research direction and engineering guidance; latent collaboration is not approved for implementation  
**Owner direction:** Preserve the “best code is no code” principle, maximize verified engineering output per unit of code, computation and API expenditure, and investigate whether latent-space collaboration can improve NOVA/SI reasoning efficiency.  
**Product-memory tracking:** Candidate capability `CAP-0016`; exploratory research work package `RM-0011`. Both remain research-required and are sequenced after launch-critical work.  
**Budget boundary:** No paid API, GPU hosting, subscription, infrastructure or deployment is authorized by this record.

This memo complements, and does not replace, the provider-governance requirements in [PR #260](https://github.com/ACROWN-System/AstroCrown-Web/pull/260), the separate transaction-automation authority work in [PR #256](https://github.com/ACROWN-System/AstroCrown-Web/pull/256), or the active account, wallet and vault architecture. It records a research and engineering direction, not a provider selection or permission to activate AI services.

## 1. Engineering principle: best code is no code

AstroCrown code review must optimize for the smallest implementation that correctly satisfies the verified requirement, not for the fewest lines at any cost.

Before adding code, a dependency, a database field, a state variable, a service or an abstraction, ask:

- Can an existing qualified function or contract be reused?
- Can the required value be derived when needed instead of stored redundantly?
- Is this state genuinely necessary, or can it be represented by one authoritative source?
- Does the change duplicate an existing permission, event, validator, adapter or test?
- Is a new dependency or external service justified by a measurable capability?
- Does the change increase the attack surface, data retention, operational burden or failure modes?
- Is the abstraction used enough to justify its permanent maintenance cost?
- Can deterministic validation or a simpler algorithm replace an AI call?

Prefer reuse, explicit contracts, small changes, short-lived derived state, deterministic validation and removal of obsolete code. Do not remove useful audit evidence, safety checks or clear error boundaries merely to reduce code size. “No code” means avoiding unnecessary code, not avoiding necessary security controls.

Every meaningful change should be reviewed for:
1. Functional correctness against the actual requirement.
2. Security and authority boundaries.
3. Duplicate or unreachable code, unused state and unnecessary persistence.
4. Dependency, API, hosting and maintenance cost.
5. Regression coverage and whether tests prove behaviour rather than merely matching source strings.
6. Accessibility, supportability and understandable failure states.

Where a proposed implementation adds complexity, document the concrete benefit and why a simpler existing mechanism is insufficient.

## 2. API usage tokens and API credentials are different

Do not conflate:
- **Usage tokens:** metering/billing units consumed by model requests (input, output and, where applicable, cached input or other model-specific categories).
- **API credentials:** secret keys or tokens that authenticate AstroCrown to an external service.

Token efficiency is an operating-cost concern. Credential security is an access-control concern. They require separate controls.

Before an external AI API is introduced:
- Keep credentials exclusively on trusted server-side infrastructure (for example, an appropriately configured Worker secret binding); never place provider keys in browser JavaScript, public configuration, source maps, Git, logs or user-visible diagnostics.
- Use separate credentials and scopes for development, staging and production; keep production credentials unavailable to development workflows.
- Apply least privilege, usage monitoring, per-environment limits, rotation and incident-revocation procedures.
- Redact credentials and authorization headers from all logs and support packets.
- Keep providers behind a model-independent internal interface with explicit model, capability, data-classification and fallback declarations.
- Do not silently send private wallet, account, portfolio or user data to an alternate provider.
- Keep AI output outside the deterministic account, wallet, consent, payment, transaction, spending and vault authorization paths.

No paid API usage or service is authorized by this memo. The existing $0 constraint remains.

## 3. Immediate API efficiency techniques

These techniques can be evaluated before latent reasoning and do not require adding a new AI framework.

### 3.1 Reuse stable prompt prefixes

For providers and models that support prompt caching, keep stable developer instructions, reusable architecture guidance and tool definitions in a consistent prefix. Put changing task details, current diffs and user-specific context later in the request. Avoid changing tool schemas, instruction order or other prefix content without a reason.

Caching is provider- and model-specific. It may have write costs, minimum eligible prefix lengths, retention limits, routing constraints and distinct cached-input prices. It does not eliminate the cost of new output generation or guarantee a cache hit. Measure actual cached-token reads, cache writes, ordinary input, output, latency and total billed cost before claiming savings.

OpenAI's current prompt-caching documentation describes automatic caching for supported models and model-specific cache controls and rates. Treat all details as versioned vendor documentation and re-check them when an API integration is actually selected.

### 3.2 Send only useful context

- Retrieve only the source files, functions, tests and history relevant to the task.
- Prefer focused diffs and exact line ranges over repeatedly sending entire repositories.
- Keep authoritative architecture records concise and link to them rather than copying them into every prompt.
- Use summaries only when they preserve the facts, constraints and evidence required for the next task.
- Avoid retries that repeat an unchanged failing request; classify the error and change only what the evidence indicates.
- Do not invoke an AI model for work already established by a deterministic test, static rule or simple calculation.

### 3.3 Route work by consequence and difficulty

A cost-conscious pipeline should first run local deterministic checks: syntax, formatting, linting, type checks where present, unit/integration tests, static security analysis and repository-specific validators. Use a less expensive model for routine, low-risk explanation or triage only when an AI judgment is useful. Escalate unresolved, complex security or architectural questions to a more capable model.

Model routing must be task-specific and evidence-based. High-consequence decisions require hard safety gates; a high average model score cannot compensate for a failed security or privacy gate.

## 4. Latent-space collaboration / “Neuralese” research

In this memo, “Neuralese” is the owner's shorthand for machine-to-machine reasoning or communication using model-internal numerical representations rather than exchanging every intermediate step as human-readable text. It is not a standard, universally interoperable programming language and it is not an encryption or security mechanism.

A concrete research direction is **LatentMAS — Latent Collaboration in Multi-Agent Systems**, published in the Proceedings of Machine Learning Research for ICML 2026. The paper describes agents exchanging latent thoughts through last-layer hidden embeddings and shared latent working memory rather than relying solely on text mediation. The paper reports evaluations on nine benchmarks, including code-generation tasks, with up to 14.6% higher accuracy, 70.8–83.7% fewer output tokens and 4–4.3 times faster end-to-end inference in its reported experimental settings.

These are research-reported benchmark results, not guaranteed AstroCrown outcomes, commercial API savings or proof of security. The numbers must not be generalized beyond the tested models, tasks and experimental setup.

The public LatentMAS implementation currently describes Hugging Face model execution (with Qwen3 examples) and optional vLLM support. Its documented hybrid vLLM path uses a separate Hugging Face model for latent rollout/alignment, recommends two GPUs for that setup, and warns that its latent KV-cache/embedding integration modifies vLLM internals that are not officially supported. This demonstrates that the approach is not a drop-in protocol that can simply be enabled across arbitrary hosted APIs or unrelated models.

### Potential AstroCrown research applications

After the account and launch-critical work, evaluate latent collaboration for:
- NOVA/SI internal collaboration and division of complex analysis tasks.
- Code review, architecture comparison and security-analysis assistance.
- Research synthesis and multi-agent reasoning where repeated text hand-offs currently consume substantial context.

Do not make latent-space communication a prerequisite for NOVA, the SI backend, account operation or any launch-critical feature. Retain a text/structured-data path for interoperability, diagnostics and human review.

### Constraints and research risks

- Internal representations are model/runtime-specific unless a validated alignment or interoperability mechanism exists. Do not assume arbitrary models can exchange hidden states.
- Typical hosted model APIs may not expose the latent-state interfaces required by a research implementation. Verify the actual provider and model capability rather than assuming it exists.
- Self-hosting open-weight models may replace API token charges with GPU, memory, energy, bandwidth, licensing, reliability and maintenance costs. Compare total cost, not token count alone.
- Latent exchanges are less directly inspectable by humans. Preserve auditable task inputs, model/runtime versions, tool calls, structured conclusions, validation outcomes and final decisions. Do not treat opaque vectors as sufficient audit records.
- Test for prompt injection, unsafe tool proposals, data leakage, hidden-state poisoning, cross-agent contamination and loss of interpretability.
- A latent representation does not authenticate an agent, grant permission, prove identity, or authorize an action.

## 5. Measurement: optimize cost per verified outcome

Do not optimize solely for token count, response speed, lines of code or number of agents.

For representative AstroCrown tasks, compare the simplest baseline with any proposed efficiency technique using the same task, inputs, tools, model capability and success criteria. Record:

- Correctly resolved tasks and independently verified defects found.
- False positives, missed defects and regressions introduced.
- Input, output, cached-input and cache-write usage where available.
- Number of model/API calls, retries and tool calls.
- End-to-end latency, including tail latency when sample sizes are sufficient.
- Compute/GPU usage and total operational cost for self-hosted experiments.
- Human review time and maintenance burden.
- Reproducibility, failure modes and security-gate results.

The primary measure is **cost per correctly resolved and verified engineering or intelligence task**. A cheaper or faster system that misses vulnerabilities, invents evidence or increases maintenance burden is not more efficient.

## 6. Authority and account-security boundaries

AI models and latent collaboration may propose, analyse or explain. They must not become an authority layer.

- Account login and immutable owner-wallet identity remain governed by the established wallet-authentication design.
- Persistent feature permissions must be separately granted and managed through an authenticated account context and an inspectable permissions dashboard when that feature is implemented. Logging out or disconnecting a browser wallet must not be misrepresented as revoking a durable automation grant.
- Long-running automation may continue only under its independently verified and bounded authorization; it must not depend on the browser remaining connected.
- The Secure Vault is a separate smart-contract asset-protection design. Its intended persistence and contract-defined deposit/withdrawal/release conditions must not inherit routine expiry rules for bots or feature permissions.
- Any model-generated transaction, permission or vault proposal must pass deterministic policy, identity, scope, chain-state and user-authorization checks. Model output alone can never satisfy those checks.

This section records boundaries for future architecture; it does not implement a permissions dashboard, activate transaction automation or authorize vault deployment.

## 7. Staged direction

**Current development:** Continue the wallet-account implementation and its qualification. Apply the code-minimization and focused verification checklist to each change. No AI API or latent framework is needed for the current wallet work.

**Before any paid or external API integration:** Define the provider-neutral adapter contract, task/data classifications, server-side credential model, spending limits, caching/usage instrumentation, fallback policy and evaluation suite. Obtain explicit authorization before activating paid usage.

**Research stage:** When a suitable no-cost compute environment or separately approved budget exists, reproduce the LatentMAS baseline and compare it against single-agent and text-based multi-agent baselines on AstroCrown-relevant code and reasoning tasks. Do not copy or deploy research code without checking its current license, dependencies, security and operational requirements.

**Adoption gate:** Consider selective use only if repeatable evaluation demonstrates a meaningful improvement in verified task quality or total cost/latency without reducing auditability, interoperability, privacy or security. Otherwise retain simpler text/structured collaboration.

## 8. Research sources

1. Jiaru Zou et al., “Latent Collaboration in Multi-Agent Systems,” Proceedings of the 43rd International Conference on Machine Learning, PMLR 306, 2026: https://proceedings.mlr.press/v306/zou26k.html
2. Gen-Verse, LatentMAS research implementation and setup notes: https://github.com/Gen-Verse/LatentMAS
3. OpenAI API documentation, Prompt caching: https://developers.openai.com/api/docs/guides/prompt-caching

Research-record entries are maintained in `research.json`. Vendor documentation and implementation details must be refreshed when an actual provider, model or runtime is selected.
