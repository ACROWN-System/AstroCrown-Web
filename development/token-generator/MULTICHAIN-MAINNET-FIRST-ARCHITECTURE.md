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
| Solana | Partial; network-specific | DevNet: gated Classic SPL + Metaplex issuance and conditional additional minting. Mainnet: read-only gateway implemented but private provider configuration/qualification pending; Testnet: configuration-only. |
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

The customer quote contains only AstroCrown's own fixed prices for the complete services the customer selects:

- **Required service:** the Token Studio token-generation service.
- **Optional one-time services:** custom logo creation, animation, permanent metadata/artwork publication, external directory/registry submission and liquidity/exchange integration.
- **Optional managed services:** Logo Hosting and Token Continuity, with cadence and included scope disclosed before purchase. Logo Hosting includes one eligible standard domain registration inside its fixed service price; it is not a separate customer line.
- **Other future services:** added only when their delivery capability, provider eligibility, scope and fixed AstroCrown price have been qualified.

Supplier procurement, provider selection, provider charges, fallback providers and shared infrastructure costs are internal fulfillment and operating costs. They are not separate customer invoice lines. AstroCrown sets a fixed service price independently, then internally checks that it can cover the most expensive qualified, compatible supplier that accepts cryptocurrency plus measured internal delivery and fair shared operating costs. This is a viability test only; it must not calculate or rewrite the customer price from supplier invoices.

After a customer's payment is confirmed, NOVA attempts procurement with the preferred qualified supplier. If that supplier definitely cannot fulfill the order, NOVA may try the next qualified crypto-accepting supplier. Only one supplier service is purchased for the order. If the first purchase result is ambiguous, NOVA must reconcile the first provider before trying another to prevent duplicate charges or subscriptions. Switching suppliers does not change the customer's fixed price.

Network gas, rent and protocol fees that the user's wallet must pay are not AstroCrown service-price line items. The chain adapter shows the actual estimated network cost during transaction review, and the connected wallet pays the blockchain directly when the user approves the transaction.

A missing AstroCrown service price is not zero. When a required or selected service has no approved fixed price, the UI must say so and block checkout. Do not embed guessed prices in frontend code. In this preview, the fixed service price book is empty by design and checkout is unavailable. Provider-cost evidence remains separate and internal; it does not fill the customer price book.

Crypto payments remain the customer payment constraint. Before a future checkout, display the accepted crypto asset, chain, destination, exact amount, quote expiry and required confirmations. Any provider-side crypto payment or currency conversion must also be qualified. No bank/card payment route, automatic recurring wallet allowance or unlimited wallet approval is assumed.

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

Token Studio uses the canonical AstroCrown Account connection/session and the authenticated Account Worker RPC gateway where required. Token Studio remains the owner of its product workspace and token operations. The Account dashboard may provide a Token Studio entry card and selected useful live status. Account-backed project persistence may use the existing Account D1 if a requirements-based architecture review finds that appropriate; do not assume a separate database is required. Any schema, migration or resource change requires explicit authorization. Token Studio does not introduce treasury or payment functionality through this integration.

The development source includes a gated Solana DevNet Classic SPL + Metaplex adapter and an explicit Wallet Standard connection/signing flow. The adapter is pinned to the official DevNet endpoint and verifies the expected genesis hash. Mainnet token issuance and management remain unavailable; its bounded authenticated read-only identity gateway is wired in source but fails closed until a private provider secret is configured and qualified. Testnet remains configuration-only. This does not authorize a live transaction outside the user's explicit DevNet Create flow. The browser and CI qualifications use synthetic wallet providers and intercepted local RPC fixtures, not live transaction submission.

The current implementation has not been deployed to the staging site. Publishing remains subject to the existing manual Cloudflare staging workflow and its restricted static-asset allowlist/STAGING-label transformation. No payment route, provider billing, domain registrar or hosting procurement, production D1 or Mainnet transaction path is introduced.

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
- a source-backed internal supplier-cost catalogue and exact usage/account-marginal-cost calculators for OpenAI image tokens, Replicate video seconds, Turbo per-upload quotes and Cloudflare R2/Workers usage; a fixed-price viability assessment checks the maximum cost across qualified, compatible crypto-accepting suppliers without deriving customer prices; customer service prices remain unconfigured;
- deterministic unit, Worker and synthetic-browser qualifications, with no live DevNet mint transaction in CI.

The current implementation does **not** include a trusted production provider price book or provider-rate ingestion, live market-price data, Mainnet or Testnet issuance, checkout/payment, provider billing, artwork generation, artwork upload/hosting/pinning, permanent publication, subscription billing, external registration or liquidity creation. No actual production pricing amount is configured. Media compatibility is based on official documentation; only Phantom has a directly documented fungible-token display path in this registry, Solflare evidence is partial for the current fungible profiles, and other wallets remain unverified.

The provider-cost source catalogue and exact calculation foundation are now present, but live provider integrations/receipts, the fixed AstroCrown service price book, measured internal delivery costs and crypto-compatible supplier qualification remain pending. The next gates include qualifying the hosting/registrar provider pair, adding the live domain-availability and procurement connectors, and separately completing chain-specific Mainnet readiness. Mainnet deployment and payments remain unavailable until all technical, security, fee, recovery, operational and release gates above are satisfied.

## 10. Provider cost qualification and customer price gates

The media supplier shortlist is maintained separately in `media-provider-qualification.mjs`, with source review and qualification gates in `MEDIA-PROVIDER-QUALIFICATION.md`. BlockRun is the preferred evaluation candidate for logo image generation/editing and animation; Agent402 is an alternative evaluation candidate. These are crypto-pay-per-call x402/MPP candidates, not enabled suppliers. Neither is currently marked qualified. The provider-cost entries below describe upstream model-rate benchmarks and must not be mistaken for a direct, crypto-accepting supplier integration or for an AstroCrown customer price.

BlockRun's platform documentation explicitly describes embedded resale. Its documented image API uses live 402 challenges, settlement after successful output and recoverable idempotent jobs. Its direct video API documentation currently specifies USDC on Base; do not assume its Solana video support from the general endpoint catalogue. Agent402 advertises USDC x402/MPP on multiple networks and image/video resources, but exact endpoint network, commercial resale rights, equivalent output quality and async recovery still require qualification. See the supplier qualification note for current source links and test gates.

No provider wallet signer, API request, 402 payment, generation or provider fallback is wired into the customer-facing Composer. When later integrated, NOVA must wait for confirmed customer payment before procurement, pay one provider for one operation, reconcile ambiguous outcomes before any retry, and stop rather than substitute a materially lower-quality supplier.

The source-backed supplier cost catalogue lives in `provider-cost-catalogue.mjs`; its unit tests use exact integer arithmetic. It is internal evidence only and is separate from the empty customer-facing `VERIFIED_SERVICE_PRICE_BOOK`.

### Provider candidates and cost semantics

- **Logo generation — OpenAI GPT Image 2.6:** standard token-metered rates are $5/million text input tokens, $8/million image input tokens and $30/million image output tokens. Image output token usage depends on size and quality. A fixed per-image fee cannot be derived without the request's usage data.
- **Animation — Replicate MiniMax H3 Lite:** published promotional rates are $0.0125 per output/reference-video second at 480P and $0.02 at 768P, with the 50% promotion ending December 31, 2026. The module refuses to reuse the rate after that date. The current candidate output format is MP4; MOV conversion has no qualified provider cost.
- **Canonical permanent publication — ar.io Turbo/Arweave:** one-time dynamic per-byte storage cost, $0.00002 per data item, and a variable top-up infrastructure fee. Exact file size, 105 KiB per-item limit, wallet-side remaining allowance, separate deployment/network cap, current provider quote, payment method, fees and expiry are mandatory. The wallet SDK's `getFreeStatus()` is advisory; check deployment-wide `/info` limits too, and treat the upload service decision as authoritative. USDC on Solana is listed as a supported just-in-time route; this is not an integrated payment capability.
- **Managed mirror — Cloudflare R2 Standard:** an account-metered candidate, with a shared monthly free allowance and no R2 egress fee. New pay-as-you-go subscriptions from January 1, 2027 use $0.0185/GB-month; eligible subscriptions opened before that date retain $0.015 until March 15, 2027. Standard Class A/B operations are $4.50/$0.36 per million. Actual marginal cost needs pre-order account usage and subscription-start data. R2 is not represented as permanent storage.
- **Continuity runtime — Cloudflare Workers:** keep the Free plan if it meets requirements. The Paid plan has a $5/account-month minimum, included monthly request/CPU allowances and metered overages. Do not enable or charge this minimum without a demonstrated operational requirement.
- **Pinata:** included as an alternative IPFS pinning/gateway benchmark, not as canonical permanent storage.

The internal supplier-cost module:
- meters image token usage and video output/reference seconds using exact integer arithmetic;
- expires the H3 Lite promotional rate at its published end date;
- calculates R2 incremental account-level cost only when prior account usage and subscription start date are known, and applies shared free-tier allowances and Cloudflare billing-unit rounding;
- qualifies Workers Free usage or calculates Paid account cost only when Paid is already confirmed active;
- allocates supplied shared monthly operating costs internally with deterministic remainder handling;
- validates a byte-specific live Turbo quote and current free-allowance check;
- assesses whether an already-approved fixed AstroCrown service price covers the most expensive qualified, compatible supplier that accepts cryptocurrency, plus measured internal delivery and allocated shared operating costs. It reports a coverage gap or remaining headroom but never derives or changes the customer price.

These calculations do not populate the customer price book. AstroCrown's fixed customer price book is a separate product/commercial decision. Actual supplier payments require the provider's supported crypto route and, where needed, a verified conversion quote; no assumption is made that USD is identical to USDT or USDC.

Permanent publication and continuity remain separate: a canonical Arweave publication is one-time and independent of the annual Token Continuity service; R2/Workers provide managed mirror and monitoring functions that may pause on lapse. Shared infrastructure, supplier fallback and procurement are handled internally. A domain registration is included in the fixed Logo Hosting service price for one eligible domain; the registration period and renewal obligations must be clear before that service is offered.

No API credentials, provider uploads, Turbo top-ups, Cloudflare plan changes, checkout, payments or deployments are part of the catalogue. External registry submission and liquidity/DEX integration remain unpriced until a specific provider/venue and its actual terms are qualified.

## 11. Solana Mainnet RPC security boundary

The repository includes an authenticated Worker-side Mainnet RPC gateway in `development/account-continuity/worker/src/solana-rpc-proxy.js`. It accepts only bounded, allowlisted read-only RPC methods, rejects shared public Solana Mainnet endpoints, requires HTTPS, disables redirects and does not return the upstream provider URL. The Worker expects the server-only `TOKEN_STUDIO_SOLANA_MAINNET_RPC_URL` secret, which is not currently configured. The account API route requires an authenticated AstroCrown Account session and applies separate Account/provider rate limits. Generic `sendTransaction` is rejected; there is no general-purpose signed-transaction relay.

The Mainnet identity-check client in `development/token-generator/solana-mainnet-rpc.mjs` is wired into `composer.js` and calls this authenticated same-origin gateway only when the user explicitly requests the read-only identity check. It sends only `getGenesisHash`, verifies the fixed Solana Mainnet Beta identity and cannot construct, simulate, sign or submit a transaction. Its browser request contract is covered by mocked tests. Because the private provider secret remains unconfigured, a live provider identity result has not been qualified and the gateway fails closed without a public RPC fallback.

This read-only identity integration does **not** constitute a Mainnet transaction adapter. Mainnet transaction construction, signer/network qualification, token-specific semantic validation, preflight, signing, submission, finality, independent readback, management and uncertain-result recovery remain unavailable and unqualified. The current issuance/write path is DevNet-only. Keep Mainnet creation and management disabled until the separate provider, transaction, security, operational and release gates in `SOLANA-PRODUCTION-RPC-GATEWAY.md` pass.
