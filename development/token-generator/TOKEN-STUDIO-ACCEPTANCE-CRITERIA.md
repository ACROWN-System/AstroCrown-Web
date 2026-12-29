# AstroCrown Token Studio — Product Acceptance Criteria

**Status:** Active product contract and completion checklist  
**Last reviewed:** 2026-12-29  
**Applies to:** Token Studio product design, implementation, verification, public claims and release decisions  
**Authority:** This document defines what “complete Token Studio” means. It does not claim that unchecked or unqualified capabilities are implemented.

## 1. Purpose and product promise

Token Studio is intended to be a persistent, chain-aware workspace in which a user can understand, configure, deploy, launch and manage their own tokens. It is not merely a contract or mint form.

The product must combine:

1. **Low-friction creation:** users can explore, configure and understand a token before being asked to connect a wallet or sign.
2. **NOVA guidance:** translate the user's objective into a chain-correct configuration, explain the consequences and detect contradictions.
3. **Transaction confidence:** show the exact operation, network, signer, destination, authority effects and complete expected cost before asking for a signature.
4. **Project continuity:** preserve the user's project context and make it easy to return, resume, inspect and manage work without starting over.
5. **Lifecycle completion:** support verified deployment and meaningful post-deployment management, with genuine external liquidity/launch integrations where advertised.

A user must retain control of their wallet, token, keys, authority decisions and portable project information. Loyalty must come from accumulated usefulness, clarity and trust—not lock-in, hidden dependencies or obstruction.

Competitive excellence and community-oriented impact are complementary product objectives. Token Studio must compete on product quality while solving validated problems for creators, holders and blockchain communities. Community value must strengthen the product, not excuse an inferior experience or create unnecessary delays to the first usable release.

Competitive excellence and community-oriented impact are complementary product objectives. Token Studio must compete on product quality while solving validated problems for creators, holders and blockchain communities. Community value must strengthen the product, not excuse an inferior experience or create unnecessary delays to the first usable release.

This document is the acceptance contract for the full product target. A capability may be released earlier only as a clearly scoped, honestly described release whose enabled network/action matrix has passed its own gates. A narrower release must not be described as the complete Token Studio.

## 2. Product priorities and governing sequence

The following order is mandatory and must be preserved in future planning:

1. **Acceptance criteria first:** maintain this document as the active, testable definition of Token Studio completion. Keep public-launch blockers distinct from later enhancements, and update it whenever a product decision materially changes scope.
2. **Continue Token Studio implementation:** build and qualify the guided creation experience, project continuity, wallet-role management, NOVA assistance, transparent transaction review, token management and safe recovery. Keep progressing on work that does not require live Mainnet credentials; do not declare the full product finished until its completion gates pass.
3. **Mainnet provider qualification and live verification:** configure the private Alchemy Mainnet endpoint only when the gateway and its qualification plan are ready. Alchemy Free is an evaluation/qualification candidate, not an assumed production SLA or permanent production commitment. Store the endpoint only as the Worker secret `TOKEN_STUDIO_SOLANA_MAINNET_RPC_URL`; then obtain the user's explicit staging-deployment authorization before any staging deployment or live staging verification.
4. **Production-readiness assessment:** qualify every advertised chain/network/action combination end to end, including deployment, management, security, recovery, operations and any advertised real liquidity integration. Record evidence and unresolved blockers.
5. **Website Studio only afterward:** Website Studio remains a discovery placeholder. Do not implement its builder or divert Token Studio engineering to it until Token Studio meets this document's full-completion criteria and the production-readiness assessment is accepted.

A provider configuration task must not displace useful Token Studio implementation work that can proceed without live credentials. A code merge is not a staging deployment. No staging or production workflow, secret change, paid provider activation, new paid infrastructure, production resource or production D1 change is authorized by this document.

## 3. Target user journey and experience

### 3.1 Explore before connecting

- [ ] A visitor can inspect supported chains, environments, token standards, templates, capabilities, limitations and indicative fees without connecting a wallet.
- [ ] A visitor can configure a draft and inspect NOVA's explanation, source/instruction preview and estimated requirements before a wallet connection.
- [ ] Account authentication is requested only for an operation that requires an authenticated AstroCrown service, saved account workspace or protected backend. A wallet connection is requested only when a wallet-dependent operation needs it.
- [ ] No passive page load, refresh, mode switch or navigation causes an unsolicited wallet permission prompt, signature, transaction, payment or provider charge.
- [ ] The default journey is a guided sequence with progressive disclosure. Advanced capabilities remain discoverable in Advanced Tools; the default path is not overloaded with every chain-specific option.
- [ ] Information controls are keyboard- and touch-accessible and do not depend on hover alone.

### 3.2 Guided creation flow

The default guided flow covers:

1. Network, environment and token purpose.
2. Wallet and role selection when needed.
3. Token identity: name, symbol, supply and chain-appropriate decimals.
4. Token behaviour, authorities, restrictions and optional extensions.
5. Artwork, metadata, compatibility and hosting choices.
6. Review, full cost/fee breakdown, signing and deployment.

- [ ] Each step explains why requested information matters and validates it before the user advances.
- [ ] The interface adapts to the selected chain's actual standard; it never presents a universal field as if every chain implements it identically.
- [ ] The user can return to prior steps without losing valid configuration.
- [ ] Errors identify the affected setting and a safe correction, rather than forcing the user to restart the project.

## 4. Project continuity and user control

### 4.1 Persistent workspace

- [ ] A user can save multiple named token projects and resume them after navigation, refresh, sign-out/sign-in and a later visit.
- [ ] A project records its network/environment, token configuration, selected options, NOVA decisions/explanations, quote versions, deployment state, transaction references, authority choices, metadata references and outstanding tasks.
- [ ] The workspace distinguishes drafts, prepared transactions, signed/pending transactions, confirmed deployments, failed operations and imported assets.
- [ ] A draft is never represented as deployed, and a submitted transaction is never represented as finalized without independent verification.
- [x] Before a DevNet creation signature is requested, the exact current configuration is saved into the active named project. After finality and mint, metadata, supply, authority and recipient readback all pass, that project records the public mint/signature/finalized slot and token, signer, recipient, authority and metadata references. The project ID survives the pre-broadcast recovery path; the recovery record is retained until the link is saved, and only independently verified results create it. Duplicating a project does not copy deployment links. Stored references are historical and require fresh inspection for current chain state.
- [x] Browser-local project records can be renamed, duplicated, reversibly archived/restored and deleted with clear consequences. This completes only local project-record lifecycle controls; it does not claim cross-device/account persistence.
- [ ] Project persistence is designed and tested for privacy, ownership, data isolation, deletion, backup and recovery. Browser-local persistence may support an explicitly labelled local-draft mode, but it does not satisfy cross-device/account continuity.
- [ ] Account-backed project persistence uses the simplest sound architecture. The existing Account database may be reused when appropriate, with an explicitly reviewed account-scoped authorization and data boundary; a separate database is not assumed. Do not make schema, migration or resource changes without separate authorization.
- [x] Users can export and restore a portable Token Blueprint without needing AstroCrown hosting or an AstroCrown subscription to interpret their own project data. The current validated blueprint contains project configuration only, not wallet credentials or signing authority.

### 4.2 Import and external assets

- [ ] Users can add a token created outside AstroCrown by providing its chain/network and mint/contract identifier.
- [ ] Token Studio independently verifies the identifier and reads supported on-chain identity, supply, metadata and authority information before displaying it as verified.
- [ ] Imported assets are clearly distinguished from tokens deployed through Token Studio.
- [ ] Imported-token management is read-only unless the user proves current authority for the specific action through a live, selected wallet and the chain-specific authorization checks.
- [ ] An imported token is never silently claimed, modified, migrated or made dependent on AstroCrown.

## 5. Shared Account and wallet-role contract

- [ ] The AstroCrown Account dashboard provides a Token Studio card that opens the workspace and displays selected useful live Token Studio information; it uses the canonical Account connection and feature access where needed.

- [ ] Token Studio reuses the canonical AstroCrown Account and Wallet session; it does not build a parallel wallet-permission or account-identity system.
- [ ] The immutable Account owner identity, linked wallets, currently live authorized provider accounts and operation-specific selected signer are distinct concepts in code and UI.
- [ ] The UI separately identifies, where applicable, the payment wallet, transaction signer, initial token recipient, mint authority, freeze authority, metadata update authority and liquidity-provider wallet.
- [ ] The user explicitly confirms each role. Sensible defaults may be suggested, but must not silently collapse different roles into one identity.
- [ ] A stored address or wallet-session metadata value is never treated as proof of current provider permission, account ownership or signing capability.
- [ ] The selected signer is revalidated for the exact chain/network and live provider account immediately before preparation and signing.
- [ ] Clearing or changing Token Studio's selected wallet does not disconnect or revoke the shared AstroCrown Account wallet session.
- [ ] Account login is not transaction authorization. Each consequential transaction or payment has its own explicit review and approval.
- [ ] No private key, seed phrase or wallet recovery secret is requested, generated, stored or transmitted by Token Studio.

## 6. NOVA assistance and Live Token Composer

- [ ] NOVA can take a user-stated objective (for example, fixed supply, retained metadata control or restricted minting) and map it to a verified, chain-specific configuration.
- [ ] NOVA explains the effect, risks, reversibility and practical consequences of each material authority or token-behaviour choice in plain language.
- [ ] NOVA detects incompatible requirements, impossible combinations, unsupported standards and settings that would undermine the user's stated objective.
- [ ] NOVA never silently changes token economics, decimals, supply, authorities, metadata profile or network to make another feature appear available.
- [ ] Recommendations identify whether they are protocol facts, verified compatibility evidence, a user choice or an unverified suggestion.
- [ ] The Live Token Composer shows the actual chain-specific source, instruction plan or issuance blueprint appropriate to the selected standard. It must not fabricate Solidity source for a Solana program that already exists, nor show EVM-style contract source for a Bitcoin UTXO issuance process.
- [ ] Configuration changes update the preview deterministically; highlighted/animated changes correspond to actual generated output.
- [ ] The preview is labelled accurately as source, reference blueprint, instruction plan or executable artifact. It must not imply that a non-executable preview can itself be deployed.
- [ ] Users can inspect the complete relevant output and export the configuration/blueprint. Premium authoring features may be paid, but public on-chain bytecode/source and evidence must not be falsely described as secret or uncopyable.

### 6.1 GOFAI-first self-service help, feedback and technical issue reporting

- [ ] Token Studio provides an in-product self-service help chat that explains the actual shipped interface, current supported capabilities, network/action limitations, project workflows, wallet roles, costs and safe recovery steps.
- [ ] The default help path uses first-party GOFAI capabilities where an operational, qualified runtime exists, together with a curated, versioned Token Studio knowledge base, machine-readable capability information and deterministic guidance. The help path remains useful without an external AI/SI API and must not claim to have invoked GOFAI or a model when it has not.
- [ ] Answers are grounded in current Token Studio documentation and capability state. The assistant identifies uncertainty, asks a relevant follow-up only when necessary, and directs users to the applicable workflow or verified source rather than inventing unavailable features.
- [ ] External AI/SI APIs are disabled by default and are optional only after their genuinely free eligibility, quotas, privacy/data handling, retention, commercial terms and technical constraints are verified. No card, billing activation, paid upgrade, paid failover or automatic provider substitution is permitted. A free-quota limit or provider outage must disable that optional path without disabling deterministic help.
- [ ] External AI/SI receives no wallet secrets, recovery material, Account credentials, transaction-signing material, private project content or unnecessary personal information. Any permitted request is minimized and sanitized, with clear disclosure and user consent where user content is transmitted.
- [ ] The help assistant cannot connect or disconnect a wallet, request a signature, prepare or submit a transaction, alter token configuration, change authorities, pay for a service, or take another consequential action on the user's behalf. It may guide the user to a clearly identified control, but the user remains in control of each operation.
- [ ] After a help interaction, the assistant may ask for a simple satisfaction rating and whether the user's problem was resolved. Both are optional and must not obstruct the user or the token workflow.
- [ ] A low satisfaction rating or an unresolved question is product-quality feedback, not automatically a technical ticket, human-support request or evidence of a platform defect. The assistant must distinguish missing guidance, user preference, unsupported capability, user-side setup and a possible AstroCrown fault.
- [ ] Conversation review for product/knowledge-base improvement is disclosed and consent-based. Collect only the minimum relevant information, provide a way to decline, restrict access and retention, and do not silently use private conversations as model-training data.
- [ ] An internal technical issue report is appropriate only when there is a credible actual or possible AstroCrown-side bug, malfunction, service failure, incorrect platform behavior or reproducible integration fault. The report contains a concise problem summary and only necessary, user-approved diagnostics such as a sanitized error code, affected feature, network/mode, application version and relevant public transaction reference.
- [ ] Internal technical reports are engineering signals, not consumer support tickets. Token Studio does not promise staffed chat, a human handoff, a response time, a support SLA or individual customer follow-up for ordinary questions.
- [ ] A technical report is described as submitted only after an authorized, working internal intake destination confirms receipt. Until such a zero-cost destination is implemented and qualified, the interface must not claim that a report was sent, create a fictitious ticket reference, or transmit raw conversations to an unrelated service.
- [ ] Help, feedback and technical-report collection must not introduce paid infrastructure, a new provider subscription, automatic billing, or a new database/schema/resource without the applicable separate authorization. Use existing infrastructure only after a documented privacy/security and ownership review establishes that it is appropriate.

## 7. Pricing, quotes and service fulfilment

- [ ] Before any paid action, the user receives an itemized, time-bounded quote covering the complete selected AstroCrown service.
- [ ] AstroCrown's fixed service prices, provider/fulfilment costs and the user's direct network gas/rent/protocol fees are kept conceptually and visibly separate.
- [ ] The wallet review displays current network fees, required rent/account funding, transaction cost, balance and quote/blockhash expiry where applicable.
- [ ] Missing, stale or unqualified pricing is shown as unavailable/pending and blocks purchase; it is never treated as zero.
- [ ] Optional artwork, animation, metadata publication/hosting, directory submission, liquidity/exchange integration and managed continuity are opt-in and separately described.
- [ ] Logo and animation choices are restricted to formats supported by the selected chain's actual metadata standard. Compatibility claims distinguish official documentation, directly tested wallet behaviour, partial evidence and unknown support.
- [ ] The customer pays AstroCrown the complete approved service price before supplier procurement or fulfilment begins. Supplier payments are AstroCrown's internal fulfilment expense, not an assumed separate customer charge or a pre-funding obligation.
- [ ] The quote covers any backup/failover path the user has authorized. Automated retry/failover must stay within the approved scope and spending cap, prevent duplicate purchases and reconcile ambiguous first-provider outcomes before trying another provider.
- [ ] No provider, paid plan, API subscription, storage, hosting, domain, checkout or paid capacity is activated without a qualified quote, customer prepayment where applicable and the required explicit authorization.
- [ ] Free/core creation and management remain distinguishable from optional paid identity and managed services. A paid-service lapse must not take ownership of a token away, invalidate its on-chain state or destroy canonical permanent publication.

## 8. Deployment, transaction safety and recovery

For every enabled chain/network adapter:

- [ ] Network identity is verified against the correct official chain/network identifier; user-supplied RPC endpoints and public shared production RPC fallbacks cannot bypass the approved gateway.
- [ ] The adapter uses pinned, reviewed chain SDK/program versions and documents supported token standards and their limitations.
- [ ] Token values, supply, decimals, authorities, recipients, program/contract addresses and transaction instructions are validated against protocol constraints.
- [ ] Preparation performs supported simulation/preflight, fee/rent/balance estimation and transaction-size/encoding checks before signing.
- [ ] The review states the exact chain/network, token configuration, signer, recipient, programs/contracts, transaction sequence, fees and authority consequences.
- [ ] No signing is requested until the user takes a clear, action-specific final approval.
- [ ] A signed payload is semantically validated before backend submission. No general-purpose arbitrary signed-transaction relay is exposed.
- [ ] Submission, retry, timeout, finality and reconciliation logic are idempotent or otherwise protected against duplicate issuance.
- [ ] Pending/signed/submitted/finalized states survive refresh, navigation and session expiry without falsely claiming success.
- [ ] After confirmation, Token Studio independently reads the chain and verifies the deployed mint/contract, supply, decimals, recipient allocation, metadata and authority state against the reviewed configuration.
- [ ] User rejection, insufficient funds, RPC outage, quota exhaustion, stale blockhash/nonce, dropped transaction, partial failure, rate limiting and finality timeout have tested recovery paths.
- [ ] After an ambiguous submission, Token Studio reconciles the exact signature/transaction before allowing retry or any alternate provider. It must not create a duplicate token because a response was lost.
- [ ] Provider outage or quota exhaustion fails closed with a useful message. There is no automatic paid upgrade, unapproved alternate provider, public RPC fallback or hidden spending.
- [ ] Production operations have alerting, abuse/rate-limit controls, secret rotation, incident response and rollback/recovery procedures. The Token Studio help path is self-service; technical-defect intake is enabled only when its authorized internal destination is operational. No staffed consumer-support promise is implied.

## 9. Post-deployment token management

- [ ] Each deployed or imported token has a persistent project page showing verified chain/network, mint/contract, explorer links, supply, available balance data, metadata status, authority status and transaction history where supported.
- [ ] Token state is refreshed from the chain with clear timestamps and stale/unavailable indicators; locally cached information is not presented as live chain truth.
- [x] First-phase Solana DevNet imported-mint inspection supports Classic SPL Token only, verifies the fixed DevNet identity and finalized mint state, distinguishes Metaplex metadata status, and persists/export-imports only public mint references. This does not yet satisfy the full persistent managed-token page or balance/history/management-action requirements.
- [x] The browser-local asset reference library is network-scoped for Solana DevNet and Mainnet Beta. The same mint address may be stored separately on both networks; the existing version-1 DevNet-only reference archive remains compatible, and importing/exporting references does not cache chain state.
- [x] A provider-gated Solana Mainnet Beta Classic SPL mint/Metaplex inspection path is integrated into the Asset Workspace. It requires explicit Mainnet identity verification and the same current authenticated Account workspace, uses the bounded authenticated Worker read client at finalized commitment, validates Classic SPL and Metaplex program ownership, and exposes no wallet or write operation. This is code-level integration and mocked-test coverage only; the private provider is not configured and no live Mainnet result is claimed.
- [ ] Qualify live Mainnet mint inspection after the private provider endpoint has been configured and authorized for staging verification. Confirm the Account identity gate, finalized mint/metadata reads, unsupported-program and malformed-account handling, cancellation, stale-result invalidation, provider failure, quotas and response accuracy against a controlled public Classic SPL mint. Mainnet owner-token-account balance lookup remains a separate acceptance item requiring a separately reviewed Worker allowlist extension and tests.
- [x] Read-only balance lookup for a user-supplied public Solana DevNet owner address and one previously verified Classic SPL mint uses finalized `jsonParsed` token-account data, validates owner/mint/program/decimals and every raw amount, sums with `BigInt`, shows per-account public address/balance/state plus slot/time, reports no-account as zero, and withholds malformed or inconsistent results. It does not use an earlier mutable mint-supply snapshot as an upper bound for the current balance. No wallet, signature, write transaction or persisted balance cache is involved.
- [ ] Supported management actions may include minting, burning, pausing/freezing, authority revocation/transfer, metadata updates and supported extensions. Availability is determined by the actual token standard, current authority and chain adapter.
- [x] First DevNet management action: add supply to a previously verified Classic SPL mint only when the selected live Wallet Standard signer matches the current mint authority. Review includes exact amount/base units, current/expected supply, recipient, ATA state/rent, network fee, signer balance and quote expiry. Pre-sign checks revalidate authority, supply, ATA and balance; post-sign recovery is persisted before broadcast, and the finalized instruction, mint and recipient token account are independently verified. Create and additional-mint writes share cross-tab locking and recovery gates. If signature status and finalized transaction history are both unavailable, blockhash expiry alone never unlocks an additional mint; recovery remains unknown and write-locked until the transaction is found and verified or a finalized on-chain failure is reported. If the live wallet session changes after signing but before the only RPC broadcast call, a persisted and read-back-verified `submissionDisposition: "not-submitted"` marker records that no RPC submission occurred and permits safe lock release after reload; failure to save that marker keeps the original record locked. No Mainnet, Token-2022, burn, freeze, authority change or metadata write capability is implied.
- [ ] Every management operation has the same exact review, explicit approval, safe submission, finality and independent readback requirements as creation.
- [ ] Irreversible changes require a separate consequence explanation and explicit acknowledgement.
- [ ] Token Studio explains when an action is impossible because authority has been revoked, the connected wallet is not the authority, the token standard does not support it, or the chain cannot safely perform it.
- [ ] The project history records what changed, when, on which network, by which signer and with which transaction reference, without logging secrets.

## 10. Liquidity, exchange and launch journey

- [ ] The local constant-product liquidity simulator is always labelled as a simulation using virtual reserves. It is never represented as a real quote, pool, market price, swap route or executable trade.
- [ ] A real DEX integration is enabled only after the exact venue/program is independently qualified on the exact network. Wallet support alone is not evidence that a DEX program or pool exists on that network.
- [ ] Before pool creation or liquidity provision, Token Studio validates the token mint/contract, decimals, quote asset, pool type, venue, initial ratio, user-provided amounts, fees, slippage/price impact, required approvals/rent and transaction sequence.
- [ ] The user sees the economic consequences and all required approvals before signing. Token Studio does not silently change taxes, transfer restrictions, authorities or token settings to force compatibility.
- [ ] Pool creation and liquidity addition are separate, explicit actions where the venue requires them. The resulting pool and state are independently read back and verified.
- [ ] Swap execution, routing and pool management are only advertised when the actual integration, quote source, transaction review and recovery path are live and qualified.
- [ ] The interface distinguishes token deployment, metadata/registry submission, pool creation, liquidity provision, exchange listing and actual tradability. None is implied by another.
- [ ] For full Token Studio completion, at least one real end-to-end launch/liquidity path must be qualified for the first production chain, including a corresponding test-network qualification and the production venue path. The user may still create a token without buying or using liquidity services.
- [ ] Where no venue is qualified, the user receives an honest status and can export the token/project data without being steered into a fictitious or unavailable integration.

## 11. Chain and environment qualification

Token Studio is multi-chain by architecture, but it must never turn a candidate list into a support promise.

### Initial qualification target

- **Solana DevNet:** maintain the implemented Classic SPL Token + Metaplex path and complete its current-source staging/live qualification, with its own network identity, RPC, signer, fees, recovery and independent readback.
- **Solana Mainnet:** complete an independent production path for real token creation and management. A successful read-only genesis check is not issuance readiness.
- **Solana Testnet:** qualify separately before enabling it. Do not silently substitute DevNet or Mainnet. It is not required to claim DevNet or Mainnet capability.
- **EVM networks, TRON and Bitcoin-related assets:** remain candidates until each chain's standard and adapter are individually qualified. Ethereum compatibility does not automatically qualify BNB Chain, Polygon or Avalanche. Bitcoin asset issuance is a distinct UTXO-specific design, not an ERC-20/SPL deployment.

### Per-adapter evidence

- [ ] Supported chain/network IDs, official RPC identity, token program/contract standard and address rules.
- [ ] Supported wallet providers, live account/network detection, signing contract and user-facing role selection.
- [ ] Valid supply/decimal bounds, token configuration, authorities and optional standard extensions.
- [ ] Metadata schema, media formats, explorer support and wallet/platform compatibility evidence.
- [ ] Transaction preparation, simulation/preflight, fees, rent, signing, submission, finality and readback.
- [ ] Management operations and authority-dependent negative cases.
- [ ] Test-network and production-network behaviour qualified independently.
- [ ] Outage, quota, abuse, duplicate-submission and uncertain-result recovery verified.
- [ ] Security review, dependency/SBOM checks, browser compatibility, accessibility, monitoring and operations evidence.
- [ ] Public support matrix and user-facing descriptions match the tested capability exactly.

## 12. Security, privacy and quality verification

- [ ] Apply the repository's development/audit convention and its NIST SSDF, OWASP ASVS v5.0.0 and ISO/IEC 25010:2023 reference points where applicable. These references do not imply certification.
- [ ] Threat-model the browser, wallet provider, Account session, Worker gateway, RPC provider, transaction builder, project persistence, metadata inputs, DEX integration and any paid-provider workflow.
- [ ] Validate all untrusted input at the boundary; enforce request/response size limits, timeouts, cancellation, same-origin/authentication checks, rate limits and strict RPC method/parameter allowlists.
- [ ] Keep provider secrets server-side; exclude them from browser bundles, source maps, URLs, logs, Git history and artifacts.
- [ ] Test authorization boundaries, cross-account project isolation, CSRF/origin controls, XSS/content handling, replay/duplicate submission, race conditions and session-expiry behaviour.
- [ ] Lock and audit dependencies; review chain SDK and smart-contract/program assumptions; record security advisories and upgrade policy.
- [ ] CI uses deterministic fixtures and synthetic wallets for repeatable tests. CI must not hold real user keys, submit real token deployments or depend on live market/provider services for ordinary tests.
- [ ] Live staging or production tests are separate, explicitly authorized operations with isolated test assets and documented rollback/recovery.
- [ ] Accessibility and browser tests cover keyboard, touch, screen-reader labels, responsive layouts, errors and confirmation dialogs.
- [ ] No critical/high unresolved security findings remain for the exact release scope. All lower-severity findings have an owner, rationale and approved disposition.
- [ ] A completed audit records evidence, limitations, unresolved risks and re-test results. A green CI run alone is not proof of production readiness.

## 13. Competitive advantage and usability evidence

The product must demonstrate meaningful user preference through measured friction reduction, not slogans or unverified comparisons.

- [ ] Maintain an explicit candidate competitor set for reproducible benchmarking: Smithii, Bitbond Token Tool, PinkSale, CoinFactory and CreateMyToken. This is a selected research cohort, not a verified popularity or market-share ranking; record the selection rationale, dated primary-source register and task scope in `COMPETITIVE-BENCHMARK.md` before claiming benchmark coverage.
- [ ] Measure completion time, steps, external site/context switches, repeated data entry, wallet prompts, unclear decisions, unexpected costs, errors, recovery and confidence after completion.
- [ ] Test a first-time flow where a user can explore and configure before connecting a wallet.
- [ ] Test a return flow where a user reopens a saved project and continues without reconstructing configuration or re-entering known information.
- [ ] Test an imported external token and distinguish read-only information from actions the connected authority can actually perform.
- [ ] Test that an ambiguous or failed transaction can be understood and safely reconciled without duplicate deployment.
- [ ] Test that users understand which operations are on-chain, simulated, off-chain, paid, irreversible or unsupported before they proceed.
- [ ] Record research findings and choose measurable target thresholds before running comparative studies; do not invent performance claims or imply the competitor exercise proves market leadership.
- [ ] Resolve observed friction where it is within AstroCrown's control without introducing hidden dependencies, dark patterns or forced lock-in.

### 13.1 Community friction and ecosystem impact

Token Studio must create value beyond the token creator's initial deployment. Community-oriented capabilities are product differentiators and should be designed around demonstrated creator, holder, moderator and ecosystem-developer needs.

- [ ] Maintain a prioritized community-friction register. Each entry identifies the affected persona, observed problem, evidence/source, frequency or severity where measured, current workaround, proposed intervention, expected outcome, validation method and owner.
- [ ] Distinguish validated user problems from internal hypotheses. Do not describe a problem as widespread or solved until user research, support evidence, public research or reproducible workflow analysis supports that claim.
- [ ] Validate proposed community features with relevant participants (including creators, token holders, community operators and ecosystem developers as appropriate) before expanding scope. Record dissenting evidence and cases where an existing ecosystem tool already solves the problem better.
- [ ] Develop a **Token Transparency Passport** as a differentiated community-facing capability. Its public view must separate: (a) facts independently read and verified from the selected chain, (b) disclosures supplied by the creator, and (c) unknown, unavailable or stale information. It must show its network, observation time/slot, source references and verification limitations.
- [ ] The Token Transparency Passport must support, where the selected token standard and available data permit, token identity, program/contract, supply, decimals, current authorities, metadata status, relevant authority or configuration changes, disclosed team/treasury allocations, and links to independently verifiable vesting or liquidity records. Unsupported fields are omitted or explicitly marked unknown, never inferred.
- [ ] The Passport must not label a token, creator, pool or project as safe, audited, endorsed, legitimate or investment-worthy merely because checks pass. It is an evidence and disclosure view, not a risk guarantee, rating, certification or substitute for independent research.
- [ ] Creator-supplied allocations, team wallets, vesting plans and project claims are clearly labelled as disclosures unless their underlying state is independently verified. Holder concentration and liquidity metrics must state coverage, exclusions, timestamp and data-source limitations.
- [ ] Provide at least one useful community-facing read-only capability without requiring visitors to connect a wallet or create an AstroCrown Account, subject to reasonable abuse controls and infrastructure limits. Do not expose private project information or unnecessary personal data.
- [ ] Community workflows such as distribution, vesting, snapshots, treasury visibility and launch/liquidity operations are added only when the relevant chain adapter and external protocol are independently qualified. Integrate established ecosystem infrastructure when it is the better solution; do not build a weaker substitute merely to claim feature ownership.
- [ ] Community-facing features preserve user control, portability and non-custodial operation. They do not force users to move assets, revoke authorities, disclose private information or adopt AstroCrown as a permanent dependency.
- [ ] Measure outcomes rather than activity alone. Suitable measures include successful verified workflows, time and steps saved, avoidable configuration or transaction errors, user understanding of authority choices, use of transparency reports, repeat project management, community education use and reproducible ecosystem integrations.
- [ ] Adoption reporting distinguishes visits, account registrations, wallet connections, first meaningful workflow completion, repeat use and community-level use. Do not count bots, duplicate activity, internal tests, faucet requests or uncompleted drafts as genuine product adoption.
- [ ] Publish only aggregated, privacy-conscious impact metrics with a documented counting method. Do not publish wallet-to-person mappings, private project information or identifiable user research without explicit authorization.
- [ ] Maintain a dated ecosystem contribution pack for relevant blockchain teams: product capability matrix, reproducible demonstrations, security and network qualification evidence, useful open-source contributions, community-impact measures, known limitations and a clear request. Ecosystem recognition, recommendation, grants or partnership must never be presented as guaranteed.
- [ ] Free community resources and open-source contributions are evaluated for genuine public value and sustainable operating cost. Do not promise unlimited free services, an SLA or ecosystem endorsement.

### 13.2 First-month adoption and ecosystem recognition

Several thousand genuine first-month adoptions is an ambitious launch objective, not a guaranteed result or a reason to inflate metrics.

- [ ] Define a meaningful activation event for every launch cohort. Examples include a successfully verified token deployment, a completed supported token-management action, an independently verified external-asset inspection, or a published Transparency Passport based on verified public data. A visit, registration, wallet connection, simulated transaction or unfinished draft alone is not activation.
- [ ] Establish a measurable funnel before launch: qualified reach, product visits, first useful workflow, successful completion, repeat use and referred/community-sourced use.
- [ ] Validate acquisition assumptions through named, permission-respecting channels such as developer communities, ecosystem groups, workshops, documentation, integrations and partner referrals. Record channel-specific conversion and retention rather than assuming community announcements translate into adoption.
- [ ] Do not purchase fake engagement, manufacture transaction volume, use sybil accounts, imply organic endorsement where content is sponsored, or pressure community administrators for recommendations.
- [ ] Approach ecosystem teams with demonstrated product quality and community contribution. Requests for listing, recommendation, grants or collaboration must be specific, evidence-backed and respectful of each team's process.
- [ ] A first-month target is reviewed against real results and revised transparently. Missing the target triggers funnel diagnosis and product/channel improvements, not deceptive reporting or unsafe loosening of verification.

### 13.3 Relationship to staged delivery

- [ ] Community-impact requirements are part of the long-term competitive product contract, but they do not automatically block the existing DevNet staging deployment or its real-wallet/live-RPC qualification.
- [ ] Maintain a separately labelled initial operational release scope and a full competitive-product scope. A narrower release must accurately disclose its supported networks, actions and missing community features; it must not be advertised as the complete Token Studio.
- [ ] Do not delay the first usable release to implement the entire Transparency Passport, every distribution tool, all competitor features or all ecosystem partnerships. Build these capabilities incrementally against validated needs while preserving the full-product ambition.
- [ ] The first public Mainnet release remains gated by operational Mainnet readiness for every capability advertised as available. DevNet test success does not replace required Mainnet provider and transaction-path qualification.

### 13.1 Community friction and ecosystem impact

Token Studio must create value beyond the token creator's initial deployment. Community-oriented capabilities are product differentiators and should be designed around demonstrated creator, holder, moderator and ecosystem-developer needs.

- [ ] Maintain a prioritized community-friction register. Each entry identifies the affected persona, observed problem, evidence/source, frequency or severity where measured, current workaround, proposed intervention, expected outcome, validation method and owner.
- [ ] Distinguish validated user problems from internal hypotheses. Do not describe a problem as widespread or solved until user research, support evidence, public research or reproducible workflow analysis supports that claim.
- [ ] Validate proposed community features with relevant participants (including creators, token holders, community operators and ecosystem developers as appropriate) before expanding scope. Record dissenting evidence and cases where an existing ecosystem tool already solves the problem better.
- [ ] Develop a **Token Transparency Passport** as a differentiated community-facing capability. Its public view must separate: (a) facts independently read and verified from the selected chain, (b) disclosures supplied by the creator, and (c) unknown, unavailable or stale information. It must show its network, observation time/slot, source references and verification limitations.
- [ ] The Token Transparency Passport must support, where the selected token standard and available data permit, token identity, program/contract, supply, decimals, current authorities, metadata status, relevant authority or configuration changes, disclosed team/treasury allocations, and links to independently verifiable vesting or liquidity records. Unsupported fields are omitted or explicitly marked unknown, never inferred.
- [ ] The Passport must not label a token, creator, pool or project as safe, audited, endorsed, legitimate or investment-worthy merely because checks pass. It is an evidence and disclosure view, not a risk guarantee, rating, certification or substitute for independent research.
- [ ] Creator-supplied allocations, team wallets, vesting plans and project claims are clearly labelled as disclosures unless their underlying state is independently verified. Holder concentration and liquidity metrics must state coverage, exclusions, timestamp and data-source limitations.
- [ ] Provide at least one useful community-facing read-only capability without requiring visitors to connect a wallet or create an AstroCrown Account, subject to reasonable abuse controls and infrastructure limits. Do not expose private project information or unnecessary personal data.
- [ ] Community workflows such as distribution, vesting, snapshots, treasury visibility and launch/liquidity operations are added only when the relevant chain adapter and external protocol are independently qualified. Integrate established ecosystem infrastructure when it is the better solution; do not build a weaker substitute merely to claim feature ownership.
- [ ] Community-facing features preserve user control, portability and non-custodial operation. They do not force users to move assets, revoke authorities, disclose private information or adopt AstroCrown as a permanent dependency.
- [ ] Measure outcomes rather than activity alone. Suitable measures include successful verified workflows, time and steps saved, avoidable configuration or transaction errors, user understanding of authority choices, use of transparency reports, repeat project management, community education use and reproducible ecosystem integrations.
- [ ] Adoption reporting distinguishes visits, account registrations, wallet connections, first meaningful workflow completion, repeat use and community-level use. Do not count bots, duplicate activity, internal tests, faucet requests or uncompleted drafts as genuine product adoption.
- [ ] Publish only aggregated, privacy-conscious impact metrics with a documented counting method. Do not publish wallet-to-person mappings, private project information or identifiable user research without explicit authorization.
- [ ] Maintain a dated ecosystem contribution pack for relevant blockchain teams: product capability matrix, reproducible demonstrations, security and network qualification evidence, useful open-source contributions, community-impact measures, known limitations and a clear request. Ecosystem recognition, recommendation, grants or partnership must never be presented as guaranteed.
- [ ] Free community resources and open-source contributions are evaluated for genuine public value and sustainable operating cost. Do not promise unlimited free services, an SLA or ecosystem endorsement.

### 13.2 First-month adoption and ecosystem recognition

Several thousand genuine first-month adoptions is an ambitious launch objective, not a guaranteed result or a reason to inflate metrics.

- [ ] Define a meaningful activation event for every launch cohort. Examples include a successfully verified token deployment, a completed supported token-management action, an independently verified external-asset inspection, or a published Transparency Passport based on verified public data. A visit, registration, wallet connection, simulated transaction or unfinished draft alone is not activation.
- [ ] Establish a measurable funnel before launch: qualified reach, product visits, first useful workflow, successful completion, repeat use and referred/community-sourced use.
- [ ] Validate acquisition assumptions through named, permission-respecting channels such as developer communities, ecosystem groups, workshops, documentation, integrations and partner referrals. Record channel-specific conversion and retention rather than assuming community announcements translate into adoption.
- [ ] Do not purchase fake engagement, manufacture transaction volume, use sybil accounts, imply organic endorsement where content is sponsored, or pressure community administrators for recommendations.
- [ ] Approach ecosystem teams with demonstrated product quality and community contribution. Requests for listing, recommendation, grants or collaboration must be specific, evidence-backed and respectful of each team's process.
- [ ] A first-month target is reviewed against real results and revised transparently. Missing the target triggers funnel diagnosis and product/channel improvements, not deceptive reporting or unsafe loosening of verification.

### 13.3 Relationship to staged delivery

- [ ] Community-impact requirements are part of the long-term competitive product contract, but they do not automatically block the existing DevNet staging deployment or its real-wallet/live-RPC qualification.
- [ ] Maintain a separately labelled initial operational release scope and a full competitive-product scope. A narrower release must accurately disclose its supported networks, actions and missing community features; it must not be advertised as the complete Token Studio.
- [ ] Do not delay the first usable release to implement the entire Transparency Passport, every distribution tool, all competitor features or all ecosystem partnerships. Build these capabilities incrementally against validated needs while preserving the full-product ambition.
- [ ] The first public Mainnet release remains gated by operational Mainnet readiness for every capability advertised as available. DevNet test success does not replace required Mainnet provider and transaction-path qualification.

## 14. Full-completion and public-release gates

### Full Token Studio completion

Token Studio is not complete merely because a token can be minted on one network. Full completion requires:

- [ ] The complete guided creation and deployment journey for the first production chain in both DevNet and Mainnet.
- [ ] Project continuity and portable Token Blueprint export/restore.
- [ ] Shared Account/wallet-role correctness and action-specific transaction authorization.
- [ ] NOVA objective-based configuration, explanation and contradiction detection.
- [ ] GOFAI-first self-service help, optional satisfaction/resolution feedback and privacy-controlled technical-defect reporting under the zero-cost support contract.
- [ ] Complete and accurate service/network cost review and authorized prepayment/fulfilment rules for paid services.
- [ ] Verified post-deployment workspace, management actions and imported-token inspection.
- [ ] Chain-compatible metadata/artwork handling and honest compatibility evidence.
- [ ] At least one real external test-network-to-production liquidity/launch path for the first production chain, independently qualified.
- [ ] The Token Transparency Passport or an equivalently useful, independently verified community-facing transparency capability is implemented for the first production chain, with clear separation between on-chain facts, creator disclosures and unknown information.
- [ ] At least one additional community workflow that addresses a validated friction (for example, verifiable vesting/distribution or a useful public education/inspection tool) is operational or its intentional exclusion from the complete product is explicitly justified.
- [ ] The Token Transparency Passport or an equivalently useful, independently verified community-facing transparency capability is implemented for the first production chain, with clear separation between on-chain facts, creator disclosures and unknown information.
- [ ] At least one additional community workflow that addresses a validated friction (for example, verifiable vesting/distribution or a useful public education/inspection tool) is operational or its intentional exclusion from the complete product is explicitly justified.
- [ ] Safe failure, pending-state, duplicate-prevention and recovery coverage.
- [ ] Security, privacy, abuse, operations, accessibility and usability evidence for the complete scope.

### Public release

- [ ] Every capability presented as available has passed its own adapter, security, operational and user-journey gates.
- [ ] Every unsupported or unqualified network/action is hidden or accurately described as a preview; it is not made to look operational by selecting a menu option.
- [ ] No unfinished Mainnet flow is publicly presented as a live service. Internal Mainnet development and previews may continue without advertising a disabled public product.
- [ ] Public claims, pricing and terms match the actual tested service and capacity. Free-tier limits are not presented as an SLA or unlimited service.
- [ ] Provider outage/quota behaviour cannot trigger automatic paid usage or unapproved failover.
- [ ] The in-product self-service help path accurately reflects shipped capability and does not promise staffed consumer support. Internal technical reports cannot be claimed as submitted without a qualified receiving system.
- [ ] Staging and production deployments require their separate explicit authorization processes. Source merge does not equal deployment.
- [ ] The exact release candidate has passed all required CI, browser, security and independent review checks, followed by the required manual/live qualification.
- [ ] Public competitive claims and ecosystem-impact statements are supported by dated, reproducible evidence and do not imply market leadership, official endorsement, audit status or adoption figures that have not been established.
- [ ] Public competitive claims and ecosystem-impact statements are supported by dated, reproducible evidence and do not imply market leadership, official endorsement, audit status or adoption figures that have not been established.
- [ ] The public release decision records the precise chain/network/action matrix, evidence, limitations, operational owners and rollback path.

## 15. Explicit non-goals and safeguards

- Token Studio does not take custody of user wallets, private keys, seed phrases or token ownership.
- Account login does not authorize token creation, authority changes, liquidity provision or payment.
- A token's creation does not guarantee market value, wallet display, registry approval, exchange listing, liquidity or trading.
- The local simulator is not a DEX. A DEX integration is not a promise of liquidity or successful trading.
- A declared reference price is not a market quote or redemption obligation.
- A public RPC endpoint, free-tier quota or successful local test is not a production SLA.
- Website Studio remains a placeholder until the full Token Studio completion and production-readiness assessment are accepted.
- Existing Account infrastructure, including its database, may be reused only when requirements justify it and after the necessary architecture review and explicit authorization. No database identity, pinned D1 ID, schema, production resource, paid provider, plan, card/bank route or deployment permission may be changed or repurposed by implication.

## 16. Change control

Any material change to this contract must record:

- the user problem and expected reduction in friction;
- the exact acceptance criteria added, changed or removed;
- affected chains, networks, wallet roles, costs, security controls and release claims;
- alternatives considered and why the selected approach is preferable;
- implementation and verification evidence required;
- whether the change affects the five-step priority sequence or public-release gate.

Do not weaken an acceptance criterion merely because an implementation is difficult. If a requirement must be deferred, record the narrower release scope and ensure the user-facing product does not claim the deferred capability.
