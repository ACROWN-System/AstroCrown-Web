# AstroCrown wallet integration readiness

This is the implementation gate for wallets presented in the AstroCrown account sign-in chooser.

## Non-negotiable account rules

- The selected primary owner wallet remains the permanent account identity.
- An additional or different wallet can never replace, recover or take over the primary owner wallet.
- Signing in and creating an account use a fresh, domain-bound, one-time message challenge.
- Wallet connection is not authentication. The backend must verify the signature against the exact address and chain identity recorded in the challenge.
- Sign-in must not submit a blockchain transaction, approve a token, transfer funds, or authorize spending.
- Never request a seed phrase or private key.
- WalletConnect and relay-based substitutes are not part of the connection architecture.
- AstroWallet is omitted until its secure application, connection interface and signing integration are operational and qualified.

## Current account sign-in capability

The account Worker currently implements EVM EOA authentication using EIP-191 personal_sign. Its challenge and verification routes accept an EVM address and numeric EVM chain ID. The visible chooser is therefore deliberately gated to wallets exposing a compatible EIP-1193 provider.

### Currently eligible EVM wallets

The following brands are presented only when their EVM provider is detected, or as clearly labelled install/open-in-wallet-browser guidance in the no-detection shortlist:

- MetaMask
- Trust Wallet
- Coinbase Wallet
- Phantom (EVM provider)
- OKX Wallet
- Rabby
- Bitget
- Core Extension
- TokenPocket
- Coin98

Discovery uses EIP-6963 where available, legacy window.ethereum as a compatibility fallback, and direct provider objects for wallets whose documented injected interfaces use named globals. Provider objects are deduplicated by object identity. A selected card is connected explicitly; an uninstalled or undetected catalogue entry cannot silently select a provider.

The Core entry refers to the browser extension. Core Mobile does not expose an injected provider for direct page connection and is not treated as supported through the excluded relay route.

## Catalogue families withheld pending full account integration

These entries may remain in the source catalogue for future work, but the account chooser must not render them as available choices until their family adapter and Worker verification are complete.

| Wallets | Required connection and proof work |
|---|---|
| Xverse, UniSat, Leather | Bitcoin provider discovery and address selection; support the wallet-specific message-signing capabilities; implement server verification for each supported Bitcoin script/address type, including the appropriate BIP-322 or legacy message proof. Sats Connect currently documents Xverse extension/in-app browser and UniSat extension providers; Leather needs a separately qualified provider path. |
| Solflare, Backpack, Phantom (Solana) | Solana Wallet Standard discovery, exact account and cluster selection, solana:signMessage, and Ed25519 signature verification in the Worker. The repository already contains a Genesis-preview Solana provider adapter that can be reviewed and reused, but that does not make account sign-in Solana-ready. |
| Bitcoin Core, Electrum, Sparrow Wallet, Exodus | Verify a supported, secure application connection surface for each product. Never expose Bitcoin Core/Electrum RPC credentials or unrestricted local RPC to a public web page. An integration must be explicitly user-authorized, scoped to message signing, and tested on supported operating systems. |
| Ledger | A direct hardware-wallet adapter with account derivation/address confirmation and off-chain message signing. Ledger's current browser provider uses WebHID/WebBluetooth; mobile browser support is not available, and the SDK requires partner configuration. |
| Trezor | A browser-compatible Trezor Connect adapter with exact derivation path/address confirmation and off-chain message signing; qualify supported browsers and device models. |
| Keystone, BitBox02, Coldcard, Passport, SafePal | Each needs its own documented direct device/application or QR signing adapter, exact address confirmation and server-side proof verifier. Do not imply that support for one hardware brand means support for the others. |
| SeedSigner | An air-gapped message challenge flow using a documented QR/UR exchange and a proof format that can be verified by the Worker. Transaction/PSBT signing must not be substituted for an authentication proof. |

## Adapter acceptance checklist

A wallet family or brand is marked ready only after all of the following are implemented and tested:

1. **Discover:** use its documented direct provider, device interface or wallet-application interface. No relay-based dependency.
2. **Connect:** obtain user permission through the wallet itself; no hidden auto-selection.
3. **Identify:** return the exact address, network/chain namespace, chain reference and wallet account identifier where the standard exposes one.
4. **Select:** let the user explicitly select the exact owner address. Preserve it; never silently switch it when accounts change.
5. **Challenge:** request a fresh, short-lived, single-use, origin-bound authentication message tied to the exact address and chain.
6. **Sign:** call the wallet's documented message-signing method. Reject transaction-only proof substitutes.
7. **Verify:** verify the signature server-side using the verifier for that chain and proof format. Consume the challenge once, including on invalid attempts.
8. **Re-check:** confirm the active wallet account/network still matches the selected identity immediately before and after signing.
9. **Test:** cover successful sign-in, cancellation, unsupported methods, multiple accounts, account/network switching, malformed signatures, wrong signer, replay and expiry.
10. **Platform qualify:** state which browser, mobile app, operating system, hardware model and connection path are supported.
11. **Publish:** only then set the wallet/family's readiness flag and expose its card in the account chooser.

## Implementation rule

The account chooser's WALLET_AUTH_ADAPTERS_READY registry is the rendering gate. A wallet family absent from that registry is hidden, even if a logo and descriptive catalogue record exist. Do not enable a family by adding its name or icon; enable it only after the complete checklist above has passed.

This lets the catalogue grow without showing users connection methods that cannot complete real AstroCrown authentication.
