# AstroCrown AI/SI Token Generator

**Current status:** Solana Devnet configuration preview only.  
**First implementation date:** 2026-12-25

## What exists in this first slice

- A separate Token Generator development subsystem.
- A Solana Devnet-only configuration interface.
- Exact supply conversion with `BigInt` and u64 overflow validation.
- Explicit mint-authority and freeze-authority choices with warnings.
- A human-readable, non-executable Solana instruction plan.
- NOVA's step-by-step highlighted composition viewer.
- A disabled Mainnet entry.
- A staging-only static-page allowlist entry and build qualification tests.

## What does not exist yet

No wallet connection, executable blockchain SDK instructions, fee quote, signature request, transaction broadcast, mint deployment, payment, production data, external registry submission, metadata publication, animation generation, liquidity provisioning or swap route is implemented by this slice.

## Run deterministic tests

From the repository root:

```sh
node --check development/token-generator/solana-token-config.mjs
node --check development/token-generator/composer.js
node --test development/token-generator/tests/*.test.mjs
```

## Next milestones

1. Qualify a pinned Solana Kit and generated-program-client stack.
2. Implement explicit wallet-connected Solana Devnet transactions.
3. Independently verify the resulting mint and token account state.
4. Use the qualified generator to create ACROWN-DEV after reconciling the ACROWN supply/decimal specification with Solana's u64 base-unit limit.
5. Qualify metadata, token identity, compatibility and later exchange integrations.

The AI website generator for token projects is a separate future capability and intentionally deferred.
