# AI/SI Token Generator — Solana Devnet MVP Architecture

**Status:** Development workstream; first slice is a local deterministic preview only.  
**Date:** 2026-12-25  
**Product capability:** CAP-0016  
**Roadmap:** RM-0011 (foundation), RM-0012 (ACROWN-DEV follow-on)

## 1. Purpose and scope

Build an AstroCrown-owned token generator with chain-specific adapters behind one guided user experience. Begin with Solana Devnet, then use the qualified generator to create ACROWN-DEV as a separate test mint.

The AI website generator for token projects is explicitly deferred to a separate future workstream. It must not delay the token generator or ACROWN-DEV.

This document does not approve public Mainnet operation, payments, paid infrastructure, commercial service terms or any jurisdiction-wide access restriction. It does not replace the authoritative ACROWN token specification or the project's governance approval process.

## 2. First supported slice

The current implementation contains only:

- Solana Devnet selection (fixed; no unsupported networks are displayed as selectable).
- Classic SPL Token mint configuration fields: name, symbol, decimals, initial supply, mint-authority policy and freeze-authority policy.
- Deterministic local validation.
- Exact decimal-to-base-unit conversion using BigInt.
- A human-readable, non-executable mint instruction plan.
- NOVA's step-by-step highlighted composition preview.
- A disabled Mainnet entry with an explicit Coming Soon status.

It does **not** connect a wallet, construct executable SDK instruction objects, estimate live fees, request signatures, submit transactions, deploy a mint, accept payment, publish token metadata, generate images/animations, create liquidity or submit external listings.

## 3. Why Solana requires an instruction/configuration viewer

An ordinary SPL token is not deployed as a new Solidity contract. The mint is account state owned by the existing Solana Token Program. The mint account stores supply, decimals, mint authority and freeze authority. A standard mint-creation flow creates the mint account, initializes it, optionally creates/derives a recipient token account, and mints the initial supply.

The NOVA viewer must therefore present the actual Solana mint configuration and planned program operations. It must not fabricate per-token source code or imply that an SPL token has its own custom contract source.

Official references:

- Solana JavaScript clients: https://solana.com/developers/docs/clients/official/javascript
- Solana frontend client guidance: https://solana.com/developers/docs/frontend/client
- Create a mint: https://solana.com/developers/docs/tokens/basics/create-mint
- Token-2022 CLI and extensions: https://solana.com/developers/docs/references/spl-token-cli
- Token standards overview: https://solana.com/developers/docs/tokens

The current Solana frontend documentation recommends the newer `@solana/kit` and generated program clients such as `@solana-program/token` and `@solana-program/token-2022` for new integrations. The legacy `@solana/spl-token` package is coupled to the older web3.js v1 API; do not add it without a specific compatibility decision. The next wallet-signed execution milestone must pin and qualify one coherent SDK/client stack before creating transactions.

## 4. Exact supply and u64 validation

Solana's mint supply uses an unsigned 64-bit base-unit integer. The maximum is:

`18,446,744,073,709,551,615` base units.

All conversion must use integer arithmetic. JavaScript Number and floating-point calculations are not acceptable for token supply, prices, balances or payment amounts.

The earlier ACROWN supply concept of 4 quadrillion whole tokens has an important consequence:

- At 0 decimals: 4,000,000,000,000,000 base units.
- At 3 decimals: 4,000,000,000,000,000,000 base units, within u64.
- At 4 decimals: 40,000,000,000,000,000,000 base units, above u64.

Therefore, 4 quadrillion whole tokens cannot be represented with four or more decimals in a single ordinary Solana mint. This must be resolved against the authoritative ACROWN specification before ACROWN-DEV parameters are approved. The Token Generator must reject an overflow locally and explain why.

The current user interface offers 0–9 decimals as an MVP usability range, not as a claim about the full protocol range.

## 5. Authority semantics

- Retaining mint authority allows additional supply to be minted by the authority while it remains active.
- Revoking mint authority is an on-chain authority change that cannot be reversed through the Token Program's normal mint-authority mechanism.
- A freeze authority can freeze token accounts under the applicable Token Program rules; users must be shown this consequence.
- The creator wallet is the intended authority only after a later wallet-connection and deployment flow explicitly resolves and confirms the address.
- Do not infer that AstroCrown, NOVA, an administrator or the project's governance controls a user's mint authority.

The current preview shows the policy choice and its consequences. It does not assign a real public key.

## 6. Chain adapter boundary

The product experience should be chain-neutral, while each chain adapter owns its own token standard, capabilities, metadata, address rules, instruction construction and transaction verification.

Planned adapter order is not an implementation claim:

1. Solana Token Program (classic SPL) — first.
2. Solana Token-2022 — separate qualification for extensions, including metadata.
3. EVM networks — ERC-20 templates with pinned compiler and reviewed libraries.
4. TRON — TRC-20 adapter.
5. Bitcoin — separate UTXO asset/wallet behavior; do not misrepresent Bitcoin as an ERC-20 token.

Do not expose a chain/standard as selectable until its adapter and capability set have passed qualification.

## 7. Wallet and transaction boundary

AstroCrown account authentication and transaction authorization are separate. A wallet message signature used to authenticate an AstroCrown account does not authorize mint creation, token minting, authority changes, fees or payments.

The future execution path must:

- Display the selected wallet, public key and exact network.
- Build a transaction only for the selected testnet and selected mint configuration.
- Show the complete transaction purpose and estimated network fee.
- Require separate wallet approval for each transaction or explicitly bounded, revocable multi-step operation.
- Never collect private keys, seed phrases or recovery words.
- Verify the resulting mint address and finalized transaction independently.
- Fail closed on wrong network, mismatched mint configuration, stale blockhash or unavailable RPC.
- Record the mint address, transaction signatures, program IDs, decimals, authorities and relevant metadata references.

No such transaction path is included in this slice.

## 8. Test Mode and Mainnet Mode

Test Mode is the first public-development target and uses testnet assets with no financial value. It may eventually use faucets, external testnet DEXs and a local liquidity simulator.

Mainnet Mode must remain separately configured and disabled until its production infrastructure, signing boundaries, service pricing, payment routes, operational monitoring and applicable launch requirements have each been qualified. It must not be enabled by a client-side toggle.

A testnet mint is a different on-chain object from a Mainnet mint. Mainnet requires a new deployment and new address; no testnet asset is converted into a mainnet asset.

## 9. Token identity and ecosystem integrations — later milestones

After the minting adapter is qualified, extend it with:

- Blockchain-standard-aware metadata capabilities.
- Canonical static artwork and optional animation only when the chosen token standard permits the metadata field.
- Platform-by-platform wallet/explorer/exchange compatibility evidence before the user selects a format.
- Persistent metadata and artwork references independent of the AstroCrown website domain.
- External registry submission tracking with clear distinction between submitted, approved and displayed.
- AstroCrown token directory integration.

Token creation does not guarantee third-party wallet display, registry approval, liquidity, exchange listing or market demand. Liquidity provisioning and swap routing are separate exchange capabilities and remain outside this slice.

## 10. Separation from existing services

The Token Generator is a separate subsystem. Do not add its routes, migrations, credentials or payment state to the existing account/Genesis Worker.

- Do not use the pinned staging account D1 database for token deployments or generator financial records.
- Do not use the Genesis/supporters database for Token Generator records or fee accounting.
- Do not change Genesis payment acceptance, treasury destinations, purchase allowances or ACS reserve.
- Do not deploy a new Worker or create a paid resource as part of this preview.

## 11. Later AI website generator

A separate AI website generator may later help token creators build project websites. It is not part of the Token Generator MVP, token metadata publication or ACROWN-DEV work package. Its provider costs, security, domain ownership, hosting, generated-code review and ongoing maintenance will require a separate design.

## 12. Acceptance gates for the next execution milestone

Before enabling real Solana Devnet transactions:

1. Pin the currently supported Solana Kit and generated-program-client stack.
2. Qualify the selected wallet-standard signing and transaction APIs.
3. Test mint creation, initial mint, associated token account creation and authority changes against Solana Devnet.
4. Test wrong network, insufficient SOL, RPC failure, stale blockhash, rejected signature, failed transaction and confirmation/finality behaviors.
5. Verify mint account state and token supply from an independent RPC/explorer source.
6. Preserve test evidence and all transaction signatures.
7. Keep Mainnet, payment and shared account/Genesis data paths unreachable.

## 13. Development status

The first slice is a static AstroCrown page, deterministic local configuration validation and an explanatory instruction-plan animation. It is not yet a wallet-connected or deployed token generator. The page is published through the existing staging asset allowlist only after the staging build transforms its environment label; it performs no network or wallet operation.
