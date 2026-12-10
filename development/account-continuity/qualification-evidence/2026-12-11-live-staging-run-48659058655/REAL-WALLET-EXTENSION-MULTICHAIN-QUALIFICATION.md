# Real wallet-extension and multi-chain qualification

**Status:** Planned / hands-on results pending  
**Target:** Existing isolated AstroCrown staging Worker only  
**Budget:** $0; use the user's installed browser extensions and free GitHub Actions only  
**No production deployment, paid tooling, billing changes or Genesis payment activation.**

## 1. Starting evidence

The live three-window run #2 passed on 11 December 2026. Its full findings and artifact digest are recorded in [the evidence README](./README.md), with the sanitized JSON report in [report.json](./report.json).

Important limitation: that run used synthetic EVM providers in headless Chromium. It did not load or operate real browser extensions. This plan is intentionally separate from that synthetic qualification.

## 2. Non-negotiable safety boundaries

- Use only the exact staging origin recorded in the evidence README.
- Do not use production, a production account, a mainnet transaction, a payment flow or a Genesis enrolment flow.
- Never enter, paste, export or share a seed phrase, private key, recovery phrase, wallet password or RPC credential.
- Do not approve a token, sign a transaction, transfer, swap, bridge, stake, pay, or call a contract.
- Wallet connection is not account authentication. A message signature is not a transaction authorisation.
- The permanent primary owner wallet cannot be changed or recovered. For this first real-extension pass, stop before the permanent-owner acknowledgement and before account creation.
- A real wallet may display a message-signing confirmation. Read the full prompt. Cancel if it asks to send a transaction, approve a token, grant spending authority, or sign content that does not match the AstroCrown authentication challenge.
- Do not expose full wallet addresses in screenshots or public issue comments. Redact them from any evidence shared outside the private project context.

## 3. Stage A — real EVM extension (MetaMask)

Use the user's existing desktop Edge profile with MetaMask installed. Do not add a new extension or connect a relay service.

### A1. Discovery and wallet-only connection

1. Open the exact staging origin and review the STAGING / PRE-LAUNCH notice.
2. Open **Wallet**. Confirm the Wallet Terms and Privacy checkbox starts unchecked.
3. Try the wallet card before accepting the agreement. It must show the agreement warning and must not call the provider or open a MetaMask popup.
4. Accept the Wallet Terms and Privacy, then select the detected MetaMask provider explicitly.
5. Approve only the wallet's ordinary account-connection request. Confirm the expected account is shown and the connection is identified as wallet-only.
6. Confirm the UI does not claim an AstroCrown account was created or linked. No signature prompt, transaction, token approval or spending request should appear.
7. Close and reopen the wallet flow; confirm a new wallet connection again requires a fresh agreement. Cancel the extension popup once and confirm the application reports cancellation without creating an account.

### A2. Off-chain proof without account creation

1. Open **Account / Log in** and accept the displayed Account Terms and Privacy.
2. Explicitly select MetaMask and the intended account.
3. Review the full message prompt. It must be an AstroCrown, origin-bound primary-wallet sign-in challenge, not a transaction or permission request.
4. Approve the message signature only if its full content is the expected AstroCrown authentication challenge.
5. For a previously unknown staging wallet, the expected first-owner verification result is HTTP `409` with the separate permanent-owner acknowledgement panel. **Stop at this panel. Do not check the permanent-owner/loss acknowledgement, do not click the create-account confirmation, and do not create a real-wallet account during this first pass.**
6. Close the dialog after recording the result. Confirm the public view remains available and no authenticated account dashboard is created.

If the wallet unexpectedly authenticates an existing account (HTTP 200) or the application proceeds to account creation without the separate acknowledgement, stop and record the exact outcome rather than continuing.

## 4. Stage B — real TRON extension (TronLink)

Use the existing desktop Edge TronLink extension. The account adapter is specifically written for TronLink TIP-6963 discovery and TIP-191 message signing.

### B1. Discovery and wallet-only connection

1. Open **Wallet** and confirm TronLink is detected once, without a duplicate card for the same provider.
2. Before agreement, verify selecting it does not contact the provider.
3. Accept the Wallet Terms and Privacy and select TronLink explicitly.
4. Approve only the wallet's account-access prompt. If the adapter requests TRON Mainnet selection through TIP-3326, inspect and approve that network selection only when the destination is TRON Mainnet.
5. Confirm the selected address is a canonical TRON mainnet address and that the UI labels the connection as wallet-only. No message signature, transaction, token approval or transfer should occur in wallet-only mode.
6. Cancel a provider prompt once and confirm cancellation does not create an account or retain an unintended connection.

### B2. TIP-191 proof without account creation

1. Open **Account / Log in**, accept Account Terms and Privacy, and explicitly choose TronLink.
2. Verify the UI checks TRON Mainnet (chain ID `0x2b6653dc`) and the exact active TRON address.
3. Review the message in TronLink. It must state that the TIP-191 off-chain signature proves control of the exact address only and does not authorise a transaction, contract call, token approval, asset transfer or spending.
4. Approve the message-signing request only if the content is the expected AstroCrown authentication challenge.
5. For a previously unknown staging wallet, expect the separate HTTP `409` permanent-owner acknowledgement gate. **Stop there. Do not acknowledge permanent owner loss and do not create an account.**
6. Confirm no transaction history, token approval or balance movement was produced by the test.

The adapter must fail closed if the network or active account changes during signing, and must remove its chain/account event listeners after success, cancellation or error.

## 5. Stage C — other chain-specific providers

Do not assume one extension's multi-chain branding means every chain adapter is qualified. Each provider must pass its own discovery, account selection, chain confirmation, message-signing, server verification, cancellation and mismatch tests.

| Family | Direct provider path | Proof / network scope | Status for real-extension testing |
|---|---|---|---|
| EVM | EIP-6963 / `window.ethereum` providers | EIP-191 personal message; address rechecked | Start with MetaMask |
| TRON | TIP-6963 TronLink provider / identified `window.tron` fallback | TIP-191; TRON Mainnet `0x2b6653dc`; TIP-3326 selection | Start with TronLink |
| Solana | Wallet Standard registration and app-ready events | `solana:signOffchainMessage` OCMS v1 or `solana:signMessage`; Solana mainnet | Pending real Wallet Standard provider |
| Bitcoin | Direct UniSat, Xverse or Leather provider | BIP-322 Simple; Bitcoin mainnet; P2WPKH or single-key P2TR only | Pending real provider |

Bitcoin Core, Electrum, Sparrow, hardware wallets and air-gapped wallets are not part of this pass. In particular, do not expose Bitcoin Core or other desktop-wallet RPC credentials to the public website. Do not use WalletConnect or any relay-based substitute.

## 6. Cross-wallet and multi-window checks

After Stage A and B each pass individually:

- Connect MetaMask and TronLink separately using Wallet-only mode.
- Confirm the wallet session list distinguishes family, provider, namespace, network and address without merging different chains into one identity.
- Re-select each wallet for a separate operation and confirm the provider's currently active address/network still matches the selected session record.
- Change the active account in one extension and confirm AstroCrown refuses to silently substitute the new account for the selected address; require explicit reconnect/reselection.
- Open another top-level AstroCrown workspace and confirm account/session state remains isolated. Wallet extension state may be shared by the browser extension and must not be mistaken for account-session isolation.
- Do not attempt to keep two different extension providers signing simultaneously. The qualification is for explicit per-operation wallet selection, not concurrent transaction authority.

## 7. Evidence to record

For each wallet/family, record:

- browser and OS versions, extension name/version and whether the extension was detected;
- wallet-only connect result, address-selection behaviour (redacted), network and cancellation outcome;
- exact provider family and chain namespace/reference;
- whether a real message signature prompt appeared and whether its text was correct;
- HTTP result at the unknown-owner boundary (expected 409), and confirmation that account creation was not completed;
- whether any transaction, approval or spending request appeared (expected: none);
- account/network switching outcome, errors and event-listener cleanup;
- screenshot only after redacting full addresses and personal information.

A successful wallet-only connect does not qualify message signing. A signed message does not qualify a transaction operation. Do not mark a wallet or family ready until the full adapter acceptance checklist and real-provider tests have passed.

## 8. Current code references

- Wallet chooser and provider detection: `development/account-continuity/prototype/account-ui.js`
- EVM / TRON / Solana / Bitcoin challenge verification: `development/account-continuity/worker/src/`
- Automated provider/catalogue guards: `development/account-continuity/worker/tests/wallet-catalog.test.mjs`
- Provider-independent readiness gate: `development/account-continuity/WALLET-INTEGRATION-READINESS.md`
- Live synthetic EVM browser test: `development/account-continuity/worker/scripts/test-account-browser-qualification.py`

This document is a test protocol, not a claim that any real extension has passed. Update the evidence record only from observed outcomes.
