# Superseded Solana Devnet MVP Note

**Status:** Historical design note superseded on 2026-12-25.  
**Current architecture:** Multichain, Mainnet-First Architecture (MULTICHAIN-MAINNET-FIRST-ARCHITECTURE.md)

The earlier Solana Devnet-only MVP proposal is no longer the product architecture. The current direction is one multichain NOVA Token Composer with Mainnet selected by default and Testnet/DevNet as alternatives. Solana remains the first local configuration-preview adapter, not the exclusive supported chain.

Retained Solana-specific technical cautions:

- A standard SPL token is mint account state owned by the Solana Token Program; do not fabricate a Solidity-style per-token contract source viewer.
- Supply is represented in unsigned 64-bit base units. Exact BigInt arithmetic is required and overflow must be rejected before a transaction could be built.
- Mint authority and freeze authority choices have distinct consequences and must be explained.
- A preview is not a wallet connection, SDK instruction, signature, transaction, deployment, fee quote or network request.
- The discussed 4 quadrillion whole-token supply fits a Solana u64 base-unit value at up to 3 decimals, but not at 4 or more decimals. This remains a token-parameter question for the authoritative ACROWN specification, not a blanket chain-wide rule.

Do not use this historical note to justify a Solana-only user experience or a Testnet-first commercial product. Consult the current multichain architecture for product requirements and launch gates.
