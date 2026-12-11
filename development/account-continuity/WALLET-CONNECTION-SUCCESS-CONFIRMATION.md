# Wallet connection success confirmation

**Status:** Implemented on a feature branch; pending automated checks and real-browser verification  
**Date:** 11 December 2026

## User experience

A successful wallet-only connection should produce a clear, accessible result dialog rather than relying only on the small inline feedback line.

The dialog is shown after all of these conditions are satisfied:

1. The selected provider returns a confirmed connected public address.
2. AstroCrown reads and validates the provider's current network.
3. The wallet-only consent endpoint confirms the current wallet agreement.
4. AstroCrown updates the active wallet-only browser-session selection.

The confirmation names the wallet provider, identifies the network and shows a shortened public address. It uses a green success mark and a short, restrained confetti animation. The result dialog reuses the existing account result-dialog component. The Wallet popup remains open behind it and immediately shows the confirmed active wallet in its Connected wallets section.

## Connected-wallet list in the Wallet popup

The Wallet popup distinguishes providers that are currently connected to AstroCrown from records of earlier connections. The **Connected wallets** list only includes a wallet when a passive, origin-scoped provider read confirms the same public address and network. EVM status uses `eth_accounts` and `eth_chainId`; TRON and Solana use their existing read-only provider state; UniSat uses its passive account and network getters. No status refresh calls `eth_requestAccounts`, signs a message or requests a transaction. Where an adapter has no qualified passive status API, the UI says **Status not verified** instead of claiming the wallet is connected.

When a provider reports disconnection, changes to a different address/network, or returns an empty account list, its row moves under **Previously connected** and is labelled **Disconnected** (or **Wallet not detected / Status not verified** when that is what AstroCrown can establish). Its saved public-address record remains available for an explicit user-initiated re-connection. The Add wallet chooser disables only providers whose same address and network have been passively verified as currently connected. Provider account/network/disconnect events refresh the status, and returning focus to the tab triggers another passive check. A disconnected wallet becomes selectable again; a successful explicit reconnection returns it to the live Connected wallets section.

## Preventing duplicate wallet additions

In the Wallet popup's **Add wallet** chooser, a provider/network choice already recorded in the current browser-session wallet list is marked **Already connected**, styled in red and disabled. Its cursor uses a red prohibition symbol; mouse and delegated click handling cannot start another connection. The chooser is refreshed immediately after a confirmed connection or re-selection, so the disabled state is visible without closing and reopening the popup. A failed or unconfirmed attempt does not add a session entry or disable the choice. This check is limited to the same wallet provider identity and wallet family, so a different wallet or a different supported family remains selectable. It applies only to wallet-only Add wallet mode and does not block account sign-in.

To reconnect or re-confirm a prior wallet, the user selects its row under **Previously connected**. That explicit action may initiate the wallet's normal connection permission flow and then rechecks the exact public address and network. It does not sign a message or authorize a transaction for a wallet-only connection.

## Authorization boundary

The dialog explicitly states that this is a wallet-only browser-session connection. It does not mean the user is signed in to an AstroCrown account, that an account was created or linked, or that any transaction or spending permission was authorized.

A provider permission display by itself is not sufficient to trigger the AstroCrown success confirmation. Failed provider checks, unknown networks, or a rejected/unconfirmed consent record must not produce a success state.

The animation respects the browser's reduced-motion preference. It uses local CSS only, with no external library, asset request, sound, or third-party service.


## Failure feedback

A failed connection uses the same result dialog with a clear failure heading, a plain-language explanation and a practical next step. Known wallet conditions are mapped to understandable guidance, including user cancellation, an already-pending wallet request, denied site access, a disconnected wallet/network, an unavailable provider, address/network read failures, AstroCrown service/network failures and failure to confirm the wallet-only consent record.

An expandable **Technical details** section shows the original error type, provider/server code, HTTP status and original message when supplied. Diagnostic content is inserted as text, not HTML; stack traces and secret-bearing provider payloads are not displayed. If no technical code is supplied, the dialog says so rather than inventing one.

A multi-address wallet that simply needs the user to choose an address is treated as an incomplete selection, not as a connection failure. It keeps the existing address-selection prompt rather than showing a false failure.

## Verification

Source-level regression tests check success ordering and authorization wording, failure explanations, technical-detail display and safe text insertion, the distinction between an incomplete address selection and a genuine failure, and duplicate Add wallet prevention without blocking the Connected wallets re-selection path. Reduced-motion behaviour is also checked. Automated browser and live staging verification remain required before deployment.
