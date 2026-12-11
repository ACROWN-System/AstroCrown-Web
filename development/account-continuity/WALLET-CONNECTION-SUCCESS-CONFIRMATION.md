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

The **Connected wallets** section is built only from wallet accounts the currently detected provider exposes through qualified, passive account and network reads. EVM uses `eth_accounts` and `eth_chainId`; TRON and Solana use their existing read-only provider state; UniSat uses its passive account and network getters. A provider without a qualified passive read is not displayed as connected. No status refresh calls `eth_requestAccounts`, signs a message or requests a transaction.

Wallet connection state exists only in page memory. AstroCrown does not write wallet addresses, provider identifiers, network identifiers, connection timestamps or the active Wallet selection to `sessionStorage` or `localStorage`. Legacy Wallet-button storage keys from earlier builds are removed at startup. Opening the Wallet popup clears the visible list and rebuilds it from fresh provider reads. Provider account/network/disconnect events rebuild the list; when a provider no longer exposes the connection, it is removed from runtime memory and the active selection is cleared. A page reload starts with no AstroCrown wallet-connection state; a wallet appears again only if its provider currently exposes an authorized account to this site. There is no historical-connection list or reconnect button. If no current provider connection is exposed, the section says **No wallets currently connected**.

The separate Terms & Privacy acceptance endpoint remains an append-only consent receipt. It stores a keyed wallet-identity digest together with the chain, provider and accepted policy versions to evidence agreement; it does not store a live connection, active selection, browser reconnection record or permission to transact.

## Add wallet scope

The existing **Add wallet** chooser and its provider-selection and duplicate-blocking behaviour are intentionally unchanged by this step. Those behaviours will be reviewed separately so that this change addresses only the accuracy and presentation of the **Connected wallets** section.

## Authorization boundary

The dialog explicitly states that this is a wallet-only browser-session connection. It does not mean the user is signed in to an AstroCrown account, that an account was created or linked, or that any transaction or spending permission was authorized.

A provider permission display by itself is not sufficient to trigger the AstroCrown success confirmation. Failed provider checks, unknown networks, or a rejected/unconfirmed consent record must not produce a success state. Wallet-only connection state is never restored from application storage.

The animation respects the browser's reduced-motion preference. It uses local CSS only, with no external library, asset request, sound, or third-party service.


## Failure feedback

A failed connection uses the same result dialog with a clear failure heading, a plain-language explanation and a practical next step. Known wallet conditions are mapped to understandable guidance, including user cancellation, an already-pending wallet request, denied site access, a disconnected wallet/network, an unavailable provider, address/network read failures, AstroCrown service/network failures and failure to confirm the wallet-only consent record.

An expandable **Technical details** section shows the original error type, provider/server code, HTTP status and original message when supplied. Diagnostic content is inserted as text, not HTML; stack traces and secret-bearing provider payloads are not displayed. If no technical code is supplied, the dialog says so rather than inventing one.

A multi-address wallet that simply needs the user to choose an address is treated as an incomplete selection, not as a connection failure. It keeps the existing address-selection prompt rather than showing a false failure.

## Verification

Source-level and browser regression tests check success ordering and authorization wording, failure explanations, technical-detail display and safe text insertion, the distinction between an incomplete address selection and a genuine failure, passive current-status verification, non-interactive Connected wallets rows, and existing Add wallet behaviour. Reduced-motion behaviour is also checked. Automated browser and live staging verification remain required before deployment.
