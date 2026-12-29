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

The account Worker retains the existing EVM EOA authentication contract and now contains separate Solana Wallet Standard, Bitcoin BIP-322 Simple and TronLink TIP-191 sign-in adapters on the namespace-aware identity registry. Each family has its own server allowlist entry, chain namespace/reference, canonical address validation and signature verifier. Qualification status is tracked on draft PRs #227, #228 and the dedicated TronLink integration PR. Passing CI is not release approval: each PR remains open and unmerged pending review and acceptance.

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
| Xverse, UniSat, Leather | A direct browser adapter is staged in PR #228. It is limited to Bitcoin mainnet native SegWit P2WPKH and single-key Taproot P2TR, with BIP-322 Simple proofs only. Legacy BIP-137, P2PKH, P2SH, P2WSH and script-spend Taproot are rejected. This draft remains pending full qualification; it does not enable Bitcoin Core or desktop wallets. |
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

**Readiness boundary:** the namespace registry itself does not enable any wallet family. EVM, Solana, Bitcoin and TronLink are exposed only through their separate, explicitly qualified proof adapters and the chooser readiness gate. Hardware, desktop and air-gapped wallets remain withheld until they pass the same direct-connection, exact-address, one-time challenge, server-verification and acceptance-test requirements. Genesis payment-proof support is reusable groundwork, not account-authentication qualification.

### Adapter sequence

1. Complete: migrate the account challenge and owner lookup to namespace-aware records while retaining the existing EVM API contract.
2. Implemented in draft PR #227: Solana Wallet Standard message signing, exact mainnet account selection and Worker-side Ed25519 / OCMS v1 verification. Release remains gated on review and acceptance.
3. Staged in draft PR #228: UniSat, Xverse and Leather direct browser connections with BIP-322 Simple verification for mainnet P2WPKH and single-key P2TR only. Release remains gated on review and acceptance.
4. Staged in the dedicated TronLink draft PR: TIP-6963 provider discovery, exact TRON mainnet address selection, TIP-191 message signing and Worker-side signature recovery. Release remains gated on exact-head qualification, review and acceptance.
5. Qualify Bitcoin desktop/full-node, other TRON wallets, hardware and air-gapped adapters separately. Bitcoin Core must never expose unrestricted local RPC credentials to the website.

## Solana Wallet Standard account-authentication implementation

The staged Solana account adapter is being introduced in the dedicated Solana PR. It does not create a second account system: it uses the same AstroCrown account record, session cookie, terms acceptance and permanent-owner rule as EVM.

- Discovery uses the Wallet Standard `wallet-standard:register-wallet` and `wallet-standard:app-ready` handshake. No wallet-specific global, WalletConnect or relay is required.
- The user explicitly selects a detected wallet and exact Solana mainnet address. The browser checks that the account remains on mainnet and still matches the selected address after signing.
- The browser prefers `solana:signOffchainMessage` with OCMS version 1 when the account advertises that feature. Otherwise it uses `solana:signMessage` and signs the exact server-issued UTF-8 challenge.
- The Worker validates the canonical 32-byte base58 public address, consumes a namespace-aware one-use challenge, and verifies either the OCMS envelope or raw Ed25519 signature locally. It does not use RPC, submit a transaction or accept a transaction signature as a sign-in proof.
- A Solana owner is stored as a `solana:mainnet` primary identity in the same registry. Genesis profile creation receives that same primary address and AstroCrown account ID.
- Additional-wallet linking remains disabled for Solana-owned accounts until the owner-proof and capability-link lifecycle is generalized and independently tested.

**Qualification status:** PR #227's Account Staging Worker Qualification, Wallet-Only Account UI tests and NOVA RSI Engine CI passed on its latest head when checked on 29 November 2026. PR #227 remains a draft and is not released until it is reviewed and accepted. The existing EVM path remains the regression baseline.


## Bitcoin browser-wallet account-authentication implementation

The staged Bitcoin adapter uses the same AstroCrown account record, account session, immutable owner rule and one-time challenge lifecycle as EVM and Solana. It does not create a separate Bitcoin or Genesis account.

- The Bitcoin identity namespace is `bip122`, with the Bitcoin mainnet genesis hash `000000000019d6689c085ae165831e93` as its chain reference.
- Direct provider discovery is limited to UniSat (`window.unisat`), Xverse (`window.XverseProviders.BitcoinProvider`) and Leather (`window.LeatherProvider`). The user explicitly connects the provider and chooses the exact address.
- UniSat is required to report `BITCOIN_MAINNET`; Xverse must confirm Mainnet and return the selected address; Leather is requested for Bitcoin mainnet and the derivation path is checked to match the address type.
- The sign-in message is signed using BIP-322 Simple only. The Worker independently checks the exact address script and witness. It does not trust a wallet's own verify function or an RPC call.
- UniSat uses `signMessage(message, "bip322-simple")` and must report `BITCOIN_MAINNET` both when its account is connected and after signing. Xverse uses `wallet_connect` for explicit address permission and `signMessage` with `protocol: "BIP322"`; the returned address is matched to the selected address. Leather uses one no-argument `getAddresses()` call during the user's explicit Connect action and retains that exact response through address selection. The selected address can be confirmed for the active page session from that user-initiated response; this does not qualify passive restoration, which remains disabled until a prompt-free status method is verified. Its sign-in `signMessage` request specifies `type: "bip322"`, the selected `paymentType`, `network: "mainnet"` and the exact account index. Returned addresses without a supported BIP-84/BIP-86 derivation path (including vault responses) are not selectable in this first adapter.
- The first adapter accepts only native SegWit P2WPKH and single-key Taproot P2TR key-path addresses. Testnet, Signet, Regtest, P2PKH, P2SH, P2WSH, legacy BIP-137 and Taproot script-spend proofs are not accepted.
- No transaction, PSBT, payment, transfer, token approval or spending authorization is requested. A BIP-322 message signature only proves control of the exact selected mainnet address.
- Bitcoin-owned accounts are not currently mapped to a Genesis profile or Genesis programme wallet. Genesis profile storage supports Ethereum, Tron and Solana only. Bitcoin account ownership does not imply Genesis registration, payment qualification or ACROWN delivery eligibility.
- Bitcoin Core, Electrum, Sparrow, hardware devices and air-gapped wallets remain unavailable as account sign-in options. In particular, Bitcoin Core RPC credentials must never be exposed to AstroCrown's public website.

**Qualification status:** PR #228's last confirmed CI head passed all three required workflows on 29 November 2026, including 186 Worker invariant tests and generated-key P2WPKH / P2TR cryptographic tests. Further source or test changes trigger a fresh qualification run; use the live PR head checks as the source of truth. PR #228 remains a draft and must not be described as released until it is reviewed and accepted.



## TronLink TIP-6963 browser-wallet account-authentication implementation

The staged TronLink adapter uses the same AstroCrown account record, expiring session, namespace-aware owner registry and immutable primary-owner rule as EVM, Solana and Bitcoin. It does not create a separate TronLink, TRON or Genesis account.

- Discovery uses the TIP-6963 `TIP6963:announceProvider` / `TIP6963:requestProvider` lifecycle and identifies the provider by `name: "TronLink"` and `rdns: "org.tronlink.www"`. One page-lifetime listener retains late announcements; a direct `window.tron` fallback is accepted only when the object identifies itself as TronLink and exposes the required provider interface.
- The user explicitly selects the detected TronLink card. The browser requests `eth_requestAccounts`, requires exactly one TRON Base58 address, and asks TronLink to select Mainnet using TIP-3326 with chain ID `0x2b6653dc`. The server independently validates the complete Base58Check address.
- Before signing, the browser checks the exact selected `tronWeb.defaultAddress.base58`. It requests a fresh server-issued, origin-bound, expiring, one-use challenge tied to namespace `tron`, chain reference `0x2b6653dc`, canonical address and `tip191-message`.
- Signing uses only `tronWeb.trx.signMessageV2(challenge.message)`. The exact original UTF-8 challenge string is supplied unchanged; it is not hex-decoded. The browser requires the documented 65-byte hexadecimal signature format.
- Immediately after signing, the browser checks the active chain ID, exact single active account, event-observed account/network state and TronLink's current default address again. If anything changed, it does not submit the signature. Event listeners are removed in a `finally` block on success, cancellation and failure.
- The Worker independently recovers the TIP-191 signer using the TRON signed-message prefix and compares the recovered, checksummed Base58 address to the exact address stored in the one-use challenge. The challenge is consumed before signature verification, including on invalid attempts.
- A successful proof flows through the shared immutable primary-wallet account lifecycle. The TRON primary identity maps to the same AstroCrown account and existing TRON Genesis network support; it does not imply that Genesis qualifying payments, payments or ACROWN purchases are enabled.
- Additional-wallet linking for a TronLink-owned account remains unavailable in this stage. No transaction, contract call, token approval, TRX/TRC20 transfer, payment, staking operation or spending authorization is requested. WalletConnect and relay paths are not used.

**Qualification status:** this dedicated TronLink pull request remains a draft until the Account Staging Worker Qualification, Wallet-Only Account UI tests and NOVA RSI Engine CI pass on the exact latest head and the code is reviewed and accepted. Do not describe this adapter as released merely because its parent wallet families have passed CI.

### Official provider references

- UniSat: [Sign Message](https://github.com/unisat-wallet/unisat-dev-docs/blob/master/wallet-api/api-docs/sign-message.md) · [Manage Networks](https://github.com/unisat-wallet/unisat-dev-docs/blob/master/wallet-api/api-docs/manage-networks.md)
- Xverse: [Connect to Xverse](https://docs.xverse.app/sats-connect/connecting-to-the-wallet/connect-to-xverse-wallet) · [getAddresses](https://docs.xverse.app/sats-connect/bitcoin-methods/getaddresses) · [signMessage](https://docs.xverse.app/sats-connect/bitcoin-methods/signmessage)
- Leather: [getAddresses](https://docs.leather.io/developers/methods/getaddresses) · [signMessage](https://docs.leather.io/developers/bitcoin-methods/signmessage)
- TronLink: [TIP-6963 provider discovery](https://docs.tronlink.org/dapp/getting-started/) · [provider events and TIP-6963](https://docs.tronlink.org/plugin-wallet/passive-messages/) · [TIP-191 message signing](https://docs.tronlink.org/dapp/message-signing/) · [TIP-3326 network switch](https://docs.tronlink.org/plugin-wallet/active-requests/)


## Independent account workspace session isolation — implementation status

The implementation is being developed in a separate feature branch and is documented in [Independent Account Workspace Session Isolation](ACCOUNT-WORKSPACE-SESSION-ISOLATION-IMPLEMENTATION-2026-12-11.md).

The branch adds workspace-prefixed account API routing, workspace-scoped HttpOnly cookies, workspace-bound session-token hashes, workspace-bound primary-wallet challenges and an explicit no-opener **Open another workspace** action. The workspace identifier is non-secret routing metadata; owner-wallet signature verification remains the authentication authority.

**Qualification status:** the implementation passed the full three-window Chromium wallet/account qualification and all required PR checks on runtime head `fde9c09872ebde4aff68fa35014ed85e7933b886`. The browser test confirmed two distinct authenticated owner accounts in separate workspaces and a third independent signed-out workspace; signing out of one account left the other authenticated. The PR is open and ready for review, but is not merged, deployed or released. The current `main` implementation must still be treated as using its existing root-scoped account session. No D1 migration or remote resource change is included.
