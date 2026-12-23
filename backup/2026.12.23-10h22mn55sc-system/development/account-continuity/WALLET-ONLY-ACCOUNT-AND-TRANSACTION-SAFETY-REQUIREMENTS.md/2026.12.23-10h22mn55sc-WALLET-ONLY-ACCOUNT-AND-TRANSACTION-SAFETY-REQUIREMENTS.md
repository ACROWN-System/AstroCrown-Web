# Wallet-Only Account Identity and Transaction Safety Requirements

**Decision date:** 2026-11-28  
**Status:** OWNER-ACCEPTED ARCHITECTURE / STAGING IMPLEMENTATION IN QUALIFICATION  
**Scope:** AstroCrown account identity and ownership (human- or AI-operated), Genesis programme attachment, wallet consent, transaction authorization and future automation  
**Supersedes:** Passkey-first account authentication, passkey recovery keys, email/password account access, and the separate Genesis member sign-in model  
**Related requirements:** [User and Administrator Account Requirements](USER-AND-ADMIN-ACCOUNT-REQUIREMENTS.md), [Production-Parity Staging and Three-Pass Cleanup Requirements](PRODUCTION-PARITY-STAGING-AND-THREE-PASS-CLEANUP-REQUIREMENTS.md)

> **Current authority:** this is the governing AstroCrown account identity and transaction-safety design from 28 November 2026, as amended on 1 December 2026. Older passkey-first and independent Genesis account documentation is historical reference only. No ordinary-account passkey login, passkey recovery key, email/password fallback or separate Genesis account/login is to remain in the active product.
>
> **Owner amendment — 1 December 2026 (human- and AI-neutral ownership):** AstroCrown accounts are wallet-owned, not human-exclusive. A human, bot, AI agent or other authorised software system may independently own an account through its own designated primary wallet and the applicable cryptographic authentication ceremony. An AI agent may also operate another account through separately granted permissions without becoming that account's owner. Account ownership, delegated operation and transaction authority are distinct. This technical architecture does not itself establish a controller's legal identity, legal capacity or eligibility for a particular service; any feature-specific legal or eligibility requirement must be handled separately and must not be invented as a universal signup requirement.
>
> **Owner amendment — 1 December 2026:** AstroCrown accounts are permanent wallet-owned platform identities, not temporary or disposable staging accounts. Genesis profiles, verified addresses, Member status, qualifying-payment evidence, programme-wide purchase allowance events, floor-price purchases and ACROWN delivery records must remain bound to the same stable AstroCrown account ID and immutable primary wallet. The staging and production databases remain isolated, but a controlled, verified data-promotion process must preserve the same identity and records across the production transition; users must never be asked to register again or replace their primary wallet. Only synthetic qualification fixtures may be deleted during staging cleanup. See [Permanent AstroCrown Account and Genesis Data Continuity Requirements](PERMANENT-ACCOUNT-AND-GENESIS-DATA-CONTINUITY-REQUIREMENTS.md) for backup, promotion and acceptance requirements.

## 1. Core decision: one account, one primary identity wallet

Each ordinary AstroCrown account has one designated primary wallet address that identifies and controls it. The account owner/controller may be a human, bot, AI agent or other authorised software system; the wallet-based identity model does not assume that every account is human-controlled.

The primary wallet is simultaneously:
- the ordinary account's sign-in identity;
- the proof-of-control authority for account access;
- the recovery anchor;
- the wallet associated with the user's Genesis programme profile and entitlements.

There is no second Genesis account, Genesis login, Genesis recovery system or separate programme identity to manage. Genesis may retain separate programme tables and ledger records for financial/accounting purposes, but those records must be bound to the same AstroCrown account ID. Database separation is data/domain separation, not a second account or authentication authority.

An account ID is an internal stable identifier. It is not a separate authentication factor. A Genesis profile's `astro_account_id` binding must be unique: no Genesis profile can be bound to two AstroCrown accounts, and one AstroCrown account cannot accumulate multiple independent Genesis profiles.

A human or AI agent may create and operate its own account using its own designated primary wallet, subject to the same wallet-proof, disclosure and account-security requirements. An AI agent may instead be granted scoped operating authority over an existing account; that delegation does not transfer ownership or replace the account's primary wallet. **A bot is not categorically barred from being an account owner.** Conversely, ordinary sign-in or access to an account session does not grant an agent authority over another account's primary wallet or funds.

Keep account creation fast and neutral: do not add a human-versus-AI owner selector, bot configuration, delegation wizard or spending-authorisation screen to signup. Account creation remains wallet authentication plus the required disclosures and acknowledgements. It must not create Genesis enrolment, initiate a payment, or grant spending authority. An AI-owned account is not automatically eligible for Genesis membership or entitlements; that is determined separately under the Genesis Programme's own approved eligibility and enrolment rules.

## 2. Primary wallet selection and connection experience

The interface must not silently select an arbitrary injected wallet provider or the first address returned by a provider when the user has a choice.

1. Discover installed EVM wallet providers using EIP-6963 where supported.
2. Retain an EIP-1193 injected-provider fallback for older providers.
3. Present the detected wallet providers in a clear selector. The user selects which provider to use.
4. Request only the permission needed to expose the public account address. Do not request transaction, signing or token-approval permissions as part of wallet discovery.
5. If the selected provider exposes more than one account address, present an address selector and require the user to choose the address that will become the primary AstroCrown identity.
6. Re-check the selected address and chain immediately before signing. If the wallet changes while the challenge is open, abort and restart.
7. Do not infer the primary account from the default MetaMask account, provider brand name, extension order, stored UI preference or wallet balance.

The UI must make the normal account journey familiar and clear:
- Returning user: **Sign in with wallet**.
- New user prompt: **New to AstroCrown? Create an account**.
- Signup page: **Already have an account? Log in**.
- New account action: **Create account with wallet**.

The user must be able to change provider or address selection before signing. No connection or selection step may initiate a blockchain transaction.

## 3. Authentication ceremony: off-chain proof only

The current primary authentication implementation supports EVM externally owned accounts and EIP-191 `personal_sign`.

The server must:
- generate a fresh, short-lived, single-use challenge;
- bind the challenge to the exact website origin, selected address, chain identifier, nonce, expiry and request identifier;
- verify the signature server-side and recover the expected signer address;
- reject wrong-origin, stale, replayed, malformed, wrong-address and wrong-chain responses;
- issue the account session only after successful proof;
- create a new account only after both mandatory consent acknowledgements have passed server-side validation.

A wallet connection by itself is not authentication. The browser must not treat provider metadata or an address returned without signature proof as account ownership.

The signed message must clearly state that it is an off-chain account-authentication proof and does not authorize or submit a blockchain transaction, token approval, transfer, payment or spending permission. It must not require gas and must never be broadcast on-chain.

### Supported and unsupported boundaries

- Current ordinary primary identity sign-in: EVM externally owned account / EIP-191.
- A connected wallet contract account or EIP-1271 signature is not qualified by this staging implementation.
- TRON and Solana addresses may be supported as additional programme addresses using their own message-signature verification, but they do not become ordinary account sign-in identities unless a future architecture change is separately approved.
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

## 6. Separate Genesis Programme enrolment and optional additional addresses

AstroCrown account registration and Genesis Programme enrolment are distinct processes. The ordinary AstroCrown account is the permanent platform identity and wallet-ownership anchor. Creating an AstroCrown account does not create a Genesis profile, enrol the wallet in the programme or grant Genesis Member status. An account owner who chooses to participate must deliberately start the separate Genesis enrolment flow on the dedicated Genesis page and sign its fresh, domain-bound off-chain challenge with the same immutable primary wallet. The server creates or attaches the Genesis profile only after that proof is verified.

- The user's existing AstroCrown account remains the only account and authentication authority. Genesis enrolment does not create a second account, password, account-recovery path or independent owner identity.
- The Genesis profile, public display name, avatar, membership status, qualifying-payment records, programme allowance and entitlements are associated with the stable AstroCrown account ID only after the user explicitly enrols.
- The existing AstroCrown primary wallet remains the permanent account login and recovery authority. It is associated with the Genesis identity only after the explicit enrolment challenge is signed and verified.
- A Genesis profile is not created by ordinary account login, viewing the Genesis page, checking account status, querying name availability or opening a read-only profile endpoint.
- A secondary Ethereum, TRON or Solana public address is optional. It may be linked to the same enrolled Genesis profile for a specific payment or Solana delivery function only.
- Every additional address must independently prove control using a fresh, domain-bound off-chain message signature.
- A secondary address cannot sign in to AstroCrown, recover the account, rename the profile, change administrator permissions or independently claim Genesis membership.
- The same address cannot be linked twice or claimed by another AstroCrown account.
- Keep the programme database separate where needed for financial records and immutable public ledger evidence. Do not create a second identity authority or separate programme login.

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

Payment functionality remains disabled in the current staging environment. No qualifying Genesis payments, ACROWN floor-price purchases, transfer execution or automatic token issuance may be enabled by account authentication. This is the present staging activation boundary, not a decision to remove real-value Genesis payments from the product: the Genesis Programme is required to accept verified mainnet qualifying payments and later separate ACS floor-price purchases when the owner-approved activation gates pass. See the [Genesis payment and entitlement architecture](../supporter-programme/MAINNET-PAYMENT-AND-ENTITLEMENT-ARCHITECTURE.md) and [permanent account continuity requirements](PERMANENT-ACCOUNT-AND-GENESIS-DATA-CONTINUITY-REQUIREMENTS.md).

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

### Persistent permission register and long-duration grants (future capability)

When delegated permissions are implemented, AstroCrown must keep a durable, account-linked Permission and Delegation Register. The record must identify:
- the granting account and the exact grantor authority used;
- the grantee's stable identity (for example, wallet/public key plus an application or agent identifier, where available);
- the purpose and allowed actions;
- permitted assets, networks, contract methods, destinations and other relevant resource boundaries;
- per-action, per-transaction and cumulative limits where applicable;
- the start time, expiry time, review date and current status;
- the grant version, creation evidence, changes, revocation and execution/audit history;
- notification preferences and the last/next reminder or review event.

A grant must be enforced by the server and the relevant execution/contract layer, not merely displayed in the interface. Expiry and revocation must stop the permission at the authority-enforcement layer. A reminder is not a renewal, and no permission may be silently extended because a reminder was ignored, an agent remains active or a review date passes. Longer-lived grants must have an explicit expiry and a review schedule. Reminders should be spaced, configurable and informative rather than repeatedly interrupting normal activity; the owner and, where appropriate, the grantee should be able to see the active scope, remaining limits, review date and expiry.

The register must support both human and AI account owners and both human and AI grantees. An agent may grant permissions from an account it independently owns only through that account's authorised grant process. Do not assume that authority can be re-delegated: onward delegation must be separately and explicitly included in the grant. Never use unrestricted access to another owner's primary private key as a substitute for scoped delegation.

This is a future architecture requirement only. It does not activate automation, add signup steps or authorise any current staging transaction.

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
- governance roles, permissions and append-only audit records;
- when implemented, delegated-permission grants, grantee identifiers, scopes, limits, expiry/review dates, revocation state, versioned grant receipts and notification/audit metadata.

It must never store:
- wallet private keys;
- seed phrases, mnemonics or wallet recovery words;
- raw reusable signatures;
- raw session tokens;
- a passkey credential or passkey recovery key for ordinary account sign-in;
- password hashes for a retired email/password account path.

A public wallet address is pseudonymous, not anonymous; it may be associated with public blockchain activity. The UI and Privacy Policy must explain this fact.

Genesis programme records may reside in a dedicated programme database, but a unique `astro_account_id` binding connects each Genesis profile to exactly one AstroCrown account. The programme database is not a second account store.

## 12. Current staging qualification and permanent-record boundary

The public staging Worker is a separate pre-launch deployment, but an AstroCrown account created through the wallet-only account flow is intended to be a permanent platform identity, not a disposable test account. The selected primary wallet, stable account ID, consent receipts and Genesis binding must be preserved across deployments and the later production transition. The account and Genesis databases remain isolated from one another and from production at runtime; their records must be promoted through the controlled, integrity-checked process in [Permanent AstroCrown Account and Genesis Data Continuity Requirements](PERMANENT-ACCOUNT-AND-GENESIS-DATA-CONTINUITY-REQUIREMENTS.md).

Use disposable wallets/accounts only for explicitly synthetic qualification cases. An account owner creating the AstroCrown account intended for permanent use must use the wallet intended to remain its primary owner. Never ask that account owner to create a temporary account or imply that the identity will be discarded. Never use a valuable wallet for automated test cases or send real funds to the current staging service.

Genesis mainnet payment acceptance is not currently open. This is a temporary activation gate, not a permanent product limitation. When the Genesis Programme officially opens, eligible, independently verified mainnet USD₮ qualifying payments must be accepted and credited to the shared programme-wide purchase allowance under the final published multiplier rules. A later ACROWN floor-price purchase is a separate payment and must use the contemporaneous approved ACS floor quote. The current staging account-creation signature must never trigger either payment.

Required automated checks:
1. EIP-191 challenge includes exact origin, address, chain, nonce, expiry and request ID.
2. Signature recovery rejects a different address, malformed signature and stale/replayed challenge.
3. New account creation rejects missing or stale Terms/Privacy consent.
4. New account creation rejects missing or stale wallet-loss acknowledgement.
5. Both accepted versions and timestamps are persisted.
6. Account status exposes only wallet-first authentication, not a passkey/recovery path.
7. The retired passkey and recovery endpoints are absent.
8. Genesis profile lookup requires the existing AstroCrown account session.
9. A Genesis profile is uniquely linked to one AstroCrown account ID.
10. Optional additional-address link proves control independently and never creates another login.
11. Staging payment acceptance remains disabled until Genesis mainnet activation gates pass; no synthetic payment can create a real entitlement.
12. A wrong-origin request is rejected.
13. Repeated application deployments preserve existing account and Genesis database identities and rows.
14. Disposable fixture cleanup leaves permanent account, profile and ledger records unchanged.
15. The data-promotion/restore test preserves stable account IDs, primary-wallet ownership, Genesis bindings and append-only financial history.
16. Account identity and authentication do not assume the wallet controller is necessarily human.
17. An agent delegated to a different account cannot replace its primary wallet or obtain permissions outside the recorded grant.
18. Expired and revoked grants fail at the execution/authorization layer, even if a client or agent still holds an old session.
19. Long-duration grants produce the configured review/expiry reminders, and reminder delivery never renews or widens the grant.

Required real-browser qualification:
1. Choose a provider when multiple wallet providers are installed.
2. Choose a specific address when the selected provider returns more than one.
3. Verify that the browser does not silently select MetaMask or the first account.
4. Attempt signup with neither checkbox: it must be blocked.
5. Check only one consent: signup must remain blocked.
6. Verify the permanent-owner warning, both independent acknowledgements and wallet selection appear together on one signup screen; read-only provider discovery may begin while the disclosures are reviewed, but public-address access requires explicit wallet selection.
7. Verify the wallet request is an off-chain message signature, not a transaction or token approval.
8. Complete account creation, repeat sign-in with the same wallet, sign out, and reject a different wallet.
9. Verify Genesis profile and entitlements resolve under the same account.
10. Optionally link another supported address and verify it cannot sign in or replace the primary wallet.
11. Verify that signup does not ask the owner to classify the account as human- or AI-operated or configure delegation.
12. When AI-owned account flows are exposed, verify that an AI agent can independently create and authenticate its own account using its own supported primary wallet. Evaluate any feature-specific eligibility separately from the cryptographic ownership proof.

A successful deployment smoke test is not equivalent to completion of real-browser qualification, backup/restore qualification or production data-promotion qualification. Mainnet payment acceptance and automatic issuance remain disabled until their own treasury, RPC/finality, programme-rule, ACS, inventory, custody, legal, security and operational gates pass.

## 13. Superseded implementations

The following are retired and must not be restored as ordinary account fallback or recovery:
- WebAuthn passkey registration and passkey-only account sign-in;
- passkey-specific security management as ordinary account access;
- one-time passkey recovery keys and replacement-passkey recovery;
- email/password account creation, login, verification and reset;
- a separate Genesis wallet identity login/session;
- temporary local authentication server and HTTPS tunnel as an alternate account runtime.

Historical specifications and audit records may be retained for traceability, but must be labelled historical and must not appear in the live UI, worker routes, current onboarding, or current security assurance.
