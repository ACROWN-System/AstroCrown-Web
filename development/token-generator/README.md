# AstroCrown Token Studio

**Current status:** Mainnet-first, multichain configuration preview with an explicit, read-only Solana DevNet identity check and non-persistent public-address wallet connection. No token transaction, signing, payment or deployment action is enabled.  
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

The page performs local validation and displays a human-readable Solana configuration/instruction-plan preview. In DevNet mode, the user may explicitly run one read-only `getGenesisHash` identity check and then choose a compatible Wallet Standard provider to connect a public address. This connection does not sign a message or transaction and does not submit an on-chain write. The wallet client disables silent reconnection and browser persistence; the connection is cleared when leaving DevNet or rerunning the identity check. Token Studio does not yet create executable Token Program transactions, estimate live fees, sign, pay, deploy or broadcast. The quote UI has no live provider price book and deliberately reports prices as pending instead of inventing amounts.

The first Solana validator uses exact BigInt arithmetic and checks the selected network identifier. It is not a generic validator for other chains.

## Run deterministic tests

From the repository root:

    node --check development/token-generator/chain-capabilities.mjs
    node --check development/token-generator/pricing.mjs
    node --check development/token-generator/solana-token-config.mjs
    node --check development/token-generator/composer.js
    node --check development/token-generator/solana-devnet-rpc.mjs
    node --check development/token-generator/solana-devnet-wallet.mjs
    node --test development/token-generator/tests/*.test.mjs
    npm ci --prefix development/token-generator
    npm run build --prefix development/token-generator

## Next qualification milestones

1. Research and approve the first production chain matrix and each chain's token standards, wallet, metadata, transaction and verification capabilities.
2. Complete Solana DevNet token creation using the generated Token Program client, explicit wallet signing, live rent/network fee calculation, confirmed submission and independent mint/supply verification.
3. Add a reviewed, pinned Solana RPC plugin only with the first transaction implementation; keep DevNet and Mainnet endpoints and chain identity isolated.
4. Integrate trusted, server-issued provider/network quotes and quote expiry; keep fees separated by currency and cadence.
5. Qualify Mainnet wallet signing, deployment, fee handling, recovery and independent on-chain verification per adapter before enabling that adapter's deployment path.
5. Qualify test-network deployment and use the resulting generator for ACROWN-DEV only after the authoritative token parameters are reconciled.
6. Qualify permanent metadata publication, identity compatibility, external submissions and annual continuity service operations.

The AI website generator for token projects remains a separate future capability.

## Read-only Solana DevNet identity gate

`solana-devnet-rpc.mjs` is the first network-facing adapter slice. When explicitly invoked by a future user-facing DevNet check, it sends exactly one JSON-RPC `getGenesisHash` request to the fixed official public DevNet endpoint and accepts only the expected full DevNet genesis hash. It is read-only, bounded by a timeout and response-size limit, does not follow redirects, and does not accept a caller-supplied endpoint. It cannot request an airdrop, sign or submit transactions.

The test suite injects a fake Fetch implementation and covers the request contract, correct and incorrect cluster identity, malformed responses, HTTP failures, response size, network failure and timeout. Tests do not contact the public network.

Solana's official guidance recommends Devnet for application development, states that Devnet assets have no real value and that the cluster can reset, and warns that its public RPC is shared, rate-limited and not intended for production. The Devnet RPC airdrop method is closed; test SOL is obtained through the official faucet. Token Studio must never assume funds are available or automate an airdrop. See [Solana clusters and public RPC endpoints](https://solana.com/developers/docs/references/clusters) and [Solana getGenesisHash RPC](https://solana.com/developers/docs/rpc/http/getgenesishash).

For the next transaction-construction stage, current Solana documentation recommends `@solana/kit` and generated program clients such as `@solana-program/token`. Dependency selection and exact versions remain a separate reviewed change; no wallet or transaction dependency is added by this read-only slice. See [Solana JavaScript/TypeScript SDK guidance](https://solana.com/developers/docs/clients/official/javascript) and [Create a Token Mint](https://solana.com/developers/docs/tokens/basics/create-mint).

This milestone verifies endpoint identity only. It is not a token-creation qualification and does not enable any write method.


## Solana DevNet public-address wallet connection

The isolated Token Studio package pins `@solana/kit` 8.7.0, `@solana/kit-plugin-wallet` 0.23.0 and Vite 8.4.6. The build bundles the application and its dependencies into local static assets; the staging publisher copies only the built output, not the unbundled source modules. The package and its lockfile are separate from the shared account Worker.

A wallet client is initialized only after the user explicitly verifies the fixed DevNet endpoint. Wallet Standard providers are discovered for `solana:devnet`; the user must choose a provider and approve its connection prompt, even when only one provider is available. `autoConnect: false` and `storage: null` are enforced. The current page displays the public address, tracks wallet/account changes and offers explicit disconnect. It clears the session when the selected mode changes or identity verification is repeated.

This is a wallet-connection capability, not transaction authorization. The current UI does not call message-signing, transaction-signing, airdrop, or transaction-submission methods. Mainnet wallet connection remains unavailable in Token Studio until a separately qualified Mainnet client and release gate exist.
