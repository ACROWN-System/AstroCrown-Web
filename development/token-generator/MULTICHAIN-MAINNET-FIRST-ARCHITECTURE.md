# AI/SI Token Generator — Multichain, Mainnet-First Architecture

**Status:** Candidate product workstream; current delivery is a local, non-executable configuration and quote-interface preview.  
**Date:** 2026-12-25  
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

## 8. Isolation and staging boundary

The Token Generator remains independent of the existing account and Genesis Worker, D1 identifiers, treasury, payment acceptance and credentials. Do not reuse the pinned account staging D1 or Genesis data stores for token generation, orders, quote records or financial accounting. No production resource, paid provider or live network operation is introduced by the current preview.

The current page is included in the static staging asset allowlist only after its source status is transformed to an explicit STAGING label. The preview has no wallet connector, RPC request, payment route or transaction method.

## 9. Current implementation and next gates

The current slice implements:
- Mainnet-first mode selection with Testnet and DevNet alternatives;
- a capability registry that permits only the local Solana configuration preview and identifies other candidates without enabling them;
- exact Solana supply validation and a non-executable network-specific instruction-plan preview;
- creator-declared reference-price input, explicitly distinguished from market price;
- a transparent feature quote interface and exact BigInt quote calculator;
- local browser saving of the token configuration and chosen options;
- tests for chain eligibility, pricing arithmetic, required/optional items, recurring cost separation and staging publication boundaries.

The current slice does **not** include provider rate ingestion, live market-price data, RPC access, wallets, signatures, transaction submission, deployment, payment, provider billing, permanent publication, subscription billing, external registration or liquidity creation. No actual production pricing amount is configured.

Next, qualify the launch chain matrix, then implement and independently test each adapter and its trusted fee/price sources. Mainnet deployment and payments remain unavailable until all gates above are satisfied.
