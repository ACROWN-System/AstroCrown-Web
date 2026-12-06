# AstroCrown wallet integration readiness

> Transaction automation, delegation and swap execution have a separate authority boundary and release checklist. See [Transaction Automation Authority and Swap Readiness](TRANSACTION-AUTOMATION-AUTHORITY-READINESS.md). No spending authority is added by wallet sign-in or additional-wallet linking.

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

The deployed multi-chain account implementation from merged PR #230 provides four primary-wallet authentication families: EVM EOA / EIP-191, Solana mainnet / Wallet Standard Ed25519 or OCMS v1, Bitcoin mainnet / BIP-322 Simple for supported P2WPKH and single-key P2TR addresses, and TRON mainnet / TronLink TIP-191. Each family has a separate server allowlist entry, chain namespace/reference, canonical address validation and signature verifier. Draft PR #254 adds candidate Sui mainnet Wallet Standard personal-message and Aptos mainnet Wallet Standard AIP-116 SIWA v3 adapters, plus the CAIP-extensible identity schema; neither new adapter is merged, deployed or real-wallet qualified. Automated CI results are not production or browser qualification.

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

## Additional wallet and chain families: readiness boundaries

Catalogue presence is not evidence of a working connection. The chooser renders a wallet as detected only when its documented provider is present. A selectable authentication path requires an active, fully qualified server adapter and the exact signing feature for the selected account.

| Wallets | Required connection and proof work |
|---|---|
| Xverse, UniSat, Leather | The deployed direct browser adapter supports Bitcoin mainnet BIP-322 Simple only, limited to native SegWit P2WPKH and single-key Taproot P2TR. Legacy BIP-137, P2PKH, P2SH, P2WSH and script-spend Taproot are rejected. This does not enable Bitcoin Core or desktop wallets. |
| Solflare, Backpack, Phantom (Solana) | Solana mainnet account sign-in is implemented through Wallet Standard discovery and the account-advertised solana:signOffchainMessage or solana:signMessage feature. Exact mainnet account selection and Worker-side Ed25519/OCMS verification are required. Other Solana wallets can work through the same standard when they expose the supported feature. |
| Bitcoin Core, Electrum, Sparrow Wallet, Exodus | Desktop/full-node connection is not currently qualified. Never expose node RPC credentials or unrestricted local RPC to a public web page. A future integration must use an explicitly user-authorized, narrowly scoped signing surface and be qualified separately on supported operating systems. |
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

- Identity records distinguish the chain namespace and chain reference from the wallet brand and wallet adapter family. The registry uses CAIP-2 syntax and accepts future namespaces; only explicitly qualified namespace/proof-method adapters may authenticate an account.
- Existing active EVM primary-owner records and additional-wallet records are backfilled. The EVM primary and linked roles remain separate, and the current EIP-191 proof method is recorded.
- Database triggers mirror future writes from the current EVM primary-wallet and linked-wallet tables into the registry. The registry remains a **shadow registry**; existing EVM account-authentication routes remain authoritative, while legacy account creation, Genesis binding and wallet-management operations continue to be mirrored.
- Primary-wallet challenges are stored in `auth_wallet_identity_challenges` (migration `0011_namespace-aware-wallet-auth-challenges.sql`) with namespace, chain reference, canonical address key, address format, wallet family and proof method. Migration `0013_caip-extensible-chain-identities.sql` applies CAIP-2 bounds, preserves immutable agreement receipts and invalidates outstanding short-lived challenges that embed legacy references. The signature is never persisted.
- The existing EVM API request/response shape is retained. Only the `eip155:eip191-personal-sign` proof adapter is enabled, and EVM owner lookup uses the address identity across EVM chain IDs rather than treating a chain-ID change as a different owner wallet.
- An EVM address remains one identity across EVM chain IDs. Other namespaces use a chain-specific canonical address key.
- Primary-owner identity rows cannot be updated or deleted. Linked-wallet records remain separate, revocable capability links and cannot be promoted to primary.
- The registry contains public identity metadata and proof-method labels only. It does not contain keys, seed phrases, signatures, browser fingerprints, RPC credentials or session tokens.

**Readiness boundary:** the namespace registry itself does not enable any wallet family. EVM, Solana, Bitcoin and TronLink are exposed only through their separate, explicitly qualified proof adapters and the chooser readiness gate. Hardware, desktop and air-gapped wallets remain withheld until they pass the same direct-connection, exact-address, one-time challenge, server-verification and acceptance-test requirements. Genesis payment-proof support is reusable groundwork, not account-authentication qualification.

### Adapter sequence

1. **Completed in merged PR #230:** shared namespace-aware identity registry, one immutable primary-owner lifecycle and separate qualified EVM, Solana, Bitcoin and TRON authentication adapters.
2. **Candidate in draft PR #254:** CAIP-extensible identity and challenge schema, canonical Solana/TRON references, EVM contract-wallet schema groundwork, EVM/Solana existing-permission reuse, Sui mainnet Wallet Standard personal-message authentication, and Aptos AIP-116 SIWA v3 authentication with explicit on-chain authentication-key checks.
3. **Next candidate integrations:** real-provider qualification for Sui and Aptos; assess Aptos derived-account sign-in separately; then evaluate Cardano CIP-30/CIP-8, TRON multi-provider adapters, Bitcoin Sats Connect and EVM ERC-1271/6492 against exact provider capabilities and server-side verification requirements.
4. **Deferred platform paths:** Bitcoin desktop/full-node, additional hardware and air-gapped integrations need separate transport, proof and platform qualification. Bitcoin Core must never expose unrestricted local RPC credentials to the website.
5. Passing automated checks is not the same as a real-browser provider test, independent security audit or production release. Use exact-head evidence for each qualification stage.

## Solana Wallet Standard account-authentication implementation

The Solana account adapter was consolidated into merged PR #230 and uses the same AstroCrown account record, session cookie, terms acceptance and permanent-owner rule as EVM. It does not create a separate Solana or Genesis account.

- Discovery uses the Wallet Standard `wallet-standard:register-wallet` and `wallet-standard:app-ready` handshake. No wallet-specific global, WalletConnect or relay is required.
- The user explicitly selects a detected wallet and exact Solana mainnet address. The browser checks that the account remains on mainnet and still matches the selected address after signing.
- The browser prefers `solana:signOffchainMessage` with OCMS version 1 when the account advertises that feature. Otherwise it uses `solana:signMessage` and signs the exact server-issued UTF-8 challenge.
- The Worker validates the canonical 32-byte base58 public address, consumes a namespace-aware one-use challenge, and verifies either the OCMS envelope or raw Ed25519 signature locally. It does not use RPC, submit a transaction or accept a transaction signature as a sign-in proof.
- A Solana owner is stored under the canonical CAIP-2 mainnet identifier `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` in the same registry. Wallet Standard provider account labels such as `solana:mainnet` remain provider-native network descriptors and are not persisted as CAIP-2 chain references.
- Additional-wallet linking remains disabled for Solana-owned accounts until the owner-proof and capability-link lifecycle is generalized and independently tested.

**Qualification status:** Solana adapter automated tests were included in the PR #230 consolidated multi-chain implementation. This does not by itself prove successful real-browser connections with every Solana provider or qualify production use. The exact deployed staging/browser evidence remains the release source of truth; the EVM path remains regression coverage.


## Bitcoin browser-wallet account-authentication implementation

The Bitcoin browser-wallet adapter was consolidated into merged PR #230 and uses the same AstroCrown account record, account session, immutable owner rule and one-time challenge lifecycle as EVM and Solana. It does not create a separate Bitcoin or Genesis account.

- The Bitcoin identity namespace is `bip122`, with the Bitcoin mainnet genesis hash `000000000019d6689c085ae165831e93` as its chain reference.
- Direct provider discovery is limited to UniSat (`window.unisat`), Xverse (`window.XverseProviders.BitcoinProvider`) and Leather (`window.LeatherProvider`). The user explicitly connects the provider and chooses the exact address.
- UniSat is required to report `BITCOIN_MAINNET`; Xverse must confirm Mainnet and return the selected address; Leather is requested for Bitcoin mainnet and the derivation path is checked to match the address type.
- The sign-in message is signed using BIP-322 Simple only. The Worker independently checks the exact address script and witness. It does not trust a wallet's own verify function or an RPC call.
- UniSat uses `signMessage(message, "bip322-simple")` and must report `BITCOIN_MAINNET` both when its account is connected and after signing. Xverse uses `wallet_connect` for explicit address permission and `signMessage` with `protocol: "BIP322"`; the returned address is matched to the selected address. Leather uses `getAddresses` once during the user's explicit connect action, then retains that response for the chooser session; its `signMessage` request specifies `type: "bip322"`, the selected `paymentType`, `network: "mainnet"` and the exact account index. Returned addresses without a supported BIP-84/BIP-86 derivation path (including vault responses) are not selectable in this first adapter.
- The first adapter accepts only native SegWit P2WPKH and single-key Taproot P2TR key-path addresses. Testnet, Signet, Regtest, P2PKH, P2SH, P2WSH, legacy BIP-137 and Taproot script-spend proofs are not accepted.
- No transaction, PSBT, payment, transfer, token approval or spending authorization is requested. A BIP-322 message signature only proves control of the exact selected mainnet address.
- Genesis programme primary-identity support remains deliberately separate from account authentication: it currently permits Ethereum Mainnet, TRON Mainnet and Solana Mainnet. EVM EOAs remain one owner identity across EVM chain references; a user who originally connected the same EVM owner on another EVM network may still enrol by reconnecting that same wallet on Ethereum Mainnet (chain ID 1), which the Genesis page checks before requesting a signature. Bitcoin, Sui and Aptos primary identities remain valid AstroCrown accounts but cannot currently enrol in Genesis. The account Worker passes those authenticated identities through to `GET /api/genesis/me`, which returns `PRIMARY_NETWORK_UNSUPPORTED` and `enrolmentAvailable: false`; it must not return a misleading sign-out response. The Genesis page suppresses enrolment for these accounts. A different wallet cannot replace the immutable account primary identity. Bitcoin ownership therefore does not imply Genesis registration, payment qualification or ACROWN delivery eligibility.
- Bitcoin Core, Electrum, Sparrow, hardware devices and air-gapped wallets remain unavailable as account sign-in options. In particular, Bitcoin Core RPC credentials must never be exposed to AstroCrown's public website.

**Qualification status:** Bitcoin BIP-322 adapter tests were consolidated into merged PR #230, including generated-key P2WPKH/P2TR signature checks and Worker/browser adapter tests. This does not enable Bitcoin Core, desktop wallets or all Bitcoin script types; do not infer their support from the BIP-322 browser adapter.



## TronLink TIP-6963 browser-wallet account-authentication implementation

The TronLink TIP-6963/TIP-191 adapter was consolidated into merged PR #230 and uses the same AstroCrown account record, expiring session, namespace-aware owner registry and immutable primary-owner rule as EVM, Solana and Bitcoin. It does not create a separate TronLink, TRON or Genesis account.

- Discovery uses the TIP-6963 `TIP6963:announceProvider` / `TIP6963:requestProvider` lifecycle and identifies the provider by `name: "TronLink"` and `rdns: "org.tronlink.www"`. One page-lifetime listener retains late announcements; a direct `window.tron` fallback is accepted only when the object identifies itself as TronLink and exposes the required provider interface.
- The user explicitly selects the detected TronLink card. The browser requests `eth_requestAccounts`, requires exactly one TRON Base58 address, and asks TronLink to select Mainnet using TIP-3326 with provider-native chain ID `0x2b6653dc`. The server independently validates the complete Base58Check address.
- Before signing, the browser checks the exact selected `tronWeb.defaultAddress.base58`. It requests a fresh server-issued, origin-bound, expiring, one-use challenge tied to namespace `tron`, canonical CAIP-2 chain reference `728126428`, canonical address and `tip191-message`.
- Signing uses only `tronWeb.trx.signMessageV2(challenge.message)`. The exact original UTF-8 challenge string is supplied unchanged; it is not hex-decoded. The browser requires the documented 65-byte hexadecimal signature format.
- Immediately after signing, the browser checks the active chain ID, exact single active account, event-observed account/network state and TronLink's current default address again. If anything changed, it does not submit the signature. Event listeners are removed in a `finally` block on success, cancellation and failure.
- The Worker independently recovers the TIP-191 signer using the TRON signed-message prefix and compares the recovered, checksummed Base58 address to the exact address stored in the one-use challenge. The challenge is consumed before signature verification, including on invalid attempts.
- A successful proof flows through the shared immutable primary-wallet account lifecycle. The TRON primary identity maps to the same AstroCrown account and existing TRON Genesis network support; it does not imply that Genesis qualifying payments, payments or ACROWN purchases are enabled.
- Additional-wallet linking for a TronLink-owned account remains unavailable in this stage. No transaction, contract call, token approval, TRX/TRC20 transfer, payment, staking operation or spending authorization is requested. WalletConnect and relay paths are not used.

**Qualification status:** TRON authentication tests were consolidated into merged PR #230, including provider adapter and server-side TIP-191 proof verification. The merge and automated tests do not prove a successful live TronLink browser session on every supported browser or provider version. Treat live-provider checks as a separate qualification.

### Official provider references

- UniSat: [Sign Message](https://github.com/unisat-wallet/unisat-dev-docs/blob/master/wallet-api/api-docs/sign-message.md) · [Manage Networks](https://github.com/unisat-wallet/unisat-dev-docs/blob/master/wallet-api/api-docs/manage-networks.md)
- Xverse: [Connect to Xverse](https://docs.xverse.app/sats-connect/connecting-to-the-wallet/connect-to-xverse-wallet) · [getAddresses](https://docs.xverse.app/sats-connect/bitcoin-methods/getaddresses) · [signMessage](https://docs.xverse.app/sats-connect/bitcoin-methods/signmessage)
- Leather: [getAddresses](https://docs.leather.io/developers/methods/getaddresses) · [signMessage](https://docs.leather.io/developers/bitcoin-methods/signmessage)
- TronLink: [TIP-6963 provider discovery](https://docs.tronlink.org/dapp/getting-started/) · [provider events and TIP-6963](https://docs.tronlink.org/plugin-wallet/passive-messages/) · [TIP-191 message signing](https://docs.tronlink.org/dapp/message-signing/) · [TIP-3326 network switch](https://docs.tronlink.org/plugin-wallet/active-requests/)


## 8. Deferred independent account contexts and workspace sessions

**Current behaviour, not a supported multi-account workspace feature:** the Worker issues one `acrown_account_session` HttpOnly cookie for the AstroCrown origin, with `Path=/` and a 30-minute lifetime. Browsers send that same origin cookie to all tabs and ordinary windows in the same browser profile. Therefore signing into a different AstroCrown account in one tab replaces the browser's active cookie context for the other tabs/windows in that profile. Multiple tabs/windows must not be described as isolated simultaneous account sessions.

**Compatibility requirement for future work:** professional/client workspaces may eventually need several independently authenticated accounts at once, but this must be designed as a server-enforced session-context feature, not implemented by relying on `sessionStorage`, a tab identifier, a different cookie `Path`, or client-side account selection alone. A future design must bind every request, session, CSRF/origin guard, permission check, wallet challenge and audit event to an opaque server-validated workspace context and exact account ID. Account switching must not silently reassign a pending signature, linked wallet, delegated permission or transaction. The browser UI should clearly display the active account context, and each simultaneous context must have a secure, revocable and independently expiring server session.

**Interim operating boundary:** use separate browser profiles when genuinely independent account sessions are needed. This is a browser isolation workaround, not an AstroCrown Professional product capability. Do not add native desktop/PWA multi-account claims until wallet-provider discovery, wallet-window authorization, session isolation and account-context switching are separately qualified.

## 9. Broad ecosystem compatibility and standards reuse

**Status:** foundational compatibility requirement. This section does not claim that every listed ecosystem or wallet brand is currently supported.

### 9.1 Identity identifier contract

- Use CAIP-2 for chain identifiers and CAIP-10 for chain-scoped account identifiers. A CAIP-2 namespace/reference pair is the durable chain identity; a provider's display label or network nickname is not.
- The Worker and database validate generic CAIP-2 syntax, but authentication remains closed by default: a new namespace cannot authenticate until its exact proof method, address normalization, challenge format and server verifier are explicitly qualified in PRIMARY_WALLET_AUTH_ADAPTERS.
- EVM EOA identities remain globally unique by address across EVM chain IDs because the same EOA key controls the same address across those networks. Future EVM contract-wallet identities are chain-specific; the identity registry indexes them by chain and address rather than collapsing them into EOA identity.
- The primary-wallet and additional-wallet roles remain immutable/separate. A chain or provider addition must never create a second owner or silently promote an additional wallet.
- Solana Wallet Standard network labels such as solana:mainnet are provider-native descriptors. Persist the canonical CAIP-2 reference derived from the first 32 characters of the verified genesis hash: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp.
- TRON wallet providers use hexadecimal network identifiers such as 0x2b6653dc for network switching/events; persist the CAIP-2 reference tron:728126428. The database migration normalises live identity metadata and leaves append-only historical agreement receipts unchanged.
- Bitcoin mainnet uses bip122:000000000019d6689c085ae165831e93.

### 9.2 Reuse one adapter across wallet brands

- EVM: use EIP-6963 discovery and EIP-1193 provider capabilities; keep legacy provider fallback only for compatibility. EIP-6963 rdns is self-attested metadata, not a security identity or capability proof. Do not authorize features based on a logo, label or RDNS value alone.
- Solana: use Wallet Standard discovery and request only the account's advertised off-chain message-signing feature.
- Sui: draft PR #254 adds sui:signPersonalMessage authentication through the Wallet Standard. It uses canonical CAIP-2 sui:mainnet, checks the full Base58 mainnet genesis chain identifier returned by the official Sui gRPC endpoint, and verifies signer authority for the exact Sui account through Mysten's maintained SDK. It remains candidate-only until CI, exact-provider browser tests and staging migration/deployment are separately qualified. Slush's browser extension and mobile app automatically implement Wallet Standard; its web app requires the separate Slush Wallet SDK and is not yet integrated. Nightly documents Sui injection and can be used only when the discovered Wallet Standard object exposes the personal-message feature. Suiet is removed from the catalogue because its operator ended wallet service on 14 November 2026. The public Sui full-node endpoint is rate-limited (roughly 100 requests per 30 seconds) and is staging/low-volume only, not a production RPC plan.
- Aptos: draft PR #254 implements discovery through maintained AIP-62 Wallet Standard features, preferring optional AIP-116 `aptos:signIn` when available and falling back to the required `aptos:signMessage` feature only when SIWA is absent. SIWA uses `@aptos-labs/siwa` 0.5.2 and Aptos TypeScript SDK 7.5.0; the Worker verifies SIWA serialization v3. The signMessage fallback accepts only the strict Aptos Wallet Standard reference template (`Aptos`, exact configured HTTPS origin, exact account address, fresh nonce, Aptos mainnet chain ID 1, exact server-issued message); it verifies the exact signed `fullMessage` bytes and the public-key signature. The standard's separate `address`, `application` and `chainId` response metadata are optional: AstroCrown checks each when present, but does not reject a standards-conforming wallet that omits them while returning the exact signed full message. It does not accept arbitrary text-signature formats. Both paths cover only the four native scheme types `ed25519`, `multi_ed25519`, `single_key` and `multi_key`; generated-key tests include Secp256k1 signers. SIWA `solana_derived` and `ethereum_derived` formats remain rejected pending a separately qualified derivation adapter. The Worker pins the Aptos Labs mainnet fullnode, checks ledger chain ID 1, explicitly reads the current account `authentication_key`, compares it with the signing public key's derived authentication key, re-reads the key after verification to catch key rotation during login, and never trusts a wallet-supplied RPC URL. Official SIWA documentation lists Petra and Aptos Connect as wallets with SIWA support; other AIP-62 wallets may use the strict signMessage fallback only if they return the accepted full-message format and required fields. Provider-specific alternative formats remain unqualified. This adapter remains candidate-only until exact-provider browser testing and independent security review are complete.
- TRON: assess the maintained TronWallet Adapter for additional direct-provider brands. Preserve the existing TIP-191 server verifier and do not enable wallet adapters that rely on excluded relay paths.
- Bitcoin: assess Sats Connect and other documented direct provider interfaces for broader coverage. Keep BIP-322 proof variants and script/address support explicit; do not assume all Bitcoin wallets implement the same message-signing methods.
- Cardano: assess CIP-30 discovery and CIP-8/CIP-30 signData verification. The wallet must approve every signature; server verification must validate the exact address and payload.
- Cosmos SDK chains: ADR-036 arbitrary-message signing is a candidate, but the ADR is draft and wallet implementations/serialization vary. Each wallet/network pair needs exact conformance tests.
- TON: ton_proof has a defined backend-verifiable challenge format, but TON Connect uses its own connection bridge. Because AstroCrown excludes WalletConnect and relay-based substitutes, do not adopt TON Connect until its transport, endpoint dependency, privacy and compatibility are separately reviewed.
- Additional ecosystems to evaluate through their current namespace specifications include Polkadot, NEAR, XRP Ledger, Stellar, Starknet and others. Add a chain only after selecting its maintained wallet interface, canonical CAIP profile and safe server-verifiable message proof.

### 9.3 EVM smart-contract wallets

- The current EVM sign-in adapter is EOA/EIP-191. Do not claim ERC-1271 contract-wallet or counterfactual-wallet support yet.
- The identity schema now keeps EVM EOAs globally unique by address while allowing non-EOA EVM identities to be chain-scoped. This removes a foreseeable schema blocker without activating a new proof method.
- Future contract-wallet support must evaluate ERC-1271 isValidSignature verification and ERC-6492 counterfactual signature wrappers. Verification must use a trusted chain-specific RPC configuration, bounded calls/timeouts, exact challenge digest and the expected magic return value. A wallet/provider response or client-supplied valid flag is never authoritative.
- Contract-wallet support must test implementation upgrades, signer changes, threshold changes, chain mismatch, undeployed/counterfactual accounts, RPC outages and replay attempts. Do not make the adapter eligible until those cases are covered.

### 9.4 Capability and qualification layers

Every wallet/chain combination must be tracked separately for:
1. **Discovery** — the provider or device can be detected through a documented interface.
2. **Connection** — the user can explicitly authorize read access and choose the exact account.
3. **Account authentication** — the wallet can produce a chain-specific off-chain proof that AstroCrown verifies server-side.
4. **Wallet-only connection** — consent and read-only metadata handling work without creating or linking an account.
5. **Transaction capabilities** — signing/broadcast/receive features are separately implemented and tested; account authentication never grants them.
6. **Platform qualification** — browser, extension, mobile app, desktop, hardware and air-gapped paths are each qualified separately.

A brand is not supported merely because its name or logo is in the catalogue. UI status must distinguish detected/qualified, not detected, mobile-only, manual/device workflow, integration pending and unsupported. For Aptos, AIP-62 detection may qualify a wallet for wallet-only connection. Account authentication uses AIP-116 `aptos:signIn` where available; when absent, the narrowly scoped AIP-62 `aptos:signMessage` fallback is accepted only if its exact full-message format and signer are verified by the Worker. A non-qualified entry must never issue an authentication request.

### 9.5 Required regression cases for every new adapter

- Multiple providers of the same chain coexist without one silently replacing another.
- Provider identity metadata is treated as untrusted; capabilities are detected from actual callable methods/features.
- Multiple accounts and multiple chains are exposed accurately; the user explicitly selects the exact address and network.
- User cancellation and unsupported methods fail without altering account ownership or session state.
- Account/network changes before, during or after signing abort the operation.
- Challenge messages bind AstroCrown origin/domain, exact chain identifier, exact address, purpose, nonce and expiry; challenges are single-use even after invalid signatures.
- Wrong signer, wrong chain, wrong address, malformed proof, stale proof, replay and verifier outage fail closed.
- No seed phrase, private key, xpriv, wallet backup, local RPC credential or unrestricted signing permission is requested or stored.
- A successful wallet sign-in never implies transaction authority, token approval, transfer permission, Genesis eligibility or Professional subscription status.

### Official standards and maintained implementation references

- [CAIP-2 chain identifiers](https://github.com/ChainAgnostic/CAIPs/blob/main/CAIPs/caip-2.md) · [CAIP-10 account identifiers](https://github.com/ChainAgnostic/CAIPs/blob/main/CAIPs/caip-10.md)
- [EIP-6963 multi-provider discovery](https://eips.ethereum.org/EIPS/eip-6963) · [EIP-1193 provider API](https://eips.ethereum.org/EIPS/eip-1193) · [EIP-2255 wallet permissions](https://eips.ethereum.org/EIPS/eip-2255)
- [Solana Wallet Standard](https://github.com/wallet-standard/wallet-standard)
- [Sui Wallet Standard](https://www.docs.sui.io/onchain-finance/asset-custody/wallets/wallet-standard)
- [Aptos Wallet Standard / AIP-62](https://github.com/aptos-labs/wallet-standard) · [Aptos wallet adapter](https://github.com/aptos-labs/aptos-wallet-adapter)
- [Cardano CIP-30](https://cips.cardano.org/cip/CIP-30)
- [Cosmos ADR-036](https://github.com/cosmos/cosmos-sdk/blob/main/docs/architecture/adr-036-arbitrary-signature.md)
- [TON proof verification](https://docs.ton.org/applications/ton-connect/how-to/ton-proof)
- [ERC-1271 contract signature validation](https://eips.ethereum.org/EIPS/eip-1271) · [ERC-6492 counterfactual signatures](https://eips.ethereum.org/EIPS/eip-6492)
- [TRON namespace CAIP-2 profile](https://namespaces.chainagnostic.org/tron/caip2) · [Solana namespace CAIP-2 profile](https://namespaces.chainagnostic.org/solana/caip2)



### Sui wallet catalogue and authentication notes

- Current draft Sui catalogue entries are Slush and Nightly. They are not brand-level endorsements: selection is available only when direct Wallet Standard discovery returns the expected account and sui:signPersonalMessage feature.
- Slush's browser extension and native mobile app work through Wallet Standard. Slush's web-app connection path is a different integration requiring @mysten/slush-wallet, and is not included in the current candidate.
- Nightly's developer documentation states that its extension is injectable on Sui. AstroCrown still checks the actual Wallet Standard features rather than trusting the brand name.
- Suiet's operator announced that its wallet/API service would end on 14 November 2026. Do not present it as a current supported wallet or encourage new users to install it. Historical wallet access is not equivalent to an active supported provider.
- The Sui gRPC getChainIdentifier() value is the full Base58 genesis digest. The older 35834a8a value is only a four-byte hexadecimal shorthand. Do not compare the full gRPC return value to that shorthand. PR #254 pins the full mainnet identifier 4btiuiMPvEENsttpZC7CZ53DruC3MAgfznDbASZ7DR6S and separately uses CAIP-2 sui:mainnet as the stable account chain reference.
