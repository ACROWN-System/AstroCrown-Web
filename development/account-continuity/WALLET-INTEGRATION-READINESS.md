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

The account Worker currently qualifies only EVM EOA authentication using EIP-191 personal_sign. The public API remains backward-compatible with an EVM address and numeric EVM chain ID, while the server records the one-time challenge in a namespace-aware challenge table and resolves the signed address against the namespace-aware identity registry. The visible chooser remains deliberately gated to wallets exposing a compatible EIP-1193 provider.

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

## Namespace-aware identity registry foundation

Migration `0010_multi-chain-wallet-identity-registry.sql` introduces a namespace-aware identity registry for the next account-authentication phase.

- Identity records distinguish the chain namespace and chain reference from the wallet brand and wallet adapter family. The initial namespaces reserved by the schema are `eip155`, `tron`, `solana` and `bip122`.
- Existing active EVM primary-owner records and additional-wallet records are backfilled. The EVM primary and linked roles remain separate, and the current EIP-191 proof method is recorded.
- Database triggers mirror future writes from the current EVM primary-wallet and linked-wallet tables into the registry. The registry remains a **shadow registry**; existing EVM account-authentication routes remain authoritative, while legacy account creation, Genesis binding and wallet-management operations continue to be mirrored.
- Primary-wallet challenges are now stored in `auth_wallet_identity_challenges` (migration `0011_namespace-aware-wallet-auth-challenges.sql`) with namespace, chain reference, canonical address key, address format, wallet family and proof method. The signature is never persisted.
- The existing EVM API request/response shape is retained. Only the `eip155:eip191-personal-sign` proof adapter is enabled, and EVM owner lookup uses the address identity across EVM chain IDs rather than treating a chain-ID change as a different owner wallet.
- An EVM address remains one identity across EVM chain IDs. Other namespaces use a chain-specific canonical address key.
- Primary-owner identity rows cannot be updated or deleted. Linked-wallet records remain separate, revocable capability links and cannot be promoted to primary.
- The registry contains public identity metadata and proof-method labels only. It does not contain keys, seed phrases, signatures, browser fingerprints, RPC credentials or session tokens.

**Readiness boundary:** this migration does not enable Tron, Solana, Bitcoin, hardware or desktop wallets for account sign-in. The chooser's adapter gate remains EVM-only until each family has a complete direct connection path, exact-address selection, fresh one-time challenge, server-side proof verification and the full acceptance test matrix. Genesis payment-proof support is reusable technical groundwork, not account-authentication qualification.

### Next adapter sequence

1. Complete: migrate the account challenge and verification lookup to namespace-aware records while retaining the existing EVM API contract and EIP-191 verification as the only enabled adapter.
2. Qualify Solana Wallet Standard message signing and Ed25519 verification for account sign-in, using the existing Genesis verifier only after independent account-authentication tests.
3. Qualify Bitcoin providers separately. Bitcoin Core must never expose unrestricted local RPC credentials to the website; each supported Bitcoin wallet needs a scoped message-signing interface and address/script-type-specific proof verification.
4. Add Tron and hardware adapters only after their own direct provider/device paths and signature formats pass the same gates.

## Solana Wallet Standard account-authentication implementation

The staged Solana account adapter is being introduced in the dedicated Solana PR. It does not create a second account system: it uses the same AstroCrown account record, session cookie, terms acceptance and permanent-owner rule as EVM.

- Discovery uses the Wallet Standard `wallet-standard:register-wallet` and `wallet-standard:app-ready` handshake. No wallet-specific global, WalletConnect or relay is required.
- The user explicitly selects a detected wallet and exact Solana mainnet address. The browser checks that the account remains on mainnet and still matches the selected address after signing.
- The browser prefers `solana:signOffchainMessage` with OCMS version 1 when the account advertises that feature. Otherwise it uses `solana:signMessage` and signs the exact server-issued UTF-8 challenge.
- The Worker validates the canonical 32-byte base58 public address, consumes a namespace-aware one-use challenge, and verifies either the OCMS envelope or raw Ed25519 signature locally. It does not use RPC, submit a transaction or accept a transaction signature as a sign-in proof.
- A Solana owner is stored as a `solana:mainnet` primary identity in the same registry. Genesis profile creation receives that same primary address and AstroCrown account ID.
- Additional-wallet linking remains disabled for Solana-owned accounts until the owner-proof and capability-link lifecycle is generalized and independently tested.

**Qualification status:** implementation and new cryptographic/route tests are in PR #227 and remain pending the complete Worker and UI test workflows. Do not describe Solana account sign-in as released until those workflows pass and the PR is reviewed and accepted. The existing EVM path remains the regression baseline.
