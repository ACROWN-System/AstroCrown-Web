# Wallet-Only Account Identity and Transaction Safety Requirements

**Decision date:** 2026-11-28  
**Status:** OWNER-ACCEPTED ARCHITECTURE / FOUR-FAMILY PRIMARY SIGN-IN DEPLOYED TO STAGING / REAL-BROWSER QUALIFICATION OUTSTANDING  
**Scope:** AstroCrown ordinary-user account identity, Genesis programme attachment, wallet consent, transaction authorization and future automation  
**Supersedes:** Passkey-first account authentication, passkey recovery keys, email/password account access, and the separate Genesis member sign-in model  
**Related requirements:** [User and Administrator Account Requirements](USER-AND-ADMIN-ACCOUNT-REQUIREMENTS.md), [Production-Parity Staging and Three-Pass Cleanup Requirements](PRODUCTION-PARITY-STAGING-AND-THREE-PASS-CLEANUP-REQUIREMENTS.md)

> **Current authority:** this is the governing ordinary-account identity and transaction-safety design from 28 November 2026. Older passkey-first and independent Genesis account documentation is historical reference only. No ordinary-user passkey login, passkey recovery key, email/password fallback or separate Genesis account/login is to remain in the active product.
>
> **Implementation update — 1 December 2026:** merged [PR #230](https://github.com/ACROWN-System/AstroCrown-Web/pull/230) adds EVM, Solana, Bitcoin-browser-wallet and TRON/TronLink primary sign-in to the same immutable-owner account lifecycle. The implementation is deployed to the isolated staging Worker by [deployment run #21](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46522388765). Automated qualification and initial remote HTTP smoke checks passed; real-browser wallet-provider and account-lifecycle qualification remains outstanding. This update records implementation status and does not relax the ownership, recovery or no-spending rules below.

## 1. Core decision: one account, one primary identity wallet

Each ordinary AstroCrown user has one account identified and controlled by one primary wallet address.

The primary wallet is simultaneously:
- the ordinary account's sign-in identity;
- the proof-of-control authority for account access;
- the recovery anchor;
- the wallet associated with the user's Genesis programme profile and entitlements.

There is no second Genesis account, Genesis login, Genesis recovery system or separate programme identity to manage. Genesis may retain separate programme tables and ledger records for financial/accounting purposes, but those records must be bound to the same AstroCrown account ID. Database separation is data/domain separation, not a second account or authentication authority.

An account ID is an internal stable identifier. It is not a separate authentication factor. A Genesis profile's `astro_account_id` binding must be unique: no Genesis profile can be bound to two AstroCrown accounts, and one AstroCrown account cannot accumulate multiple independent Genesis profiles.

## 2. Primary wallet selection and connection experience

The interface must not silently select an arbitrary injected wallet provider or the first address returned by a provider when the user has a choice.

Primary-wallet discovery and sign-in are implemented for four wallet families, each through its own provider and proof adapter:

1. **EVM externally owned accounts:** EIP-6963 discovery where supported, with an EIP-1193 injected-provider fallback; authentication uses EIP-191 personal_sign.
2. **Solana mainnet browser wallets:** Solana Wallet Standard discovery and exact account/cluster selection; authentication uses an Ed25519 message proof, preferring the standardized OCMS v1 off-chain message format when the wallet supports it.
3. **Bitcoin mainnet browser wallets:** direct browser adapters for UniSat, Xverse and Leather; authentication uses BIP-322 Simple only, limited to native SegWit P2WPKH and single-key Taproot P2TR key-path addresses.
4. **TRON mainnet:** direct TronLink discovery through TIP-6963 (with a narrowly checked direct-provider fallback); authentication uses TIP-191 message signing and server-side signer recovery.

A wallet's presence in the visual catalogue, logo list, installation guidance or a detected provider does not by itself qualify it for sign-in. The user must select an actually available compatible provider and the exact address. Unavailable desktop, hardware or air-gapped connection methods must not be represented as operational merely because their brands appear in a catalogue.

The user must be able to change provider or address selection before signing. Where a provider exposes multiple accounts, the user explicitly selects the exact primary address. The browser re-checks the selected address and network immediately before and after signing; a changed account or network aborts the attempt. No connection or selection step may initiate a blockchain transaction.

The UI must make the normal account journey familiar and clear:
- Returning user: **Sign in with wallet**.
- New user prompt: **New to AstroCrown? Create an account**.
- Signup page: **Already have an account? Log in**.
- New account action: **Create account with wallet**.

## 3. Authentication ceremony: off-chain proof only

The current staging Worker implements four primary-wallet proof adapters against one shared AstroCrown account, challenge, session and immutable-owner lifecycle:

- **EVM EOA:** EIP-191 personal_sign.
- **Solana mainnet:** Wallet Standard message signing; server-side verification of raw Ed25519 or OCMS v1 off-chain message proofs.
- **Bitcoin mainnet:** BIP-322 Simple proof verification, limited to P2WPKH and single-key P2TR key-path addresses, using direct UniSat, Xverse or Leather browser-provider paths.
- **TRON mainnet:** TronLink TIP-6963 discovery and TIP-191 signMessageV2 proof, verified server-side.

For every family the server must:
- generate a fresh, short-lived, single-use challenge;
- bind the challenge to the exact website origin, selected address, chain namespace/reference, nonce, expiry and request identifier;
- verify the family-specific signature server-side against the exact challenged identity;
- reject wrong-origin, stale, replayed, malformed, wrong-address, wrong-network and changed-account responses;
- issue the account session only after successful proof;
- create a new account only after both mandatory consent acknowledgements have passed server-side validation.

A wallet connection by itself is not authentication. The browser must not treat provider metadata or an address returned without signature proof as account ownership.

The signed message must clearly state that it is an off-chain account-authentication proof and does not authorize or submit a blockchain transaction, token approval, transfer, payment or spending permission. It must not require gas and must never be broadcast on-chain.

### Supported and unsupported boundaries

- Current ordinary primary sign-in supports EVM EOAs, Solana mainnet Wallet Standard providers, the specified Bitcoin mainnet browser-wallet/BIP-322 paths, and TRON mainnet through TronLink.
- EVM contract-wallet / EIP-1271 authentication is not qualified by this staging implementation.
- Bitcoin support is limited to the documented browser adapters and P2WPKH/P2TR BIP-322 Simple proofs. Bitcoin Core, Electrum, Sparrow, desktop RPC, hardware-device and air-gapped sign-in paths are not qualified.
- Other TRON providers and other Bitcoin provider implementations are not qualified merely because they use the same chain.
- Additional-wallet linking in the ordinary AstroCrown account dashboard is currently qualified only for EVM-primary accounts. Solana-, Bitcoin- and TRON-primary accounts do not gain that account-level linking capability in this staging phase.
- Unsupported wallet families must fail clearly and must not fall back to passkeys, passwords, email or staff-assisted identity bypass.

## 4. Mandatory signup acknowledgements

Account creation requires two independent, visible, unchecked-by-default checkboxes. Both must be checked before the client can submit account creation, and the server must independently validate them.

### 4.1 Wallet-loss and recovery acknowledgement

The user must expressly confirm that:
- the primary wallet is the AstroCrown identity;
- AstroCrown never receives or stores the wallet's private key, seed phrase, mnemonic or recovery words;
- recovery requires restoring the same wallet and address through the wallet provider or a user-created offline backup;
- if the wallet and all restoration methods are permanently lost, AstroCrown cannot restore the account;
- staff and administrators cannot bypass proof of control or move the account to another address.

The checkbox text must state that the user has read and understood the warning and accepts the permanent-loss consequence. Its version and acceptance timestamp are stored with the account.

### 4.2 Terms of Use and Privacy Policy acceptance

A second, distinct checkbox must state that the user has read, understood and agrees to the current AstroCrown Terms of Use and Privacy Policy. Both policy links must open the correct current policy documents. The checkbox remains mandatory; an optional newsletter, marketing or unrelated consent must never be bundled into it.

The server must require:
- `termsAccepted === true`;
- the exact current `termsVersion`;
- `walletLossAcknowledged === true`;
- the exact current `walletLossNoticeVersion`.

The server records the policy versions and acceptance timestamps. Missing, false, stale or unrecognized consent must reject new-account creation. Client-side validation alone is insufficient.

The linked policies remain development drafts until separately reviewed and approved for production; their presence must not be described as legal approval.

## 5. Wallet loss and recovery

The primary wallet is the only ordinary account recovery anchor.

Recovery procedure:
1. The user restores the original wallet through the provider's own recovery process or their offline backup.
2. The user reconnects the same provider or another compatible provider that can expose the same original address.
3. The user signs a fresh origin-bound account challenge.
4. AstroCrown verifies the same address and restores access to the account.

If the original address cannot be restored, the account is permanently inaccessible. AstroCrown has no password reset, passkey recovery key, email/SMS reset, seed-phrase recovery, administrator override or account migration to a different wallet.

AstroCrown, support staff and NOVA must never request, receive, store or handle wallet seed phrases, private keys or recovery words. The user must never enter them into AstroCrown forms or send them to staff.

## 6. Genesis Programme attachment and optional additional addresses

Genesis is a programme attached to the ordinary AstroCrown account. It is not an account-creation flow or a separate authentication authority.

- A Genesis profile, unique public display name, avatar, member badge, verified payment history, programme allowance and entitlements are tied to the same AstroCrown account ID.
- Genesis currently supports Ethereum/EVM, TRON and Solana programme wallet identities. When an account's permanent primary wallet belongs to one of those supported networks, Genesis resolves or creates the programme profile under the already-authenticated AstroCrown account and binds it to that same primary identity.
- A Bitcoin-primary AstroCrown account remains an ordinary AstroCrown account, but Bitcoin is not currently a supported Genesis profile/payment network. Bitcoin ownership alone does not create Genesis registration, payment qualification, programme allowance or ACROWN delivery eligibility.
- The user signs in through the ordinary AstroCrown account before seeing or changing a supported Genesis profile. No standalone Genesis register, login, logout, password, session cookie, account recovery or identity challenge may exist.
- Genesis-specific additional programme addresses use their own fresh off-chain ownership proof and are not ordinary AstroCrown account-login wallets.
- The ordinary AstroCrown account-level additional-wallet link feature is currently limited to EVM-primary accounts. Its owner and additional wallet must independently prove control through fresh, one-use EIP-191 challenges and the user must authorize only the wallet-capabilities scope.
- A secondary address cannot sign in to AstroCrown, recover the account, rename the profile, change administrator permissions or independently claim Genesis membership.
- The same address cannot be linked twice or claimed by another AstroCrown account.
- Keep the programme database separate where needed for programme financial records and immutable public-ledger evidence. This is data separation, not a second identity authority or separate programme login.

## 7. Authentication never authorizes spending

This is a strict product and security boundary:

**Signing in is not permission to spend. Connecting a wallet is not permission to spend. Signing an account challenge is not permission to spend. Linking an additional address is not permission to spend.**

Wallet authentication must never:
- submit a blockchain transaction;
- transfer tokens or native assets;
- create a token allowance;
- approve a smart contract;
- pay gas or service fees;
- create an automated trading or payment mandate;
- grant an application or agent standing spending authority.

Payment functionality remains disabled in the current staging environment. No qualifying Genesis payments, ACROWN floor-price purchases, transfer execution or automatic token issuance may be enabled by account authentication.

## 8. Future payment confirmation requirements

When payment functionality is separately approved and enabled, each payment must be independently reviewed and confirmed inside the wallet.

The confirmation must clearly identify:
- asset name, token contract or mint address, and token decimals where relevant;
- exact amount and denomination;
- blockchain network;
- destination wallet, treasury or contract address;
- applicable network, gas, paymaster and service fees;
- the purpose of the payment and any linked programme entitlement or purchase;
- any contract method or token allowance being requested.

The transaction screen must not obscure the recipient or amount behind a generic “Continue” label. The default payment interaction should be a one-transaction confirmation in the wallet, not a standing authorization.

If a payment requires an ERC-20 or equivalent allowance, use the narrowest amount and contract scope the payment needs. Do not default to unlimited token approval. Show existing allowances and provide a way to revoke them where the chain/token supports revocation. A wallet's own confirmation screen remains the final user authorization; AstroCrown must not pretend a prior login signature substitutes for it.

## 9. Future automated trading and payment tools

A trading bot, recurring payment tool, agent, or other automated service must never inherit spending authority from ordinary AstroCrown sign-in.

If such functionality is introduced, it requires a separate design, explicit opt-in and a separate wallet authorization. At minimum, that authorization must specify:
- the exact application/agent allowed to act;
- allowed assets/tokens and networks;
- allowed contract methods and destinations;
- a per-transaction maximum;
- a cumulative daily/weekly/total cap;
- an explicit expiry time;
- a simple immediate revocation control;
- notification and transaction/audit history;
- visible remaining allowance and automatic stop behavior at the limit.

No open-ended, unlimited or indefinite authorization is permitted by default. No automated spending permission is implemented or active in the staging release. Delegated authorization must be off by default and must never be included in the wallet account creation or sign-in message.

## 10. Ordinary account and administrator governance boundary

The primary wallet proves ordinary account ownership. It does not confer administrator authority.

Administrator role assignment, permission delegation, revocation and administrator wallet step-up remain governed by the separate server-owned governance model:
- roles are assigned by the authorized governance process, not by the client;
- ordinary sign-in cannot create or grant administrator roles;
- privileged actions require the required role/permission and fresh administrator wallet proof;
- administrator audit records are append-only and retained;
- no ordinary login flow may bypass administrator wallet-loss/recovery governance.

Preserving separate administrator proof is a privileged authorization control, not a second ordinary-user account login.

## 11. Data and privacy requirements

The ordinary account database may store:
- stable internal account identifier;
- primary public wallet address;
- EVM chain identifier and proof metadata;
- account session digests and timestamps;
- Terms/Privacy accepted version and timestamp;
- wallet-loss notice version and acknowledgement timestamp;
- profile fields needed for the service;
- governance roles, permissions and append-only audit records.

It must never store:
- wallet private keys;
- seed phrases, mnemonics or wallet recovery words;
- raw reusable signatures;
- raw session tokens;
- a passkey credential or passkey recovery key for ordinary account sign-in;
- password hashes for a retired email/password account path.

A public wallet address is pseudonymous, not anonymous; it may be associated with public blockchain activity. The UI and Privacy Policy must explain this fact.

Genesis programme records may reside in a dedicated programme database, but a unique `astro_account_id` binding connects each Genesis profile to exactly one AstroCrown account. The programme database is not a second account store.

## 12. Current staging qualification

Staging is a public, disposable test environment, not a production service. Use synthetic profile details and newly created disposable wallets with no valuable assets. Never connect a treasury, operational, personal-value or production wallet, and never send real funds for staging qualification.

### Automated and remote checks

The following evidence is recorded for the deployed source candidate:
1. Automated Account Staging Worker Qualification passed on the exact deployed main commit (run [#1350](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46521363613)), including Worker invariant tests, Genesis schema tests, restricted asset build, local D1 schema application and local Worker API smoke checks.
2. Wallet-only account UI and independent case-module checks passed (run [#2303](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46521363546)).
3. Cloudflare staging deployment [#21](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46522388765) passed initial remote HTTP smoke checks. It verified the public staging flow, notice acknowledgement, wallet-first challenge, same-account Genesis access, removal of retired passkey endpoints and wrong-Origin rejection.
4. The staging Worker reports the four implemented primary sign-in families. This is not proof that every provider brand or device model has passed a real browser session.
5. Existing account and Genesis D1 resources were reused without recreation. Genesis remains PRELAUNCH and payment acceptance remains disabled.

### Required real-browser qualification

The following remains an open acceptance gate. Automated unit tests, source inspection, local Worker tests and successful HTTP smoke checks do not replace interactive wallet-provider testing.

1. Exercise provider discovery and explicit exact-address selection for each supported family: EVM, Solana mainnet, Bitcoin mainnet (UniSat/Xverse/Leather) and TRON mainnet (TronLink).
2. For each supported family, complete a fresh-account flow with both independent consent checkboxes, then sign out and repeat sign-in using the same exact owner address.
3. Verify cancellation, denied connection, wrong network, account/network changes before and after signing, wrong signer, malformed signature, stale challenge and replay rejection.
4. Verify the wallet prompt is an off-chain message signature only. Confirm no transaction, token approval, transfer, payment or gas-spending request is presented.
5. Verify a different wallet cannot sign in to, recover, replace or take over an existing account.
6. Verify Genesis profile access remains inside the same AstroCrown session for EVM, TRON and Solana primary accounts; verify a Bitcoin-primary account is not incorrectly shown as Genesis-eligible.
7. Test account-level additional-wallet link, unlink, permission revocation and fresh-proof relink only with an EVM-primary test account. Verify a linked secondary address cannot sign in or become the owner.
8. Verify owner-wallet logout ends the session but preserves the immutable primary-owner association.

**Current result:** automated CI and initial remote HTTP smoke checks are PASS for their stated scope. Full real-browser provider/account-lifecycle qualification remains **BLOCKED / NOT YET EVIDENCED** and must not be described as passed. The browser automation attempt in this review could not start because its separate execution service had an insufficient balance; no interactive wallet test is claimed. A tester can still perform the required checks locally with disposable, empty wallets and capture reproducible evidence.

Payment and automation features remain disabled until their own security review, UX acceptance tests and release approval are complete.

## 13. Superseded implementations

The following are retired and must not be restored as ordinary account fallback or recovery:
- WebAuthn passkey registration and passkey-only account sign-in;
- passkey-specific security management as ordinary account access;
- one-time passkey recovery keys and replacement-passkey recovery;
- email/password account creation, login, verification and reset;
- a separate Genesis wallet identity login/session;
- temporary local authentication server and HTTPS tunnel as an alternate account runtime.

Historical specifications and audit records may be retained for traceability, but must be labelled historical and must not appear in the live UI, worker routes, current onboarding, or current security assurance.
