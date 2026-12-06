# AstroCrown Transaction Automation Authority and Swap Readiness

**Status:** Development implementation; permission proposals and server-side guardrails only  
**Release state:** NOT ENABLED FOR AUTOMATED SPENDING  
**Implementation branch:** `feat/transaction-automation-authority-2026-12-06`, stacked on wallet identity PR #254  
**Scope of this stage:** EVM EOA identities and same-chain ERC-20 swap permission records

## 1. Purpose and authority boundary

AstroCrown account authentication, wallet connection, additional-wallet linking and transaction automation are different authorities.

- Account authentication proves control of the immutable primary owner wallet. It does not permit spending.
- An additional wallet's existing `wallet-capabilities-only` link remains limited to connection/capability metadata. It does not grant transaction authority.
- A transaction-automation grant is a separate, explicit, versioned permission with its own challenge, wallet proofs, limits, expiry and audit record.
- A signed AstroCrown proposal message is off-chain consent evidence only. It does not create an ERC-20 allowance, Permit2 approval, ERC-7715 permission, smart-account session key or other chain permission.
- A database row or server session is never treated as proof that a wallet has granted an on-chain spending capability.

The current Worker deliberately has an empty `ACTIVE_TRANSACTION_AUTOMATION_ADAPTERS` registry. No adapter can currently execute a swap, create a chain authorization, or activate a grant. This is intentional fail-closed behaviour, not a claim of completed unattended trading.

## 2. First permission model

The initial schema supports both account-owner-controlled automation and agent-controlled automation. The account owner is the grantor in both cases; the operator identity is recorded separately.

A grant binds all of the following:

- the AstroCrown account and the immutable primary owner wallet;
- the exact source wallet (CAIP-10);
- the exact source and destination ERC-20 contracts (CAIP-19);
- the exact spender/router account and recipient wallet;
- a per-swap maximum, rolling 24-hour cap and lifetime cap in raw token base units;
- maximum slippage and a maximum number of trades per rolling 24 hours;
- the operator type and stable operator identifier;
- a distinct EVM identity wallet for an agent operator;
- mandatory review date, fixed expiry and non-delegable status.

The first slice rejects cross-chain swaps and bridges. Chain identifiers must match across source wallet, both tokens, spender and recipient. Token symbols, ticker labels and logos are not asset identities. Different contracts and different chains always represent different assets.

The current input limits are intentionally conservative: a grant expires within 30 days, review is due within seven days, slippage is capped at 300 basis points, and trade count is capped at 100 per rolling 24 hours. These are engineering guardrails for this prototype, not final commercial strategy settings.

The scope is immutable after creation. Changing an asset, wallet, recipient, spender, limit, operator or expiry requires a new grant and new wallet proof. Onward delegation is disabled.

## 3. Grant lifecycle

The proposal flow is:

1. An authenticated account owner requests a short-lived, one-use challenge for an exact scope.
2. The immutable primary owner wallet signs the full, origin-bound off-chain message.
3. If the source wallet is different from the owner wallet, that exact source wallet also signs the same scope.
4. If an AI agent, bot or other operator is delegated, its separately identified wallet signs the same scope.
5. The Worker verifies each signature against the expected address and the current account session, consumes the challenge once, and records the grant as `awaiting_chain_authorization`.
6. A separately qualified chain adapter must request/verify the wallet's actual permission and independently read back its exact scope before the grant can become `active`.

Stage 6 is not implemented. There is no route that inserts a verified chain authorization or activates a grant in this branch. A proposal can therefore never become an active spending grant through the proposal API alone.

The owner can sign a revocation request. That immediately blocks AstroCrown's own execution path. When a chain permission exists, the local status becomes `revocation_pending` until the wallet/chain permission is independently revoked or expires. The UI and audit history must not describe an app-side block as an on-chain revocation.

## 4. Execution boundary

A future executor must not trust a quote response or client-supplied transaction description. A chain-specific decoder must inspect the exact transaction/call data before signing or broadcasting and confirm:

- source chain, source wallet and source token;
- destination token and recipient;
- exact router/spender, allowed contract methods and calldata;
- exact amount, maximum input and minimum output;
- price impact, slippage, quote validity and all swap/protocol fees;
- any additional token approvals, Permit2 approvals, paymaster or native-gas authority;
- the actual chain permission and remaining allowance.

The executor must re-check the grant, chain permission, expiry, review date, revocation state, daily/lifetime usage and trade count immediately before execution. It must reserve the budget atomically and use idempotency keys so retries cannot duplicate a swap or bypass limits. Submitted transactions must remain counted until independent chain reconciliation establishes their final state. An uncertain broadcast must never release reserved spend capacity.

The database adds an optimistic grant-usage version, unique reservation versions, unique account idempotency keys and guarded reservation state transitions. Token quantities are handled as raw integer strings and JavaScript `BigInt`; SQL must never perform floating-point token arithmetic.

## 5. Chain-specific authorization is not universal

### EVM

EVM wallets do not all expose the same delegated-permission API.

- [ERC-7715](https://eips.ethereum.org/EIPS/eip-7715) specifies wallet execution-permission requests, but it is a draft standard and must be feature-detected. The presence of an EIP-1193 provider is not proof that execution permissions are supported.
- [MetaMask Advanced Permissions](https://docs.metamask.io/smart-accounts/advanced-permissions/) is one implementation, not a universal wallet contract. It provides examples of bounded permissions, but exact permission types and extension versions vary.
- [Uniswap Permit2](https://docs.uniswap.org/contracts/permit2/overview) distinguishes one-time SignatureTransfer from reusable AllowanceTransfer. Permit2 itself requires a token-level approval to Permit2. AstroCrown must not default to unlimited approval; an adapter would need a separately bounded prerequisite approval, exact allowance readback, expiry handling and a revocation path.
- A normal ERC-20 `approve` allowance does not express a swap-only method restriction, price limit or recipient constraint. It is not enough on its own to authorize a safe trading agent.

A qualified EVM adapter must bind the wallet permission to the exact token, spender, amount, chain and expiry, and must verify the resulting wallet/chain state. It must also constrain the router call so a broadly approved token allowance cannot be redirected to arbitrary transfers or calls.

### Solana

The SPL Token delegate mechanism is token-account-specific and amount-bounded, but it is not automatically swap-only. A token account has one delegate slot; authorizing a new delegate replaces the existing delegate. An AstroCrown adapter must inspect existing delegate state and must never silently overwrite another delegate. A constrained swap program or equivalent execution boundary is needed before an SPL delegate can safely represent swap-only automation.

### TRON

TRC-20 has token-specific spender allowances, but a plain `approve` does not provide all AstroCrown policy controls by itself. A TRON adapter would need exact contract/address and amount checks, a separate execution constraint, allowance monitoring and tested revocation behaviour.

### Bitcoin

Bitcoin's UTXO model has no general standing ERC-20-style token allowance. A normal swap should retain per-operation wallet signing, such as a wallet-approved PSBT or a separately qualified protocol/script. AstroCrown must not claim unattended Bitcoin Core swap automation from the current BIP-322 account-authentication support.

### Sui, Aptos and Cardano

Sui, Aptos and Cardano account sign-in proof support does not itself create spending authority. Each needs a separately researched and qualified smart-account, capability/session-key or protocol-specific authorization mechanism with its own wallet proof, runtime enforcement and revocation tests.

## 6. Database and privacy controls

Migration `0014_transaction-automation-authority.sql` adds:

- short-lived session-bound proposal challenges;
- immutable, account-owned grants with immutable scopes;
- a separate chain-authorization evidence table;
- append-only audit events;
- idempotent, versioned execution reservations.

The database guards grant status transitions and prevents a grant from becoming active without matching chain-authorization evidence. It prevents a grant from being marked fully revoked while an unexpired chain authorization remains active. A submitted swap cannot be changed into a released reservation to free its reserved amount.

Only public wallet identifiers, canonical asset identifiers, scope limits, hashes, timestamps, public evidence references and audit metadata are stored. No wallet key, seed phrase, mnemonic, raw signature, session token, or agent secret belongs in this register.

## 7. Current implementation status

| Component | Current status |
|---|---|
| Separate permission tables and migration | Implemented in the development branch; CI migration qualification pending |
| Strict EVM/CAIP-10 wallet and CAIP-19 token scope | Implemented |
| Owner, source-wallet and agent proof checks | Implemented in proposal verification |
| Pending grant lifecycle and off-chain proposal receipt | Implemented |
| Append-only audit events and grant/scope immutability | Implemented in schema |
| Daily, lifetime, per-swap, frequency and slippage evaluation | Implemented as fail-closed server guardrails |
| Atomic/idempotent budget reservation primitive | Implemented; not connected to a transaction executor |
| Listing and owner-signed revocation proposal APIs | Implemented |
| Wallet-native permission creation/readback | Not implemented |
| Chain-native revocation / verified revocation receipt | Not implemented |
| Router/call-data decoding and independent transaction reconciliation | Not implemented |
| Automated swap execution | **Disabled** |
| Dashboard controls, reminders and notifications | Not implemented |
| Real-wallet provider qualification and independent audit | Not completed |

## 8. Activation gates

Automated execution remains disabled until every relevant gate passes on the exact candidate commit:

1. Exact supported wallet and extension version tests, including cancellation, account switching, chain switching and unsupported permission feature handling.
2. A chain-native grant flow that produces an independently verifiable permission/allowance and supports expiry and revocation.
3. Strict token, router, method, amount, recipient, minimum-output, slippage and fee decoding.
4. On-chain readback proving actual authorization matches the immutable grant scope.
5. Concurrency, replay, idempotency, reservation recovery and chain-reconciliation tests.
6. Revocation and expiry tests proving no new automation can execute and existing wallet authority is no longer active.
7. A clear dashboard showing each wallet/asset/operator, remaining caps, review date, expiry, chain authority and revocation state.
8. Notifications and audit history for grants, usage, execution, failure, expiry and revocation.
9. Independent security review and separately authorized staging qualification.

Until then, ordinary wallet signing for each individual swap remains the safe path. Account creation, sign-in and wallet linking remain unchanged, and no payment or paid service is enabled by this work.
