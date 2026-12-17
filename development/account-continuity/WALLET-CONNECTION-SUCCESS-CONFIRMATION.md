# Wallet connection success confirmation

**Status:** Draft feature branch; automated synthetic Chromium qualification passed on 12 December 2026; real Edge-extension verification remains outstanding  
**Date:** 11 December 2026

**Update — 17 December 2026:** Leather's explicit Wallet-only connection uses one user-initiated, no-argument `getAddresses()` response for the exact address-selection flow. That fresh response can confirm the connection for the active page session without a second provider request. Leather is still not passively restored: after a later popup reopen, tab-focus refresh or page reload, it remains under Detected until a prompt-free status method is qualified.

## User experience

A successful wallet-only connection should produce a clear, accessible result dialog rather than relying only on the small inline feedback line.

The dialog is shown after all of these conditions are satisfied:

1. The selected provider returns a confirmed connected public address.
2. AstroCrown reads and validates the provider's current network.
3. The wallet-only consent endpoint confirms the current wallet agreement.
4. AstroCrown updates the active wallet-only browser-session selection.

The confirmation names the wallet provider, identifies the network and shows a shortened public address. It uses a green success mark and a short, restrained confetti animation. The result dialog reuses the existing account result-dialog component. The Wallet popup remains open behind it and immediately shows the confirmed active wallet in its Connected wallets section.

## Connected-wallet list in the Wallet popup

The **Connected wallets** section contains only connections the user explicitly completed through the Wallet button. A wallet is first recorded only after the provider returns its selected address, AstroCrown validates the network and the wallet-only Terms/Privacy consent receipt is confirmed.

To restore that exact selection after a full page refresh without requesting permission again, AstroCrown keeps a small browser-persistent record in `localStorage` under `astrocrown.wallet-session.v3`. It contains only the provider identifier/key, provider name, family, selected public address and chain identity. It contains no private key, seed phrase, signature, credential or transaction authorization; it persists across tabs and browser restarts in the same browser profile, but stores no wallet credentials or permission itself. Legacy Wallet-button storage formats are removed at startup.

Reopening the Wallet popup, returning to the tab, a page refresh, or a provider account/network/connect/disconnect event triggers a fresh passive check of the remembered exact address and network. Rows are hidden while the check is pending. Only an exact address/network match appears under **Connected wallets**. When an account is locked, unavailable, disconnected or unverifiable, its row moves out of Connected and the wallet remains available under **Detected**; the browser-persistent identity record is retained so a later passive check can restore it when the same authorized account becomes readable again. A changed account or network is never silently substituted for the previously selected identity. The record does not itself grant wallet permission: if the provider no longer exposes the account, AstroCrown cannot read it or use it.

EVM checks use `eth_accounts` and `eth_chainId`; TRON and Solana use their existing read-only provider state; UniSat uses passive account and network getters; Xverse uses its documented `wallet_getAccount` read-only method. Leather may appear under Connected immediately after an explicit user-initiated `getAddresses()` request returns the exact selected Bitcoin mainnet address. This is an active-page confirmation only. Leather remains Detected on later passive refreshes because its `getAddresses` read behaviour has not yet been confirmed to be prompt-free when the app has no active read permission. No status refresh calls `eth_requestAccounts`, `requestAccounts`, `wallet_connect`, signs a message or requests a transaction. Adapters without a qualified passive status API remain under Detected until a non-prompting status check is qualified for them. Automatic restoration never displays the explicit-Connect success popup.

The separate Terms & Privacy acceptance endpoint remains an append-only consent receipt. It stores a keyed wallet-identity digest together with the chain, provider and accepted policy versions to evidence agreement. The browser-persistent record only remembers which already-consented address to recheck; it does not represent permission to transact or durable account authorization.

## Add wallet scope

Detected wallet cards in the Wallet-only popup are selection controls, not implicit connection commands. Selecting a detected card only updates the selected provider and makes the explicit **Connect** action available. The Connect action enforces the current Wallet Terms/Privacy agreement gate before it contacts the provider. Account sign-in retains its separate existing card-to-authentication flow. Already-connected provider/network entries remain individually unavailable for duplicate connection; this must not disable an entire wallet family or unrelated adapters.

The **More wallets** catalogue remains a discovery/guidance surface in this step. An undetected catalogue entry does not trigger a connection, install software, open an unverified destination or imply that a compatible adapter exists. Official application links, QR/deep-link transports and address-only wallet entries are intentionally future dashboard/onboarding work; they must use verified official destinations and separate address ownership proof. The current browser-session model is kept independent so those future transports can feed the same verified connection contract without becoming persistent account-link or permission records.

The existing Account dashboard already renders the immutable primary identity wallet and persistent additional-wallet records from the authenticated account response. The primary owner wallet appears there after login. A different wallet connected through the Wallet popup appears as an additional dashboard wallet only after the separate account-linking flow verifies ownership and records its scoped authorization. Current additional-wallet linking is qualified only for accounts with an EVM primary owner; other owner-chain families need their own adapter and end-to-end qualification before this capability is enabled.

## Authorization boundary

The dialog explicitly states that this is a wallet-only browser-session connection. It does not mean the user is signed in to an AstroCrown account, that an account was created or linked, or that any transaction or spending permission was authorized.

A provider permission display by itself is not sufficient to trigger the AstroCrown success confirmation. Failed provider checks, unknown networks, or a rejected/unconfirmed consent record must not produce a success state. A failed consent receipt never creates a browser-persistent restoration record or adds the wallet to the Connected wallets list.

The animation respects the browser's reduced-motion preference. It uses local CSS only, with no external library, asset request, sound, or third-party service.


## Failure feedback

A failed connection uses the same result dialog with a clear failure heading, a plain-language explanation and a practical next step. Known wallet conditions are mapped to understandable guidance, including user cancellation, an already-pending wallet request, denied site access, a disconnected wallet/network, an unavailable provider, address/network read failures, AstroCrown service/network failures and failure to confirm the wallet-only consent record.

An expandable **Technical details** section shows the original error type, provider/server code, HTTP status and original message when supplied. Diagnostic content is inserted as text, not HTML; stack traces and secret-bearing provider payloads are not displayed. If no technical code is supplied, the dialog says so rather than inventing one.

A multi-address wallet that simply needs the user to choose an address is treated as an incomplete selection, not as a connection failure. It keeps the existing address-selection prompt rather than showing a false failure.


## Browser connection event contract

The page emits `astrocrown:wallet-browser-connection-changed` when the Wallet-button browser connection is selected, restored or cleared. Its event detail declares `connectionScope: "browser-session"` and `durableAuthorizationsChanged: false`. A `wallet: null` value means that no remembered wallet connection is currently verified and available in this tab.

This event is not an account-login event and must never be interpreted as a revocation, pause or deletion of persistent feature permissions, recurring-payment authorisations, chain permissions or smart-contract vault rules. Those authorities have their own authenticated account-management and chain-specific lifecycle. A browser disconnect or page reload changes only this browser connection state; it does not prove that any external/on-chain permission has been revoked.

Future consumers must subscribe to the browser-specific event only for browser-connection UI behaviour. They must use the separate permission/automation authority records and their verified pause/revocation mechanisms for durable authorisation state.

## Verification

Source-level and browser regression tests check success ordering and authorization wording, failure explanations, technical-detail display and safe text insertion, the distinction between an incomplete address selection and a genuine failure, passive current-status verification, browser-persistent restoration after refresh, silent restoration without a success popup, non-interactive Connected wallets rows, selection-before-Connect behaviour in the Wallet-only popup, and preservation of the Account sign-in flow. Reduced-motion behaviour is also checked. Automated browser and live staging verification remain required before deployment.

## Qualification record — 11 December 2026

The GitHub Actions **Account Browser Wallet Qualification** completed successfully on commit `7ca4214a2ee4eb8388f64175e24dc58351c5011d`:

- Workflow run: [48810094841](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/48810094841).
- Browser artifact: `account-browser-wallet-qualification-48810094841` (artifact ID `16535323609`; GitHub's downloadable artifact expires on 18 December 2026).
- The isolated Chromium test observed a successful wallet connection event with `connectionScope: "browser-session"` and `durableAuthorizationsChanged: false`.
- After both synthetic providers were disconnected, the test observed a `wallet: null` event with the same browser-only scope and `durableAuthorizationsChanged: false`.
- The same qualification continued through account creation, owner continuity, wallet linking and independent workspace checks.

This qualification uses synthetic wallet providers in an isolated Chromium browser and a local Worker with disposable local D1 schemas. It is not a real Edge-extension test of MetaMask, Trust Wallet, TronLink or other installed wallets, and it is not a live-staging deployment. The exact scope of this evidence must remain explicit.


## Qualification record — 12 December 2026

The GitHub Actions **Account Browser Wallet Qualification** completed successfully on feature head `e97204fd624bfba1f35345991eab16dd361551cb`:

- Workflow run: [48980285391](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/48980285391).
- Browser artifact: `account-browser-wallet-qualification-48980285391` (artifact ID `16619561313`; SHA-256 `1107b5b780918f0541effaafabdbc7359f10658178de30f9bb2133ff4f4b4c4d`; expires 19 December 2026).
- Sanitized qualification report permanently retained in Git at `development/account-continuity/evidence/account-browser-wallet-qualification-48980285391.json`.
- The Wallet-only test now verifies that a detected provider card only selects the provider, and that the explicit **Connect** action is required before provider access and consent recording.
- A synthetic Rabby provider exposes two addresses. The test verifies that the first Connect action reveals the address selector, selecting an address does not trigger another provider request or consent write, and the user must press Connect again to continue.
- The separate Account sign-in flow still requires the user to select the exact address; after that selection it continues through the existing off-chain owner authentication path.
- The full qualification also passed the consent-failure/retry path, current-session re-verification, popup reopen, individual provider disconnection, reconnection, multiple independent workspaces, account creation, additional-wallet linking, owner immutability and sign-out isolation.

All seven automated workflows on that head completed successfully: Account Browser Wallet Qualification, Account Staging Worker Qualification, Wallet-Only Account UI and Independent Case Module Tests, Cloudflare Pages Static Preview Build, External Review Pipeline CI, NOVA RSI Engine CI and NOVA RSI CodeQL Security Analysis.

This remains isolated synthetic Chromium testing with a local Worker and ephemeral local D1 schemas. It is not a real Edge-extension test of installed MetaMask, Trust Wallet, TronLink, Rabby or other wallets, and it is not a live-staging deployment. No Cloudflare deployment was performed.


Wallet restoration now uses a minimal browser-persistent public identity record (`localStorage`, v3), allowing passive revalidation in another tab or after a browser restart in the same profile. Xverse restoration uses its documented `wallet_getAccount` read-only method. Leather remains unverified for prompt-free passive reads and therefore stays Detected until that behaviour is qualified; AstroCrown must not risk triggering an unsolicited permission prompt.
