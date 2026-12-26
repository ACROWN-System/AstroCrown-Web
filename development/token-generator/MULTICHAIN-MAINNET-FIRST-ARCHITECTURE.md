# AI/SI Token Generator — Multichain, Mainnet-First Architecture

**Status:** Product architecture and implementation constraints; current delivery status is summarized in Section 9. The development source includes gated Solana DevNet issuance but has not been deployed to staging.  
**Date:** 2026-12-26  
**Capability:** CAP-0016  
**Roadmap:** RM-0011 (foundation), RM-0012 (ACROWN-DEV follow-on)

## 1. Product contract

NOVA Token Composer is one guided, provider-neutral experience backed by chain-specific adapters. Mainnet is selected by default because creating real tokens is the primary commercial use case. Testnet and DevNet remain available as deliberate alternatives for testing and development.

Mainnet being selected by default is a user-interface default, not an authorization to sign, pay, deploy, broadcast, publish or operate a production service. Each chain/network combination must remain unavailable for real deployment until its own technical, security, fee, payment, operational and launch gates pass.

The AI website generator for token projects is a separate future capability and is not part of this workstream.

## 2. Operating modes and chain capability registry

The operating-mode selector has three explicit values:

- **Mainnet** — intended for real assets and production networks; selected by default.
- **Testnet** — public test networks and test assets with no financial value.
- **DevNet** — development networks and integration testing.

The chain selector is capability-driven. It must not present a planned adapter as operational merely because a chain is popular or shares a token standard with another chain.

The initial candidate landscape recorded in chain-capabilities.mjs is intentionally not a support promise:

| Chain family / candidate | Current status | Product rule |
|---|---|---|
| Solana | Local configuration preview | Mainnet, Testnet and DevNet IDs can be previewed; no network calls or deployment |
| Ethereum / EVM | Candidate | Do not select until chain-specific adapter and deployment path are qualified |
| BNB Smart Chain | Candidate | Do not infer support from Ethereum compatibility |
| Polygon | Candidate | Qualify chain identity, wallet, fee and token behavior independently |
| Avalanche | Candidate | Qualify chain identity, wallet, fee and token behavior independently |
| TRON | Candidate | TRC-20 requires its own adapter and fee/energy model |
| Bitcoin-like UTXO assets | Research required | A distinct UTXO model; never present it as ERC-20 or SPL |

The list is a research starting point, not an approved final launch matrix. New chains can be added after capability research and qualification. Each adapter owns its token standards, address/network rules, authority model, decimal and supply limits, metadata capabilities, fee model, transaction construction, wallet API, finality checks, explorer references and failure recovery.

## 3. Token configuration and creator-declared price

The core token configuration must distinguish common concepts from chain-specific properties. Common inputs can include name, symbol, supply and a creator-declared reference price; decimals, authorities, token extensions, token programs and deployment steps are adapter-owned.

A user may declare a price per token without creating an exchange, order book or liquidity pool. For example, a creator may declare 1 token = 1 USDT. This is a **creator-declared reference price**, not proof that a buyer can purchase or sell at that price.

The interface must distinguish:

1. **Declared reference price** — the creator's stated reference value.
2. **Observed market price** — an independently sourced observation from a market or pricing provider, with source and timestamp.
3. **Executable trading price** — a price at which the selected venue can actually execute an order, subject to available liquidity and order size.

Setting or changing the declared reference price must not silently change supply, balances, holder entitlements, token authority or liquidity. It must never be described as a guaranteed redemption value. If the selected token standard cannot represent a custom price field, AstroCrown may display the declaration in its token profile without inventing an on-chain standard field or implying that every wallet will display it.

## 4. Transparent feature-by-feature pricing

Before payment, a user must see each required charge and each optional feature's incremental price. Selecting or removing an optional feature recalculates the quote immediately.

The quote catalogue separates at least:

- **Required one-time service costs:** token-generation service and network deployment/gas charge.
- **Conditional shared activation:** a clearly itemized shared production-infrastructure/bootstrap contribution only when this order genuinely needs to activate new shared infrastructure. Do not charge the full domain or hosting cost again to every customer.
- **Optional one-time features:** custom logo, animation, permanent metadata/artwork publication, external registration/submission and liquidity/exchange integration.
- **Recurring services:** Token Continuity managed service, with annual and any later monthly term shown separately.

Each priced line must disclose amount, asset/currency, precision, whether it is fixed or estimated, provider or calculation source, quote time and expiry. Native network gas remains separate from the service charge. Totals are grouped by currency and cadence; different assets must not be added into a fictitious common total without a verified conversion source.

A missing quote is not zero. When an amount or source is unavailable, the UI must say so and block confirmation of a payable quote until all required and selected line items have valid pricing. Do not embed guessed production rates in frontend code. In this preview, the price book is empty by design, so all prices appear as pending and no checkout is offered.

The first production customer must fund the real minimum activation and delivery costs needed to fulfil that order. If shared bootstrap costs apply, they must be visible as their own conditional line. Later customers contribute a fair share of shared operating costs rather than repurchasing the domain or entire environment. The calculation method must be based on actual provider costs and reviewed commercial assumptions, not invented numbers.

Payment stays crypto-only under the currently accepted project constraint. Before a future payment request, display exact asset, chain, destination, amount, quote expiry, network fee treatment and required confirmations. Do not request payment while a line item, recipient, network or quote is unresolved. No automatic recurring allowance or unlimited wallet approval is assumed.

## 5. Permanent identity and recurring continuity

Permanent metadata/artwork publication is a one-time publication cost. The canonical publication must remain independently addressable and must not be deleted or invalidated when an AstroCrown subscription lapses.

The annual Token Continuity managed service pays for ongoing AstroCrown-controlled services such as managed mirrors, metadata integrity monitoring, token-directory maintenance, compatibility status updates and support. The subscription scope, renewal date, grace/cure rules and lapse behavior must be visible before purchase. A lapse can pause those additional managed services; it must not destroy the token, remove canonical permanent data, change ownership or block migration to another provider.

Renewal income must be reserved against the continuity obligations it funds. It is not automatically free operating surplus.

## 6. Wallet, transaction and Mainnet gates

Account authentication and transaction authorization are separate. A login signature never authorizes a token deployment, token mint, authority change, fee or payment.

Before an adapter can enable any real transaction, it must have:
- pinned, reviewed SDK/program clients and version compatibility;
- a qualified wallet connection and signing contract for the selected chain;
- explicit transaction purpose, exact values, recipient, program/contract and network shown before signing;
- fee/gas quote with source, expiry and volatility handling;
- correct-network and configuration checks before a signature request;
- independent transaction and resulting token-state verification;
- robust handling for user rejection, insufficient gas, RPC outage, stale transaction data, failed submission, dropped transaction and finality timeout;
- durable order/deployment state and safe recovery from refresh or session expiry;
- security review, abuse controls, monitoring, support and operational incident procedures.

No client-side mode switch can bypass these gates. A test-network token is a different on-chain object from a Mainnet token; it is not converted or upgraded into Mainnet.

## 7. Metadata, compatibility and exchange separation

Metadata standards differ by chain and token program. NOVA must offer only formats supported by the selected standard and must distinguish verified wallet/platform support from unknown or untested support. A connected wallet's observed compatibility must be reported separately from general ecosystem compatibility.

AstroCrown Directory publication, permanent file publication and third-party registry submission are separate operations. A submission is not approval and approval is not guaranteed display. Token creation and a declared reference price do not create liquidity or a swap route.

Liquidity provision, external exchange registration and swap routing remain optional capabilities with their own costs, risks and readiness gates. A user must not have to buy those features merely to create a token or declare its reference price.

### Local swap simulation and external venue boundaries

The default no-provider swap-testing path is the AstroCrown Liquidity Simulator. It is a local-only constant-product model (x × y = k) using user-entered virtual reserves and asset labels. It uses BigInt base-unit arithmetic, explicitly separates pool-fee rounding from curve price impact, and reports modeled output, minimum output at the selected slippage cap and post-swap virtual reserves. It is not a market-price feed, external quote, token mint, pool creation or executable trade. It does not use a wallet, RPC, external API, real liquidity or network transaction.

This simulator is intentionally independent from the optional paid Liquidity or exchange integration line item. Creating or declaring a token price does not create liquidity, and using a local simulator does not satisfy an external venue integration.

Solana environment qualification must not conflate wallet network support with DEX program deployment:

| Candidate | Mainnet | DevNet | Solana Testnet | Product decision |
|---|---|---|---|---|
| Orca Whirlpools | Documented | Documented DevNet swap example and sample pool | Not qualified | First external DevNet venue candidate; no adapter is integrated |
| Raydium | Documented | Documented, but official quick start warns DevNet liquidity is sparse | Not qualified | Secondary DevNet candidate; require pool and liquidity verification |
| Jupiter Swap API V2 | Production Solana routing documented | No DevNet path qualified in reviewed V2 transaction route | No Testnet path qualified | Retain as a later Mainnet candidate; do not use it as the DevNet/Testnet test route |

Solana DevNet is the application-development target. Solana Testnet is primarily for validator, software-release and network stress testing; its public RPC does not provide the ordinary requestAirdrop flow, and it may reset. A wallet may support both DevNet and Testnet without the desired DEX program being deployed on both. Therefore the Testnet selector remains a configuration preview only; it must not advertise Testnet swaps, pools or token issuance until separate evidence exists.

Before an external DevNet venue is enabled, qualify its exact program deployment, cluster genesis, pool lookup/state, token mint and decimal validation, quote arithmetic, fee schedule, slippage and price-impact disclosure, additional account/rent requirements, wallet signing review, finality, failure recovery and finalized on-chain readback. Mainnet routing, testnet network testing, local simulation and live DevNet execution are four distinct capabilities.

## 8. Isolation and staging boundary

The Token Generator remains independent of the existing account and Genesis Worker, D1 identifiers, treasury, payment acceptance and credentials. Do not reuse the pinned account staging D1 or Genesis data stores for token generation, orders, quote records or financial accounting.

The development source includes a gated Solana DevNet Classic SPL + Metaplex adapter and an explicit Wallet Standard connection/signing flow. The adapter is pinned to the official DevNet endpoint and verifies the expected genesis hash; Mainnet and Testnet remain configuration-only. This does not authorize a live transaction outside the user's explicit DevNet Create flow. The browser and CI qualifications use synthetic wallet providers and intercepted local RPC fixtures, not live transaction submission.

The current implementation has not been deployed to the staging site. Publishing remains subject to the existing manual Cloudflare staging workflow and its restricted static-asset allowlist/STAGING-label transformation. No payment route, provider billing, production D1 or mainnet transaction path is introduced.

## 9. Current implementation and next gates

The current development source implements:
- Mainnet-first mode selection with Testnet and DevNet alternatives; only Solana is selectable;
- a capability registry that keeps unqualified candidate chains unavailable;
- exact Solana supply validation and a network-specific instruction-plan preview;
- gated Solana DevNet Classic SPL fungible-token creation with Metaplex metadata, explicit network-identity verification, separate wallet connection/signing approvals, exact rent/fee/balance review, a final Create confirmation, transaction-rejection handling, pending-submission recovery and finalized on-chain readback;
- a documentation-backed asset compatibility registry for the current Metaplex `Fungible` and `FungibleAsset` profiles, filtering logo/animation file formats and reporting Phantom/Solflare evidence levels without guaranteeing wallet visibility;
- creator-declared reference-price input, explicitly distinguished from market price;
- a transparent feature quote interface and exact BigInt quote calculator;
- local browser saving of token configuration, feature selection and chosen media formats;
- a source-backed provider-cost catalogue and exact usage/account-marginal-cost calculators for OpenAI image tokens, Replicate video seconds, Turbo per-upload quotes, Cloudflare R2/Workers usage, shared-cost allocation and cost-plus pricing; customer prices remain unconfigured;
- deterministic unit, Worker and synthetic-browser qualifications, with no live DevNet mint transaction in CI.

The current implementation does **not** include a trusted production provider price book or provider-rate ingestion, live market-price data, Mainnet or Testnet issuance, checkout/payment, provider billing, artwork generation, artwork upload/hosting/pinning, permanent publication, subscription billing, external registration or liquidity creation. No actual production pricing amount is configured. Media compatibility is based on official documentation; only Phantom has a directly documented fungible-token display path in this registry, Solflare evidence is partial for the current fungible profiles, and other wallets remain unverified.

The provider-cost source catalogue and exact calculation foundation are now present, but live provider integrations/receipts, the production customer price book, internal delivery-cost measurement, reviewed surcharge and live crypto-conversion source remain pending. The next gates are to qualify a launch chain matrix and integrate each provider's live fee/usage source, then independently test any additional adapter or media-delivery operation. Mainnet deployment and payments remain unavailable until all technical, security, fee, recovery, operational and release gates above are satisfied.

## 10. Provider cost qualification and customer price gates

The source-backed cost catalogue lives in `provider-cost-catalogue.mjs`; its unit tests use exact integer arithmetic. It is separate from the final customer price book and leaves the existing `VERIFIED_PRICE_BOOK` empty.

### Provider candidates and cost semantics

- **Logo generation — OpenAI GPT Image 2.6:** standard token-metered rates are $5/million text input tokens, $8/million image input tokens and $30/million image output tokens. Image output token usage depends on size and quality. A fixed per-image fee cannot be derived without the request's usage data.
- **Animation — Replicate MiniMax H3 Lite:** published promotional rates are $0.0125 per output/reference-video second at 480P and $0.02 at 768P, with the 50% promotion ending December 31, 2026. The module refuses to reuse the rate after that date. The current candidate output format is MP4; MOV conversion has no qualified provider cost.
- **Canonical permanent publication — ar.io Turbo/Arweave:** one-time dynamic per-byte storage cost, $0.00002 per data item, and a variable top-up infrastructure fee. Exact file size, 105 KiB per-item limit, wallet-side remaining allowance, separate deployment/network cap, current provider quote, payment method, fees and expiry are mandatory. The wallet SDK's `getFreeStatus()` is advisory; check deployment-wide `/info` limits too, and treat the upload service decision as authoritative. USDC on Solana is listed as a supported just-in-time route; this is not an integrated payment capability.
- **Managed mirror — Cloudflare R2 Standard:** an account-metered candidate, with a shared monthly free allowance and no R2 egress fee. New pay-as-you-go subscriptions from January 1, 2027 use $0.0185/GB-month; eligible subscriptions opened before that date retain $0.015 until March 15, 2027. Standard Class A/B operations are $4.50/$0.36 per million. Actual marginal cost needs pre-order account usage and subscription-start data. R2 is not represented as permanent storage.
- **Continuity runtime — Cloudflare Workers:** keep the Free plan if it meets requirements. The Paid plan has a $5/account-month minimum, included monthly request/CPU allowances and metered overages. Do not enable or charge this minimum without a demonstrated operational requirement.
- **Pinata:** included as an alternative IPFS pinning/gateway benchmark, not as canonical permanent storage.

The calculation module:
- meters image token usage and video output/reference seconds using exact integer arithmetic;
- expires the H3 Lite promotional rate at its published end date;
- calculates R2 incremental account-level cost only when prior account usage and subscription start date are known, and applies shared free-tier allowances and Cloudflare billing-unit rounding;
- qualifies Workers Free usage or calculates Paid account cost only when Paid is already confirmed active;
- allocates supplied shared monthly cost across participants with deterministic remainder handling;
- validates a byte-specific live Turbo quote and current free-allowance check;
- calculates a cost-plus result only when provider cost, internal delivery cost, fair shared allocation and an explicit surcharge are supplied.

These calculations do not populate the customer price book. The service surcharge, internal operating/support/abuse-control costs, live FX conversion into the accepted crypto asset, provider integration and all final user prices remain pending. A USD amount is not converted to USDC/USDT at a presumed 1:1 rate.

Permanent publication and continuity remain separate: a canonical Arweave publication is one-time and independent of the annual Token Continuity service; R2/Workers provide managed mirror and monitoring functions that may pause on lapse. Conditional shared activation is charged only when a specific order actually requires it, not as a repeat domain/hosting fee for every customer.

No API credentials, provider uploads, Turbo top-ups, Cloudflare plan changes, checkout, payments or deployments are part of the catalogue. External registry submission and liquidity/DEX integration remain unpriced until a specific provider/venue and its actual terms are qualified.
