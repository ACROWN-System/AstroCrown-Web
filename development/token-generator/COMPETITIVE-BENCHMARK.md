# Token Studio competitive benchmark — candidate cohort

**Research snapshot:** 2026-12-29  
**Purpose:** define a reproducible candidate set and benchmark method for AstroCrown Token Studio.  
**Important:** this is not a market-share ranking, a verified popularity ranking, or a claim that these are objectively the five largest token generators.

## Why these five candidates

This cohort was chosen to represent materially different product approaches rather than to imply a ranking:

| Candidate | Reason for inclusion | Initial evidence to examine |
|---|---|---|
| Smithii | A no-code multi-chain creator with a clear Solana creation flow, authority options, metadata handling and adjacent launch tools. | Creation steps, wallet-first entry, bundled metadata, authority choices, fees and separate launch utilities. |
| Bitbond Token Tool | A broad tokenization and lifecycle-management platform spanning EVM and non-EVM chains. | Token templates, testnet availability, token management, sales, distribution, vesting and supported chain differences. |
| PinkSale | A token creator integrated with presales, launchpads and liquidity workflows. | Wallet-first creation, token standards, irreversible settings, presale configuration and automatic/manual liquidity paths. |
| CoinFactory | A large chain-specific tool catalogue with creation, authority, distribution and liquidity operations. | Network-specific variation, tool discoverability, creation-to-management hand-offs and testnet coverage. |
| CreateMyToken | A fast template-oriented token generator with a separate wallet/network-based token manager. | Minimal creation flow, network coverage, template constraints, return-user token discovery and management. |

Selection is based on product-scope relevance, official public workflow documentation and the different friction patterns each candidate can expose. It does not rely on unverified traffic, customer counts, social followers, search rank or unsupported claims of “most popular”.

## Dated primary-source register

The following official pages were reviewed for the 2026-12-28 snapshot. Product pages can change; reviewers must re-check them before a comparative usability study and record the access date.

### Smithii
- [Official token creator](https://tools.smithii.io/token-creator): network selection, token fields, wallet signing and advertised creation flow.
- [Official Solana token creator](https://tools.smithii.io/token-creator/solana): Solana token fields, metadata, authority choices and stated fee information.
- [Official product site](https://smithii.io/en/): describes the wider create/manage/liquidity/airdrop/vesting toolkit.

### Bitbond Token Tool
- [Official Token Tool](https://tokentool.bitbond.com/): product scope including creation, sales, airdrops, lockers, vesting, streams and portfolio tools.
- [Supported chains and addresses](https://docs.bitbond.com/asset-tokenization-suite/token-tool/intro-token-tool/protocols-and-blockchains): chain, testnet and token-standard matrix.
- [Official pricing](https://tokentool.bitbond.com/pricing): published product pricing and package distinctions.

### PinkSale
- [Official token creation page](https://www.pinksale.finance/token/create): supported chain choices and wallet-first entry.
- [Standard token creation guide](https://docs.pinksale.finance/token/create-a-standard-token): required fields, fees and wallet confirmation for a standard token.
- [Solana token creation guide](https://docs.pinksale.finance/solana/create-a-token): Solana creation flow and authority explanations.
- [Presale creation guide](https://docs.pinksale.finance/launchpads/create-a-launchpad): token verification, launch configuration and listing choices.

### CoinFactory
- [Official token generator](https://coinfactory.app/en/generator): advertised network coverage and token generation workflow.
- [Official product catalogue](https://coinfactory.app/en): network-specific creation, management, distribution and liquidity tools.

### CreateMyToken
- [Official product site](https://www.createmytoken.com/): advertised chain selection, token generation and template features.
- [Official Token Manager](https://www.createmytoken.com/token-builder/tools/manage-tokens/): wallet- and network-based discovery and management of created tokens.

## Benchmark method required before claims

The current source review is product-documentation research, not a timed usability study. Before publishing a competitor comparison or claiming lower friction, the research owner must:

1. Re-verify each candidate's current supported networks, token standards, testnets, fees and documented management functions.
2. Select equivalent tasks that each candidate genuinely supports. Do not penalize a product for a task outside its stated scope.
3. Record exact task setup, date, browser/device, network, wallet type and starting conditions.
4. Measure completion time, number of steps, external context switches, repeated data entry, wallet prompts, unclear/irreversible decisions, disclosed versus unexpected cost, errors, recovery and post-task confidence.
5. Repeat tests with multiple participants and report sample size, medians/ranges and limitations. Do not generalize from one test or one Reddit complaint.
6. Keep first-use and return-use journeys separate. In particular, test whether a returning user can locate a project, resume it and understand its current state.
7. Record the source URL and capture/recheck date for every fact, and distinguish directly observed behaviour from vendor claims and secondary commentary.

## Initial comparable task set

- Configure a basic fixed-supply token without signing or connecting a wallet, where the candidate permits pre-connection exploration.
- Create a standard token on a common supported network and record the exact number and order of wallet prompts and transactions.
- Set or revoke the available token authorities and record which effects are reversible.
- Complete the metadata/artwork portion of creation and determine whether publication is included, external or separately charged.
- Find and inspect a previously created token on a later visit.
- Perform one supported post-creation operation, such as metadata update, distribution or liquidity setup.
- Recover from a rejected wallet signature or ambiguous transaction without creating a duplicate token.

## Limitations and guardrails

- Chain coverage varies by product and changes over time. Compare only a network/token-standard combination currently documented by the candidate.
- Fees quoted by a product may exclude chain gas, account rent, optional authority actions, storage, launchpad fees or liquidity capital. Record each separately.
- A vendor's “audited”, “verified”, “compatible” or “instant” claim is recorded as a vendor claim until independently evidenced.
- A platform's number of created tokens, users or tools is not independently validated by this document.
- A candidate may be removed or replaced only with a documented rationale and updated primary-source evidence.
- The goal is to identify and remove friction while preserving user control and portability. No benchmark outcome justifies hidden lock-in, coercive defaults, deceptive pricing or obstructing token export.


---

## 2026-12-29 first-party capability review

The following are observed product-page/documentation descriptions reviewed for this snapshot. These are vendor-advertised features, not independently tested performance or proof that each function is available on every supported network.

| Candidate | Observed advertised capabilities | Product implication |
|---|---|---|
| **Smithii** | Its Solana creator describes SPL and Token-2022 choices, metadata and authority controls. Its wider toolkit describes token creation, launch tools, liquidity tools, multisender, snapshots and other management operations. Sources: [Solana creator](https://tools.smithii.io/token-creator/solana), [Token Creator](https://tools.smithii.io/token-creator), [toolkit](https://smithii.io/en/). | Creation speed and a connected set of launch/management tools are competitive expectations. AstroCrown should provide an understandable path from creation to qualified lifecycle operations. Do not copy manipulative volume-generation functionality. |
| **Bitbond Token Tool** | Its product navigation includes token creation, token sales, airdrops, token lockers, vesting, payment streams, delivery-versus-payment and portfolio tracking. Its documentation describes Core, Advanced and Asset token types and configurable token-sale workflows. Sources: [Token Tool](https://tokentool.bitbond.com/), [Create Token](https://docs.bitbond.com/asset-tokenization-suite/token-tool/create-token), [Create Token Sale](https://docs.bitbond.com/asset-tokenization-suite/token-tool/create-token-sale). | A mature competitor covers issuance and post-issuance operations. Token Studio's longer-term lifecycle scope must include distribution, vesting and project management where justified. |
| **PinkSale** | Its product site describes token creation, token sales/launchpads, branding and launchpad management, and liquidity locking. Sources: [PinkSale](https://www.pinksale.finance/), [docs](https://docs.pinksale.finance/). | Launch workflows extend beyond minting. AstroCrown must distinguish token creation, sale, liquidity, lock and actual tradability as separate states. |
| **CoinFactory** | Its site lists network-specific catalogues including creation, authority operations, mint/burn, liquidity-pool creation and management, multisender and token pages. Sources: [product](https://coinfactory.app/en/), [generator](https://coinfactory.app/en/generator). | Broad tool catalogues are part of the competitive landscape. AstroCrown should prioritize qualified depth over a superficially large chain/menu count. |
| **CreateMyToken** | Its product site advertises no-code token creation across Solana and multiple EVM networks, with standard compliance and wallet/exchange compatibility claims. Source: [CreateMyToken](https://www.createmytoken.com/). | Fast, low-friction creation and broad network reach are table stakes; compatibility claims must be narrower and tied to real evidence. |

### Protocol and SDK integration review (2026-12-30)

This is a source, package and documentation review. It does not claim that any external protocol was deployed, integrated, or transaction-tested by AstroCrown. SDK licences do not automatically determine the licence of the on-chain programs they call. Check the exact source, deployed program version, licence and audit scope before adopting any integration.

| Candidate | Evidence from official source/package | AstroCrown decision |
|---|---|---|
| **Meteora Dynamic Bonding Curve** | The published TypeScript SDK is MIT-licensed, declares Solana Kit as a peer dependency, and exposes client/builders/math for creating and managing DBC pools. Its documentation describes config creation, pool creation, curve trading and graduation/migration to DAMM V2. The SDK and underlying DBC/DAMM programs are separately licensed. Sources: [SDK repository](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk), [SDK package manifest](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk/blob/main/packages/dynamic-bonding-curve/package.json), [program repository](https://github.com/MeteoraAg/dynamic-bonding-curve), [official overview](https://docs.meteora.ag/). | Best current candidate for an isolated DevNet launch-path proof because its SDK aligns with the Kit stack. Do not add it to the product until the exact program deployment/build, separate program licence, audit-version match, pool lifecycle, fees, failure recovery and DevNet behaviour are independently qualified. A shared DevNet/Mainnet program address is not itself qualification evidence. |
| **Raydium SDK V2 / LaunchLab** | Raydium's official LaunchLab documentation describes a bonding-curve launch that graduates into a Raydium CPMM pool when its funding threshold is met. The public SDK V2 package declares GPL-3.0 and depends on Solana web3.js v1.x. Sources: [LaunchLab lifecycle](https://docs.raydium.io/products/launchlab), [SDK repository](https://github.com/raydium-io/raydium-sdk-V2), [SDK package manifest](https://github.com/raydium-io/raydium-sdk-V2/blob/master/package.json). | Valuable reference for the distinction between token issuance, bonding-curve launch and a post-graduation liquidity pool. Not a drop-in dependency for the current Kit-based package: resolve copyleft/licensing implications and the legacy-client boundary before considering use. Keep it as a venue candidate, not a custom-program implementation target. |
| **Meteora DLMM** | The official SDK exposes concentrated-liquidity functionality including swaps, liquidity and limit-order workflows, with Kit as a peer dependency. Source: [DLMM SDK](https://github.com/MeteoraAg/dlmm-sdk). | Relevant to a later advanced liquidity feature. It is not needed to complete the current issuance path and should not be introduced merely to make the feature catalogue larger. |
| **Streamflow** | Its official JavaScript SDK and product documentation cover token streams/vesting, locks, airdrops, staking and launchpad-related distribution. The repository carries GPL-3.0 and documents browser bundling/polyfill requirements. Sources: [SDK repository](https://github.com/streamflow-finance/js-sdk), [stream package](https://github.com/streamflow-finance/js-sdk/tree/main/packages/stream). | A strong lifecycle reference and possible protocol integration, but do not add the repository SDK before checking the exact package licence/redistribution terms, audit scope and browser dependency surface. Prefer integration over inventing a custom vesting contract only after that review. |
| **Solana Token-2022 client** | The official generated client is Apache-2.0 and is maintained with the Token-2022 program in the Solana program repository. It is Kit-native. Sources: [official repository](https://github.com/solana-program/token-2022), [client package](https://github.com/solana-program/token-2022/tree/main/clients/js). | Keep Classic SPL as the current interoperable issuance path. Evaluate the official client when a concrete extension requirement justifies a distinct Token-2022 flow and extension-by-extension wallet/DEX compatibility tests. |
| **Metaplex Token Metadata Kit client** | Solana's current documentation identifies package version 0.0.3, explains its Kit 6 lineage and the dependency/typing friction when used with Kit 8, and documents an override pattern that resolves to the application's Kit version. It also notes that local program-level transaction testing needs a validator with the Token Metadata program loaded. Sources: [Metaplex metadata guide](https://solana.com/developers/docs/tokens/metaplex), [fetch metadata cookbook](https://solana.com/developers/cookbook/tokens/fetch-token-metadata), [package](https://www.npmjs.com/package/@metaplex-foundation/mpl-token-metadata-kit). | AstroCrown already pins Kit 8 and has the documented override plus an explicit token-program client dependency. Do not replace this package based on its version alone. The published package README says its tests skip if a local validator is unavailable and that transaction sending is not yet implemented in those tests. Strengthen validation with a non-skipping local program-level test for the exact installed graph and prove the metadata account read/decode path; current synthetic RPC tests do not establish real program behaviour. |

#### Reuse conclusions

1. Preserve the current Kit-native Classic SPL + Metaplex creation path until a reproducible test or compatibility failure justifies changing it.
2. For a first launch integration proof, prototype Meteora DBC separately from the production bundle. Compare Raydium LaunchLab as a protocol/workflow alternative, not as a package to install by default.
3. Do not build custom bonding curves, DEX pools, vesting contracts or Token-2022 extension logic before checking whether an existing audited protocol or official client is a better fit.
4. Keep simulations distinct from protocol integrations. A local constant-product simulator does not qualify any external pool, quote or swap route.
5. Treat a third-party SDK audit badge as insufficient evidence by itself. Record the exact audited program commit/build, deployed program address and upgrade authority, audit date/scope, known findings and the relationship between the audited source and the current deployment.

#### Verification boundary

The current CI browser qualification deliberately uses a synthetic Wallet Standard provider and mocked RPC responses. It verifies UI, preparation and failure-handling paths but creates no valid wallet signature and broadcasts no transaction. It must not be described as end-to-end live DevNet qualification. A separate, explicitly authorized live-wallet DevNet exercise and a local program-level validator test are distinct evidence gates; neither has been performed by this review.

### Protocol requirements that affect product quality

Solana's official documentation distinguishes the original Token Program from Token-2022. The mint stores supply, decimals, mint authority and freeze authority; token accounts represent an owner's balance for a mint. [Solana token documentation](https://solana.com/developers/docs/tokens).

Token-2022 extensions include capabilities such as transfer fees, pausing, default-frozen accounts and transfer hooks. Many extensions must be selected during initialization and cannot be added later. [Token Extensions documentation](https://solana.com/developers/docs/tokens/extensions).

Authority changes can transfer or permanently revoke individual roles. [Set Authority documentation](https://solana.com/developers/docs/tokens/basics/set-authority).

Consequently:
1. Explain token-program and extension choices before creation; do not imply unavailable post-creation upgrades.
2. Explain each authority separately. Do not impose a blanket recommendation to revoke all authorities; the correct choice depends on the project's governance and purpose.
3. Verify wallet, explorer and DEX compatibility against the exact program, extension set and network.
4. Keep displayed token facts network-specific, timestamped and sourced.

## Community frictions: hypotheses requiring validation

These are product-discovery hypotheses, not claims that all communities experience these problems or that AstroCrown has already solved them.

| Hypothesis | Participants affected | Evidence to collect | Potential response |
|---|---|---|---|
| Important token facts are difficult for non-technical participants to interpret. | Holders, prospective participants, moderators, creators | Comprehension tests using public token records; common unanswered questions and misunderstandings. | Transparency Passport with verified facts, source links, timestamps, creator disclosures and unknowns. |
| Creation, authority decisions, distribution and liquidity require disconnected tools. | Creators, DAO/community operators | Task mapping, context switches, repeated entry, errors and reconciliation effort. | A connected project workspace with qualified external integrations. |
| Users do not understand consequences of supply, freeze, metadata and extension choices. | New creators and holders | Observe configuration tasks; test understanding before and after explanations. | NOVA guidance and consequence-aware transaction review. |
| Allocation and vesting claims are hard to distinguish from verifiable chain state. | Holders, contributors, treasury operators | Compare creator disclosures with verifiable vesting/treasury contracts and their limits. | Label creator claims separately and link verified schedules or treasury state where available. |
| Smaller builders lack accessible reusable technical guidance. | Independent builders, educators and moderators | Interviews, workshop feedback, recurring questions and documentation task outcomes. | Free education, reusable templates and public inspection resources. |
| Token creation is confused with liquidity or tradability. | Creators, holders and moderators | Ask users to distinguish mint, pool, liquidity, listing and trading using real cases. | A status view with separately verified launch and liquidity states. |

### Validation approach

Before describing a friction as widespread or claiming it is solved:

1. Speak with creators, holders, community operators/moderators and ecosystem developers, as appropriate.
2. Observe representative tasks using public assets and existing tools. Record confusion, time, workarounds, context switches and errors.
3. Check whether an existing ecosystem service already solves the problem better; integrate or refer users to it where appropriate.
4. Rank problems by evidence strength, frequency, severity, reach, AstroCrown's ability to address them and implementation cost.
5. Define a baseline and success measure before shipping. Re-test and publish limitations afterwards.

Research records should be anonymized and should not collect unnecessary personal information. Study sizes and success thresholds must be justified before data is collected, not invented after results are known.

## Differentiated opportunity: Token Transparency Passport

A public, read-only, chain-aware evidence page is a promising differentiator. It should make relevant token facts understandable without requiring visitors to connect a wallet or create an AstroCrown Account.

The Passport should:
- Identify the network, token program/contract, mint/contract address and observation time/slot.
- Display independently read supply, decimals, authorities and metadata state where supported.
- Link to underlying explorer/account references and explain the source of each field.
- Separate on-chain facts from creator-entered descriptions, allocations, team wallets and other project disclosures.
- Mark stale, missing, unsupported or unavailable fields honestly.
- Display holder distribution or liquidity only when data coverage, exclusions, sources and observation time are disclosed.
- Link vesting, treasury and liquidity-lock records only when the relevant on-chain state is independently verified.

It must not offer a safety score, audit certification, endorsement, investment opinion or guarantee against fraud or loss. Transparent information does not make a token safe. Creator disclosures are not on-chain facts unless independently verified. Private project configuration and personal information must never appear in the public view.

Do not begin a large implementation until the data contract, chain/indexing source, privacy boundary, update model, abuse controls and verification tests are designed. First validate that users need this information and prototype the evidence presentation.

## Ecosystem contribution and recognition

Ecosystem recommendations should be earned through useful integrations, reliable evidence and community contribution rather than requested as a promotional favour before the product is proven.

The [Solana Foundation grants and funding guidance](https://solana.org/grants-funding) describes support for public goods that help ecosystem participants learn and build. Its evaluation guidance identifies public good, open source, a clear reason to build on Solana and measurable milestones. This is useful ecosystem guidance, not a promise of eligibility, funding or endorsement.

A credible ecosystem contribution pack should contain:
- A working demonstration and exact supported network/action matrix.
- Reproducible DevNet and Mainnet evidence for each advertised production capability.
- Reusable open-source components, documentation, examples or educational material.
- A validated community-friction register and measured outcomes.
- Security/privacy design, known limitations and an honest roadmap.
- Specific requests such as technical review, an integration discussion, workshop, directory listing or relevant funding application.

Recognition, listings, grants and partnerships remain at the discretion of the relevant teams. Do not imply official affiliation without permission.

## Adoption and impact measurement

Several thousand genuine adoptions in the first month after public launch is an ambitious target, not a forecast or promise.

Track the funnel separately:
- Qualified reach and product visits.
- First meaningful workflow initiated.
- First meaningful workflow completed and independently verified.
- Returning creators and repeat management.
- Transparency Passport views and actual community use.
- Referral- and community-sourced activations.
- Retention by acquisition cohort/channel.
- Friction reports and successful recovery outcomes.

Do not count bots, duplicate registrations, internal testers, faucet requests, simulated transactions, uncompleted drafts or passive visits as activated users. Use aggregated, privacy-conscious measurement; do not construct person-to-wallet identity graphs. Test acquisition through permission-respecting developer groups, workshops, ecosystem communities, documentation, integrations and referrals before assuming channel conversion.

## Relationship to staged delivery

This strategy and benchmark do not add a database, paid provider, subscription, external service, chain adapter or deployment authorization.

Community research, competitive comparison and Passport design should progress alongside the existing DevNet staging and live-wallet qualification path; they must not block that path. A first operational release may be narrower if the enabled network/action matrix is described accurately. The public Mainnet release remains gated by operational readiness for each capability actually advertised.

