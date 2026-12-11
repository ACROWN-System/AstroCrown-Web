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

The Wallet popup's **Connected wallets** section is a live view of the wallet-only records held for the current browser tab. Once the wallet-only connection, network and consent record are confirmed and the active selection is updated, the empty-state message is replaced immediately by a wallet entry. The active entry displays the provider name, network, shortened public address and a clear **Connected · Active** status. Previously connected entries remain available but are labelled as previously connected and must be re-confirmed before use. The list and count are refreshed after a selection and whenever the popup is rendered again.

## Preventing duplicate wallet additions

In the Wallet popup's **Add wallet** chooser, a provider/network choice already recorded in the current browser-session wallet list is marked **Already connected**, styled in red and disabled. Its cursor uses a red prohibition symbol; mouse and delegated click handling cannot start another connection. The chooser is refreshed immediately after a confirmed connection or re-selection, so the disabled state is visible without closing and reopening the popup. A failed or unconfirmed attempt does not add a session entry or disable the choice. This check is limited to the same wallet provider identity and wallet family, so a different wallet or a different supported family remains selectable. It applies only to wallet-only Add wallet mode and does not block account sign-in.

To use or re-confirm a wallet that is already in the session list, the user selects it from **Connected wallets** above. That route still rechecks the live provider address and network before updating the active selection.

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
