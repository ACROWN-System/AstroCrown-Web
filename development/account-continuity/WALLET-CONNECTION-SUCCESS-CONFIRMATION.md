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

The confirmation names the wallet provider, identifies the network and shows a shortened public address. It uses a green success mark and a short, restrained confetti animation. The result dialog reuses the existing account result-dialog component.

## Authorization boundary

The dialog explicitly states that this is a wallet-only browser-session connection. It does not mean the user is signed in to an AstroCrown account, that an account was created or linked, or that any transaction or spending permission was authorized.

A provider permission display by itself is not sufficient to trigger the AstroCrown success confirmation. Failed provider checks, unknown networks, or a rejected/unconfirmed consent record must not produce a success state.

The animation respects the browser's reduced-motion preference. It uses local CSS only, with no external library, asset request, sound, or third-party service.


## Failure feedback

A failed connection uses the same result dialog with a clear failure heading, a plain-language explanation and a practical next step. Known wallet conditions are mapped to understandable guidance, including user cancellation, an already-pending wallet request, denied site access, a disconnected wallet/network, an unavailable provider, address/network read failures, AstroCrown service/network failures and failure to confirm the wallet-only consent record.

An expandable **Technical details** section shows the original error type, provider/server code, HTTP status and original message when supplied. Diagnostic content is inserted as text, not HTML; stack traces and secret-bearing provider payloads are not displayed. If no technical code is supplied, the dialog says so rather than inventing one.

A multi-address wallet that simply needs the user to choose an address is treated as an incomplete selection, not as a connection failure. It keeps the existing address-selection prompt rather than showing a false failure.

## Verification

A source-level regression test checks success ordering and authorization wording, failure explanations, technical-detail display and safe text insertion, and the distinction between an incomplete address selection and a genuine failure. Reduced-motion behaviour is also checked. Automated browser and live staging verification remain required before deployment.
