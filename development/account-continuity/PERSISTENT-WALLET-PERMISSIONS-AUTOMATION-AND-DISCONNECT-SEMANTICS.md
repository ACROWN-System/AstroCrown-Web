# Persistent Wallet Permissions, Automation and Disconnect Semantics

**Recorded:** 2026-12-11  
**Status:** Owner-directed architecture requirements; future implementation gates  
**Scope:** Temporary browser wallet connections, durable feature permissions, long-running bots/automation, recurring crypto payments, chain-level authorizations and global pause/revocation controls  
**Priority:** Preserve now; implement only after the wallet-account foundation and the relevant feature/chain adapters are qualified.

This document records the required separation between a wallet being connected to the AstroCrown website in one browser and durable permissions that allow a feature or external contract to continue operating when the browser is closed or the owner wallet is disconnected.

It complements:
- [Wallet-only account identity and transaction safety requirements](WALLET-ONLY-ACCOUNT-AND-TRANSACTION-SAFETY-REQUIREMENTS.md).
- [Wallet connection success and browser-session confirmation](WALLET-CONNECTION-SUCCESS-CONFIRMATION.md), including the explicit browser-only event introduced in [PR #266](https://github.com/ACROWN-System/AstroCrown-Web/pull/266).
- The separate draft [transaction automation authority work, PR #256](https://github.com/ACROWN-System/AstroCrown-Web/pull/256).

It does not replace those records, authorize an automation service, activate recurring payments, or authorize a deployment.

## 1. The authorities are separate

AstroCrown must not represent all wallet-related state with one generic "connected" flag. At least four independent concepts exist.

### 1.1 Browser wallet connection

This is a temporary, page/browser-level relationship with a wallet provider.

It allows AstroCrown to read the currently exposed public address and network, and to request a new operation-specific wallet interaction when the user deliberately initiates one.

Requirements:

- A Wallet-button connection is created only after the user explicitly selects a detected wallet, accepts the Wallet connection agreement, the address/network are validated, the consent receipt succeeds and a final current-state check passes.
- Current browser connection state is held only in page runtime memory. A page reload starts with no AstroCrown browser connection, even if the extension itself still permits the site to read the account.
- A provider account change, network change, provider disconnection, failed current-state verification or page lifecycle transition must not leave a stale address presented as connected.
- A detected extension or an existing extension permission is not, by itself, an AstroCrown connection.
- Browser connection is not account ownership, account sign-in, an additional-wallet link, an execution grant, a token approval or permission to spend.

The Wallet popup's **Connected wallets** section reports this browser state only. It must not become a dashboard of persistent bot/payment authorizations.

### 1.2 Account owner identity and account session

The immutable primary owner wallet remains the account's identity and owner-proof authority.

A valid AstroCrown account session permits the account owner to inspect and configure account features according to the relevant feature rules. It does not, by itself, authorize spending or grant a bot an ongoing execution capability.

Disconnecting a wallet from the Wallet popup must not log out the account unless the user separately selects the Account sign-out action. Conversely, account sign-out must not be described as revoking chain allowances or external contract permissions.

### 1.3 Durable AstroCrown feature authorization

This is a separate, explicit permission record authorizing a named AstroCrown feature or operator to perform a defined class of future actions.

Examples include:
- A trading bot operating under an approved strategy and strict limits.
- A scheduled or recurring crypto payment.
- A monitoring or execution agent that must continue while the owner is offline.

A durable feature authorization must be bound to the account's immutable owner identity and an exact feature/operator scope. It must not be inferred from browser connection, a previous wallet selection, a login session, a signed generic message or a database row alone.

The authorization must be independently reviewable and auditable. It must carry, as applicable:

- The account and immutable owner-wallet identity.
- The exact feature, strategy, bot or operator identity.
- The exact source wallet and chain/network.
- Permitted asset or contract identifiers, not only tickers or display names.
- The permitted recipient, spender, router or destination contract.
- A maximum amount per action/payment and a rolling period cap.
- A total/lifetime cap, trade/payment frequency and any slippage or other feature-specific limits.
- A start time, mandatory review date, finite expiry and non-delegable status unless a separately approved rule expressly permits delegation.
- The corresponding chain-level permission or contract authorization reference and its independently verified status.
- Append-only records for grant, scope, use, pause, expiry, attempted execution, failure and revocation.

Changing the source wallet, feature/operator, assets, recipient, contract, limits or expiry requires a new explicit authorization. Do not silently broaden or edit an existing grant.

### 1.4 Chain-level or contract-level authorization

A wallet or smart contract may hold a permission that exists independently of AstroCrown's browser state and database.

Examples include:
- An ERC-20 token allowance.
- Permit2 allowances.
- A wallet-native execution permission.
- A smart-account session key or module permission.
- A recurring-payment or subscription contract arrangement.
- A chain-specific delegation or token-account authority.

These are not all equivalent. Their scopes, expiry, persistence and revocation mechanisms vary by wallet, chain, token and contract.

Disconnecting AstroCrown from a browser provider does not revoke an existing token allowance, wallet execution permission, smart-account session or contract subscription. A website-side status change must never be displayed as proof that the underlying on-chain permission has been revoked.

## 2. Browser disconnect must not erase durable permissions

The per-wallet action in the Wallet popup should be labelled to make its scope clear, for example **Disconnect this browser**.

Its confirmation must explain, before the user confirms:

> This removes the wallet's current AstroCrown connection from this browser. It does not pause or revoke persistent bot/automation permissions, recurring-payment authorizations or on-chain approvals. Those remain governed by their separate permission controls. This action also does not necessarily revoke this website's access in the wallet extension; manage that separately in the wallet if supported.

The actual message should be dynamic and should not claim that any bot or payment is active when none is active.

On confirmation, AstroCrown may:
- Remove the temporary in-memory browser-connection entry.
- Clear the selected browser provider and address from the Wallet chooser.
- Stop using that provider through the removed browser connection.
- Emit the browser-connection-changed event for UI consumers.

It must not:
- Delete, overwrite, expire or revoke a durable feature authorization.
- Change a recurring-payment schedule or subscription contract.
- Treat an account logout as an on-chain revocation.
- Claim to revoke the wallet extension's website permission where the provider does not expose a qualified revocation mechanism.
- Use the browser's empty Connected wallets list as evidence that no background feature permission remains.

The browser-only event contract introduced in PR #266 is:

- Event name: `astrocrown:wallet-browser-connection-changed`.
- `connectionScope: "browser-session"`.
- `durableAuthorizationsChanged: false`.
- `wallet` contains the currently verified browser entry, or `null` when no browser entry remains.

A null wallet means only that no AstroCrown browser connection is currently verified in this page. It is not a permission-revocation signal. Any future automation/payment service must use its own durable grant and chain-authorization lifecycle, not this browser event.

## 3. What happens when the browser closes or reloads

On reload or browser close:

- The Wallet popup starts with no browser connection entry and the user must reconnect deliberately before performing an operation that requires the live provider.
- Durable account-level feature authorizations remain recorded with their actual state.
- Any qualified server-side job may continue only if its own durable grant remains active and all required chain-level permissions are independently verified and still valid.
- An on-chain or contract-defined recurring payment may continue according to its contract and authorization conditions, whether or not the website is open.
- A feature that depends on an active browser wallet provider cannot claim unattended operation. It must be paused or described as requiring the owner to reconnect, unless a different qualified execution mechanism exists.

When a user opens the Account dashboard, AstroCrown should show the browser connection and durable permissions separately. For example:

- **Browser wallet:** Not connected in this browser.
- **Automated permissions:** 2 active; last checked [timestamp].
- **Recurring payments:** 1 active; next scheduled payment [verified schedule data].

Only show records and values actually available and freshly verified. Clearly distinguish a recorded AstroCrown grant from a currently verified chain permission. Stale, unavailable or unsupported chain status must be labelled accordingly; never infer that an authorization is still active merely because a database row says so.

## 4. A bot may run 24/7 only under an independently qualified authorization path

The owner must be able to disconnect a browser without accidentally disabling a legitimately authorized long-running bot. Equally, AstroCrown must not assume that an off-chain consent record is enough to execute an unattended transaction.

A future unattended operation must pass all of these gates:

1. The account owner deliberately creates a feature-specific grant with exact operator identity, source wallet, permitted action, assets/contracts, recipients and bounded limits.
2. AstroCrown verifies the required owner and, where applicable, source-wallet and operator proofs. The proofs bind the exact immutable grant scope.
3. A qualified wallet/chain adapter obtains the required chain-level authorization, or a qualified contract arrangement is established.
4. AstroCrown independently reads back the actual chain/contract authorization and proves that it matches the grant's exact scope, limits and expiry.
5. The server-side executor checks the feature grant and chain permission immediately before every action, enforces usage caps, and uses idempotent reservations and transaction reconciliation.
6. The system records execution, failure, usage, pause, expiry and revocation in an auditable history.
7. The operator cannot expand scope, spend beyond limits, replace the owner or re-delegate unless a separate authorization expressly allows it.

If the required wallet/chain execution permission is unavailable, unsupported or unverified, the grant stays non-executable. The system must not work around this by requesting the owner's private key, seed phrase or unrestricted wallet access.

No owner private key, seed phrase or mnemonic may be stored by AstroCrown. A server-side job can only execute through an independently qualified non-custodial wallet, smart-account, scoped permission or contract mechanism whose security and revocation behaviour have passed their own tests.

## 5. Recurring payments are durable permissions, not browser connections

A recurring payment must be a separate, explicit payment authorization. It must not be bundled into ordinary wallet connection, account login, bot connection or a generic agreement checkbox.

Before activation, show and bind at least:

- The source account/wallet and network.
- Exact payment asset and contract/mint.
- Recipient or receiving contract.
- Amount per payment.
- Frequency/schedule and start date.
- Maximum cumulative amount and maximum payment count where relevant.
- Fees/gas responsibility and any separate gas authority.
- End date or finite expiry.
- How to pause, cancel or revoke the arrangement.
- Whether cancellation requires an on-chain transaction, wallet confirmation or gas.

The user must understand whether the payment is executed by an AstroCrown service under a scoped execution grant or directly by an external smart contract. These are different operational paths and must not be represented as one generic "connected" permission.

Each payment must be checked against the active schedule, remaining limit, contract/wallet authority, recipient and asset before execution. Failed, pending, submitted and settled payments must remain distinct states. A payment already submitted to a blockchain may not be cancellable merely by disconnecting the browser or pausing the AstroCrown service.

## 6. Individual controls and global emergency controls

Persistent permission management belongs in an authenticated Account permission dashboard, not in the temporary Connected wallets list.

### Per-feature controls

Each durable authorization should offer only actions that its actual implementation supports, with clear labels such as:

- **Pause** — stop future AstroCrown-side automated execution for that grant. This is an immediate application-side block where the execution service is under AstroCrown control. It does not necessarily revoke chain-level permissions.
- **Resume** — allow execution again only after the grant and the chain authorization are freshly verified and remain within scope.
- **Revoke** — block AstroCrown execution immediately, then complete the relevant chain/contract revocation and verify the resulting state. Keep a `revocation_pending` state until the chain permission is independently confirmed revoked or expired.
- **Cancel recurring payment** — stop future scheduled payments through the actual payment mechanism and verify contract cancellation or the corresponding permission revocation.

The dashboard must show whether an action is an AstroCrown-side pause, an owner-signed revocation request, a wallet permission revocation, a token allowance revocation or a contract cancellation. These must not be collapsed into one optimistic success message.

### Global emergency pause

Provide a clearly visible **Pause all AstroCrown automation** action. It should set a durable server-side execution block for all supported AstroCrown-controlled automated jobs, so future actions are blocked even if the browser is offline.

The pause should:
- Be available through an appropriately authenticated and protected Account control.
- Fail closed if the pause state cannot be confirmed.
- Stop new AstroCrown-controlled actions as quickly as the execution architecture permits.
- Show pending or already-submitted transactions separately; it cannot guarantee cancellation of a transaction already broadcast to a blockchain.
- Not falsely state that chain allowances, external subscriptions or contract permissions have been revoked.

This global pause must not silently disable independent user contracts or the Secure Vault.

### Global permission review and revocation

Provide a separate **Review all persistent permissions** / **Revoke selected or all supported permissions** workflow.

A global revocation interface must enumerate each known grant and the actual chain/contract authority behind it. Before execution, show:
- Which grants and chain permissions are included.
- Which items need an owner wallet confirmation or an on-chain transaction.
- Networks, assets, contracts and expected gas/fees where known.
- Which items are unsupported, unavailable, expired, already revoked or pending.
- That revocation may be partial and may require multiple transactions.

A single user command may orchestrate supported revocations, but AstroCrown must not promise one universal transaction or guaranteed one-click revocation across unrelated wallets and chains. Each item must reach an independently verified result, remain pending, or be explicitly reported as failed/unsupported. Do not label the full operation successful when some permissions remain active or unknown.

Do not include the Secure Vault's independent asset-protection permissions in a generic "revoke all automation" operation. Vault deposits, withdrawals, release conditions and owner protection are controlled by its separate smart-contract design and require their own explicit actions and safeguards.

## 7. Status vocabulary and user-facing truthfulness

Use distinct status vocabulary rather than one generic green Connected badge.

| Domain | Suitable status | Meaning |
|---|---|---|
| Browser connection | Connected in this browser | Current provider/address/network have just passed passive verification for this page |
| Browser connection | Not connected in this browser | No current page-memory connection is positively verified |
| Feature grant | Awaiting authorization | Owner proposal exists but required chain authority is not established |
| Feature grant | Active | Exact grant and required execution authority are currently verified |
| Feature grant | Paused | AstroCrown-side execution is blocked; chain authority may still exist |
| Feature grant | Revocation pending | AstroCrown execution is blocked but external authority has not yet been confirmed revoked |
| Chain/contract permission | Active / revoked / expired / unknown | Status derived from the relevant wallet/chain/contract readback, not from UI state alone |
| Recurring payment | Scheduled / pending / submitted / settled / cancelled / failed | State of the actual payment arrangement and each payment |

When a status cannot be refreshed, show the last verified timestamp and an unknown/stale indicator. Do not substitute a remembered green state for a failed or unavailable readback.

## 8. Current implementation boundary — do not imply future work is already live

As of this record:

- PR #266 implements a temporary browser connection list, current provider checks and explicit browser-only event semantics. Its tests do not prove persistence or operation of bots/payments.
- PR #256 is a separate stacked draft for bounded transaction-automation grant proposals and server-side enforcement. Its documented active adapter registry is empty; proposals remain `awaiting_chain_authorization`, with `spendingAuthorized=false` and `executionAvailable=false`.
- PR #256 does not yet implement wallet-native execution-permission creation/readback, chain-native revocation adapters, an executor, live automated swaps, a permissions dashboard or notifications.
- No complete recurring-payment authorization/dashboard implementation is established by this document.
- The Secure Vault is a separate deferred architecture, not an automation permission and not a target of a global automation-revocation button.

Therefore, the architecture requirements are preserved, but AstroCrown must not currently claim that bots continue to trade 24/7, that recurring payments are active, or that one-click global revocation is available.

## 9. Implementation and qualification order

1. Complete and qualify wallet-account connection, owner identity and linked-wallet boundaries without adding persistent execution to the Wallet popup.
2. Finalize the durable grant schema and lifecycle as a distinct authority from account login and browser connection.
3. Qualify one narrow wallet/chain execution-permission adapter end-to-end, including exact-scope readback, expiry, pause, revocation and real-wallet behaviour. Until then, execution remains disabled.
4. Implement a minimal authenticated permission dashboard that presents current state and honest limits.
5. Add recurring-payment support only through a separately qualified asset/chain/contract payment model and explicit user authorization.
6. Add global pause and per-item revocation after individual grant and chain-level lifecycle controls are proven.
7. Add a global revocation orchestrator only after each supported adapter reports reliable success, pending, failed and unsupported outcomes.
8. Conduct independent security review and separately authorize staging qualification before any live automation or payment activation.

No stage authorizes production deployment, paid infrastructure, bank/card payments, shared D1 migration or a change to the $0 budget constraint.

## 10. Non-negotiable acceptance tests

- Disconnecting a wallet in the Wallet popup clears only its current browser connection and active chooser selection.
- The browser event reports `connectionScope: "browser-session"` and `durableAuthorizationsChanged: false` on both connect and disconnect.
- Browser reload starts with an empty browser Connected wallets list but does not mutate existing durable grant or chain-permission records.
- A durable bot authorization remains active across browser disconnect/reload only when its own grant and actual chain authority are still independently valid.
- An unverified or unsupported grant cannot execute.
- Account login, account logout and additional-wallet linking cannot silently grant, pause or revoke a durable execution permission.
- Pausing an AstroCrown job blocks subsequent app-side execution but is not represented as chain revocation.
- Revocation is not marked complete until the relevant external permission/contract status is independently verified.
- Recurring payment scope binds asset, network, recipient, amount, schedule, total limit and expiry.
- Global Pause blocks future AstroCrown-controlled automation without claiming to cancel submitted blockchain transactions or revoke external contract allowances.
- Global revocation reports each item and partial outcomes accurately.
- Secure Vault actions remain outside generic automation pause/revocation.
- No seed phrase or owner private key is requested or stored.
