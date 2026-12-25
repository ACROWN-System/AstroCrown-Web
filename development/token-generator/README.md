# AstroCrown AI/SI Token Generator

**Current status:** Mainnet-first, multichain configuration preview; no wallet, network, payment or deployment actions.  
**First implementation date:** 2026-12-25

## Product behavior established in this workstream

- Mainnet is the default operating mode in NOVA Token Composer.
- Testnet and DevNet remain explicit alternatives.
- One provider-neutral composer uses a chain capability registry and chain-specific adapters.
- Only adapters with a real, qualified configuration path are selectable. Solana is currently a local configuration/instruction-plan preview; other chain families and networks remain visible as candidates but cannot be selected as implemented.
- The creator may set a declared reference price without creating an exchange or liquidity pool. The UI distinguishes that declaration from observed market prices and executable trading prices.
- Every required and selected optional feature has its own quote line. One-time and recurring amounts, fixed quotes and estimates, currencies, provenance and expiry remain distinct.
- Missing provider pricing is shown as pending, never as zero. The quote cannot be confirmed while required or selected items remain unpriced.
- Users can save their configuration and selected feature set locally in the current browser. This preview does not create an account-backed order.
- The Token Continuity subscription covers ongoing AstroCrown-managed services; the token and canonical permanent publications do not depend on renewal.

## Current implementation boundary

The page performs local validation and displays a human-readable Solana configuration/instruction-plan preview. It does not connect a wallet, call an RPC, create executable SDK instructions, estimate live gas, sign, pay, deploy or broadcast. It has no live provider price book, so the quote UI deliberately reports prices as pending instead of inventing amounts.

The first Solana validator uses exact BigInt arithmetic and checks the selected network identifier. It is not a generic validator for other chains.

## Run deterministic tests

From the repository root:

    node --check development/token-generator/chain-capabilities.mjs
    node --check development/token-generator/pricing.mjs
    node --check development/token-generator/solana-token-config.mjs
    node --check development/token-generator/composer.js
    node --test development/token-generator/tests/*.test.mjs

## Next qualification milestones

1. Research and approve the first production chain matrix and each chain's token standards, wallet, metadata, transaction and verification capabilities.
2. Select and pin each chain's supported SDK/program clients and wallet-signing contracts.
3. Integrate trusted, server-issued provider/network quotes and quote expiry; keep fees separated by currency and cadence.
4. Qualify Mainnet wallet signing, deployment, fee handling, recovery and independent on-chain verification per adapter before enabling that adapter's deployment path.
5. Qualify test-network deployment and use the resulting generator for ACROWN-DEV only after the authoritative token parameters are reconciled.
6. Qualify permanent metadata publication, identity compatibility, external submissions and annual continuity service operations.

The AI website generator for token projects remains a separate future capability.
