# Protected Operation Continuity

**Status:** Approved architecture requirement; feature-specific implementations remain pending.  
**Decision date:** 22 December 2026  
**Scope:** Account sessions and future order, payment, Token Generator and blockchain workflows.

## 1. Purpose

An account session is an authentication boundary, not the lifetime of a business operation. Expiring a browser session must not unintentionally discard, duplicate, cancel or misreport work that has already been accepted by the service.

This document records the shared contract for future operation-owning services. It does not claim that trading, payment, Token Generator or deployment workflows are already implemented.

## 2. Implemented in the current account branch

- The Worker enforces a 60-minute server-observed inactivity timeout and a 4-hour-30-minute absolute maximum lifetime, whichever occurs first.
- The Worker exposes both the server-calculated inactivity deadline and absolute expiry to authenticated account UI.
- The shared header displays a session countdown aligned beneath the Account control.
- The timer uses green for normal operation, yellow in the 15-to-5-minute warning period, and red during the final five minutes.
- A low-opacity reddish viewport tint and softly pulsing perimeter border appear during the warning period. The tint is capped at 1.8% opacity and never intercepts pointer or keyboard input.
- The Continue session control appears when the warning starts. It refreshes only the inactivity deadline through an authenticated status request; it cannot extend the absolute lifetime or grant transaction authority.
- If the absolute deadline is the earlier limit, the control offers sign-in again rather than falsely promising an extension.
- Reduced-motion preferences disable the animated transition and border pulse.

The session-indicator and Worker code on commit `c1f17927a2c35ecaa7b1d62027fe2da72a3ced39` passed the eight PR CI workflows. Review and merge remain separate gates. No production deployment has occurred.

## 3. Operation continuity contract

Every future feature that creates consequential or long-running work must preserve an operation-specific state independent of the browser session.

The operation-owning service should define, as appropriate:

- A unique operation ID bound to the correct AstroCrown account.
- A typed operation kind and explicit state machine.
- A durable record of accepted inputs and completed steps.
- Idempotency protection so retries, refreshes and reauthentication cannot create duplicate side effects.
- References to external payment intents, order IDs, job IDs, blockchain transaction hashes or other execution records.
- Clear cancellation, expiry, retry and reconciliation rules.
- An authenticated recovery path that returns the actual authoritative state, not a stale copy of the previous screen.
- An audit trail for consequential state transitions.

Do not introduce one generic framework or database table before the actual operations and ownership boundaries are known. Implement the smallest appropriate record and state machine inside the service that owns the operation, following this shared contract.

## 4. Feature-specific implementation status

| Feature | Status | Required continuity behaviour |
|---|---|---|
| Market offer / order purchase | Not implemented in the account Worker; trading execution is disabled in this staging page | Browsing or selecting an offer does not reserve it. After the buyer commits to Buy and the server accepts the requested quantity, reserve it atomically where the execution model supports it. Keep reservation and accepted order state independent of the browser session. |
| Plan, tier or service payment | Not implemented / payment acceptance disabled | Persist a purchase or payment-intent ID, amount, currency/asset, network, price/quote expiry and provider reference. Reconcile authoritative server-side payment events. Never create a second charge when recovering from a timeout or lost return page. |
| Token Generator draft | Not integrated with an account-owned durable operation record | Preserve the user's configuration and current development state, bound to the owning account. Recover the same draft after reauthentication. |
| Token Generator job | Persistent job continuity is not connected to the account session lifecycle | Give each accepted generation job a durable ID, status, input/configuration reference, completed steps, outputs and idempotent retry behaviour. Session expiry must not restart or erase accepted background work. |
| Token deployment / wallet execution | No general Token Generator deployment workflow is enabled here | Preserve the unsigned transaction details before wallet authorization. Require explicit operation-specific wallet approval. After broadcast, track the transaction independently by chain and transaction reference; never silently sign or rebroadcast during recovery. |
| Other consequential workflows | Feature-by-feature implementation required | Use the same operation ID, state, idempotency, recovery, expiry and reconciliation principles appropriate to the service. |

## 5. Offer reservation boundary

An offer must not be reserved merely because a user opens or selects it. Reservation may begin only after the user explicitly commits to the purchase through the Buy action and the server successfully checks and reserves the requested quantity.

For an order-book or centralized marketplace, use an atomic server-side reservation with a defined expiry. For a decentralized exchange or peer-to-peer smart-contract offer, a UI countdown is not sufficient: exclusivity requires an appropriate on-chain or otherwise enforceable mechanism.

A browser session expiring must not release an already accepted order or reservation. Release only after the owning service confirms completion, cancellation or a properly reconciled expiry. An unresolved broadcast or execution result must be reconciled before releasing or retrying.

## 6. Session expiration and sensitive work

The global session indicator is a warning about account authentication only. It does not reserve offers, keep payment quotes valid, preserve a token-generation job, or authorize a wallet transaction.

A protected operation can require reauthentication at a safe boundary. Reauthentication must restore its real state and must not automatically repeat an external side effect. Wallet connection, account authentication and transaction authorization remain separate.

## 7. Required qualification scenarios

Before enabling the related feature, test session expiry, refresh, navigation, browser closure and network interruption at meaningful boundaries:

1. Offer viewed/selected before Buy; confirm no reservation exists.
2. Buy committed; confirm the accepted reservation survives sign-out and reauthentication.
3. Payment started, provider response pending, payment succeeded but browser return lost, and payment failed; confirm no duplicate payment or false success.
4. Token draft being edited; confirm the account-owned draft can be recovered.
5. Token-generation job queued, running, completed and retried; confirm the same job and outputs are recovered without duplicate execution.
6. Wallet prompt open before signature; confirm no automatic signature or broadcast.
7. Transaction broadcast with delayed confirmation; confirm recovery tracks the same transaction and never broadcasts it again automatically.
8. Absolute session expiry during any of these stages; confirm the operation state and account security boundaries remain distinct.

Assertions must verify both user-visible state and authoritative server/contract state. Use isolated CI fixtures and synthetic accounts; do not use funded wallets or shared production data for routine qualification.

## 8. Non-goals

- No unlimited session extension or background keep-alive.
- No implicit wallet signing, token approval, transfer, payment or deployment.
- No reservation merely from browsing or opening an offer.
- No promise that an expired market quote or seller offer remains available.
- No placeholder API endpoints or fake completion states for features that do not yet exist.
- No paid orchestration infrastructure requirement.
