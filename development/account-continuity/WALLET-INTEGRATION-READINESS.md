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

The account Worker retains the existing EVM EOA authentication contract and stages Solana Wallet Standard, Bitcoin BIP-322 Simple and TronLink TIP-191 account-signature adapters on the shared namespace-aware identity registry. Each family has its own allowlisted proof method, chain namespace/reference, canonical address validation and server-side signature verifier. Each family remains in a draft PR until its account Worker, UI, cryptographic and local API qualification all pass on the latest commit and the PR is reviewed.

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

Entries with no qualified direct provider and server-side verifier remain unavailable. Solana, Bitcoin and Tron adapters are present in separate draft implementation branches, but must not be described as released until their latest-head qualification and review are complete.

| Wallets | Required connection and proof work |
|---|---|
| Xverse, UniSat, Leather | A direct browser adapter is staged in PR #228. It is limited to Bitcoin mainnet native SegWit P2WPKH and single-key Taproot P2TR, with BIP-322 Simple proofs only. Legacy BIP-137, P2PKH, P2SH, P2WSH and script-spend Taproot are rejected. This draft remains pending full qualification; it does not enable Bitcoin Core or desktop wallets. |
| TronLink | A direct TIP-6963 provider adapter is staged in PR #229. It uses `eth_requestAccounts`, requires the TRON mainnet chain ID `0x2b6653dc`, signs only the exact server challenge with `tronWeb.trx.signMessageV2` (TIP-191), and verifies the recovered Base58Check address in the Worker. No transaction-signing API is used. Release remains gated on review and acceptance. |
| Solflare, Backpack, Phantom (Solana) | A direct Solana Wallet Standard account adapter is staged in PR #227, with exact mainnet account selection, OCMS v1 / raw Ed25519 message signing and Worker verification. Release remains gated on review and acceptance. |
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
- Database triggers mirror future writes from the current EVM primary-wallet and linked-wallet tables into the registry. The registry is authoritative for wallet-authentication lookups; the legacy tables remain write-compatibility records for existing EVM account creation and wallet-management operations, with their changes mirrored into the registry.
- Primary-wallet challenges are now stored in `auth_wallet_identity_challenges` (migration `0011_namespace-aware-wallet-auth-challenges.sql`) with namespace, chain reference, canonical address key, address format, wallet family and proof method. The signature is never persisted.
- The existing EVM API request/response shape is retained. The proof allowlist includes `eip155:eip191-personal-sign`, `solana:solana-ed25519-message` / `solana:solana-offchain-message-v1`, `bip122:bitcoin-bip322-simple`, and `tron:tip191-message`. The latter three adapters are staged in separate draft PRs and remain gated on qualification and review. EVM owner lookup uses the address identity across EVM chain IDs rather than treating a chain-ID change as a different owner wallet.
- An EVM address remains one identity across EVM chain IDs. Other namespaces use a chain-specific canonical address key.
- Primary-owner identity rows cannot be updated or deleted. Linked-wallet records remain separate, revocable capability links and cannot be promoted to primary.
- The registry contains public identity metadata and proof-method labels only. It does not contain keys, seed phrases, signatures, browser fingerprints, RPC credentials or session tokens.

**Readiness boundary:** the migration itself does not enable a wallet family. Solana, Bitcoin and Tron account adapters are implemented in separate draft PRs and must pass their own latest-head qualification and review before release. Hardware, air-gapped and desktop wallets remain withheld. Genesis payment-proof code is reusable technical groundwork, not account-authentication qualification.

### Adapter sequence

1. Complete: migrate the account challenge and owner lookup to namespace-aware records while retaining the existing EVM API contract.
2. Implemented in draft PR #227: Solana Wallet Standard message signing, exact mainnet account selection and Worker-side Ed25519 / OCMS v1 verification. Release remains gated on review and acceptance.
3. Staged in draft PR #228: UniSat, Xverse and Leather direct browser connections with BIP-322 Simple verification for mainnet P2WPKH and single-key P2TR only. Release remains gated on review and acceptance.
4. Staged in draft PR #229: TronLink direct TIP-6963 discovery, explicit TRON mainnet selection and TIP-191 message-signature verification. Release remains gated on review and acceptance.
5. Qualify desktop wallets and hardware/air-gapped adapters separately. Bitcoin Core must never expose unrestricted local RPC credentials to the website.

## Solana Wallet Standard account-authentication implementation

The staged Solana account adapter is being introduced in the dedicated Solana PR. It does not create a second account system: it uses the same AstroCrown account record, session cookie, terms acceptance and permanent-owner rule as EVM.

- Discovery uses the Wallet Standard `wallet-standard:register-wallet` and `wallet-standard:app-ready` handshake. No wallet-specific global, WalletConnect or relay is required.
- The user explicitly selects a detected wallet and exact Solana mainnet address. The browser checks that the account remains on mainnet and still matches the selected address after signing.
- The browser prefers `solana:signOffchainMessage` with OCMS version 1 when the account advertises that feature. Otherwise it uses `solana:signMessage` and signs the exact server-issued UTF-8 challenge.
- The Worker validates the canonical 32-byte base58 public address, consumes a namespace-aware one-use challenge, and verifies either the OCMS envelope or raw Ed25519 signature locally. It does not use RPC, submit a transaction or accept a transaction signature as a sign-in proof.
- A Solana owner is stored as a `solana:mainnet` primary identity in the same registry. Genesis profile creation receives that same primary address and AstroCrown account ID.
- Additional-wallet linking remains disabled for Solana-owned accounts until the owner-proof and capability-link lifecycle is generalized and independently tested.

**Qualification status:** implementation and new cryptographic/route tests are in PR #227 and remain pending the complete Worker and UI test workflows. Do not describe Solana account sign-in as released until those workflows pass and the PR is reviewed and accepted. The existing EVM path remains the regression baseline.


## Bitcoin browser-wallet account-authentication implementation

The staged Bitcoin adapter uses the same AstroCrown account record, account session, immutable owner rule and one-time challenge lifecycle as EVM and Solana. It does not create a separate Bitcoin or Genesis account.

- The Bitcoin identity namespace is `bip122`, with the Bitcoin mainnet genesis hash `000000000019d6689c085ae165831e93` as its chain reference.
- Direct provider discovery is limited to UniSat (`window.unisat`), Xverse (`window.XverseProviders.BitcoinProvider`) and Leather (`window.LeatherProvider`). The user explicitly connects the provider and chooses the exact address.
- UniSat is required to report `BITCOIN_MAINNET`; Xverse must confirm Mainnet and return the selected address; Leather is requested for Bitcoin mainnet and the derivation path is checked to match the address type.
- The sign-in message is signed using BIP-322 Simple only. The Worker independently checks the exact address script and witness. It does not trust a wallet's own verify function or an RPC call.
- The first adapter accepts only native SegWit P2WPKH and single-key Taproot P2TR key-path addresses. Testnet, Signet, Regtest, P2PKH, P2SH, P2WSH, legacy BIP-137 and Taproot script-spend proofs are not accepted.
- No transaction, PSBT, payment, transfer, token approval or spending authorization is requested. A BIP-322 message signature only proves control of the exact selected mainnet address.
- Bitcoin-owned accounts are not currently mapped to a Genesis profile or Genesis programme wallet. Genesis profile storage supports Ethereum, Tron and Solana only. Bitcoin account ownership does not imply Genesis registration, payment qualification or ACROWN delivery eligibility.
- Bitcoin Core, Electrum, Sparrow, hardware devices and air-gapped wallets remain unavailable as account sign-in options. In particular, Bitcoin Core RPC credentials must never be exposed to AstroCrown's public website.

**Qualification status:** implementation and generated-key P2WPKH / P2TR signature tests are in draft PR #228. Do not describe this adapter as released until Worker, UI and local API qualification pass on the exact latest commit and the PR is reviewed and accepted.


## TronLink account-authentication implementation

The staged TronLink adapter uses the same AstroCrown account record, one-time challenge, session cookie, Terms of Use acknowledgement and immutable primary-owner rule as EVM, Solana and Bitcoin. It does not create another account system.

- Provider discovery uses TronLink's TIP-6963 `TIP6963:requestProvider` / `TIP6963:announceProvider` handshake and confirms the provider identity `org.tronlink.www`. The explicitly identified `window.tron` provider is a compatibility fallback.
- The user authorizes account exposure through `eth_requestAccounts`. TronLink must return exactly one selected TRON address.
- The browser requests TRON mainnet through TIP-3326 `wallet_switchEthereumChain` with chain ID `0x2b6653dc`. Account and network change events are monitored through the signing operation.
- The authentication challenge uses namespace `tron`, mainnet chain reference `0x2b6653dc`, canonical Base58Check address format `tron-base58check-41`, and proof method `tip191-message`.
- The browser invokes only `tronWeb.trx.signMessageV2` with the exact server-issued UTF-8 message. The Worker verifies the TIP-191 message prefix and signature and recovers the exact selected Base58Check address using the same canonical verifier as Genesis.
- The challenge is short-lived and single-use. The signature proves control of the exact TRON mainnet address only. It does not authorize a transaction, contract call, token approval, transfer, payment or spending.
- TRON-owned accounts use the existing TRON Genesis identity path. The same primary address and AstroCrown account ID are bound; no separate Genesis owner or recovery path is introduced.
- Additional-wallet linking remains disabled for TRON-owned accounts until its owner-proof and capability-link lifecycle is separately generalized and tested.

**Qualification status:** implementation and generated-key TIP-191 / Base58Check tests are in draft PR #229. Do not describe TronLink account sign-in as released until the Worker, UI, Genesis schema and local API qualification pass on the latest commit and the PR is reviewed and accepted.
