# AstroCrown Account and Wallet Entry UX Specification

**Status:** Approved product/UX direction for implementation; implementation and qualification remain in progress.  
**Decision date:** 2 December 2026  
**Scope:** Staging website header, account entry, independent wallet connection, agreement presentation and consent evidence.

This document is the consolidated source of truth for the agreed Account and Wallet entry experience. Where older prototype text, open pull requests or historical audit records conflict with this specification, preserve the security requirements and use this current specification for the new UX. Historical audit records remain historical and must not be silently rewritten.

## 1. Two independent header entry points

Keep two distinct controls at the right side of the homepage header:

- **Account** is immediately to the left of **Wallet**.
- **Wallet** stays closest to the right edge of the header.

The controls have different purposes and must not be merged.

### Account button states

- Signed out: compact rectangular **Account** button. The label must fit; it must not be forced into a 44 × 44 square.
- Signed in: a round/compact account-avatar control with a visible menu/burger affordance.
- The authenticated account control opens an accessible account menu. Hover may reveal it on desktop, but click, keyboard and touch must also work.
- The menu provides at least **Account Profile** and **Sign out**.
- The Account control must not be labelled Log In or Sign Up.

### Wallet button

- Remains visible whether or not an AstroCrown account exists or is authenticated.
- Opens the independent wallet-connection experience for ordinary visitors.
- An already-authorized administrator step-up may continue to use the existing, separate administrator wallet-proof path. The ordinary Wallet dialog must not grant administrator privileges or replace administrator authorization.

## 2. One unified Account dialog

The signed-out Account button opens one dialog titled **Wallet account**.

- There are no separate Log In / Sign Up tabs.
- There is no second “Create an account” link.
- The system determines whether the selected wallet is already the permanent owner of an account after the required proof.
- Returning users authenticate with the exact original owner wallet.
- A new wallet must not create an account merely because it was connected or exposed an address.
- New-account creation must retain the permanent-owner warning, its independent acknowledgement, and an explicit final account-creation action.
- A new user sees the owner warning and acknowledgement only when the system has determined that the verified wallet has no existing AstroCrown account.
- A returning user is not asked to acknowledge the new-account-only wallet-loss warning again.

The Account dialog displays this exact short agreement wording:

> I agree to the **Terms & Conditions** and acknowledge the **Privacy Policy**.

Both document names are clickable, visually distinguished, and underlined. Beneath the checkbox display separate last-update lines:

- Terms & Conditions · Last updated: DD/MM/YY
- Privacy Policy · Last updated: DD/MM/YY

The checkbox starts unchecked whenever a new Account connection flow begins. A user must check it before the interface requests wallet address access or a signature. Clicking a wallet first displays a red, in-dialog warning explaining that agreement is required.

The Account dialog's Terms & Conditions link opens the account-specific Terms document. Those Account Terms incorporate the applicable Wallet Connection Terms. The visible checkbox wording remains generic; do not add verbose explanations or references to other programmes.

### Account outcomes

- Existing owner wallet: after successful fresh off-chain authentication, show a confirmation dialog reading **Welcome back!** or **Welcome back, [available account display name]**, with an **OK** button. OK returns the user to the homepage while retaining the valid account session.
- New owner wallet: after the owner warning has been acknowledged and the explicit creation step succeeds, show **Account created successfully** with an **OK** button. OK opens the Account Profile.
- Do not invent a display name. If no approved user-facing name is available, use **Welcome back!** without a placeholder.
- A successful account creation or login must be confirmed by the Worker before the success dialog is shown.

## 3. Independent Wallet dialog

The Wallet header button opens the independent wallet-management dialog titled **Connect your wallet**. It is available without creating, signing into, or linking an AstroCrown account.

Its visible structure is:

1. **Connected wallets** — wallets already connected in the current browser session, shown first. The user can select which connected wallet to use for a compatible operation.
2. **Add wallet** — an expandable section that detects and offers supported browser wallet connections.

The Wallet dialog displays the same short visible agreement wording as the Account dialog:

> I agree to the **Terms & Conditions** and acknowledge the **Privacy Policy**.

The document names are clickable, underlined links. Beneath them show the actual last-update dates for the Wallet Connection Terms and Privacy Policy, using DD/MM/YY format.

The Wallet dialog's Terms & Conditions link opens the Wallet Connection Terms document. This is a separate agreement scope from Account Terms even though the visible text is intentionally identical and the dialog context makes the applicable terms clear.

- The Wallet checkbox begins unchecked whenever a new Wallet connection flow begins.
- No wallet address request is sent until the checkbox is checked.
- Each successful wallet connection/addition records the Wallet agreement and Privacy Policy versions and acceptance timestamp.
- Wallet connections are not account links. Connecting a wallet through this dialog must not create an AstroCrown account, establish an account session, link the wallet to an existing account, change account ownership or grant permissions.
- The connected-wallet selection state is for compatible operations only. A later operation must still obtain its own required authorization.
- Session connection state must be appropriately scoped to the browser session. Do not persist private provider objects, signatures, secret material or wallet credentials.
- Display only provider integrations that are actually supported by the implementation; do not imply that a catalogue entry is operational merely because its logo is shown.

### Unsupported wallet boundaries

Bitcoin Core is a desktop/full-node application, not a normal browser-injected wallet provider. Do not expose Bitcoin Core RPC credentials, enable unauthenticated RPC, or introduce a relay service just to make the example work. A safe, separately qualified connector would be required before Bitcoin Core can be offered as a connected browser wallet. Until then, explain that direct Bitcoin Core connection is not supported and offer only qualified browser wallet adapters.

## 4. Agreement scope and consent records

The two visible checkboxes have the same wording but different context-specific document scope:

- Wallet dialog: Wallet Connection Terms + Privacy Policy.
- Account dialog: Account Terms & Conditions (which incorporate the Wallet Connection Terms) + Privacy Policy.

The Account Terms incorporate wallet-connection requirements because account access necessarily uses a wallet. Wallet-only access does not require an AstroCrown account, so Wallet Connection Terms do not incorporate Account Terms.

Record each accepted document's exact version and UTC timestamp on the server:

- Wallet-only connection: wallet-terms version, privacy-policy version, connection context, and a pseudonymous wallet identity digest.
- Account sign-in/creation: account-terms version, incorporated wallet-terms version, privacy-policy version, account identity, wallet identity digest, connection context, and timestamp.
- Each fresh account sign-in must create a new consent record even if the documents have not changed.
- Do not treat a previous account acceptance as permission to skip the checkbox on the next account connection.
- The Privacy Policy remains a separate accessible document. The interface may use one checkbox to keep the flow simple, provided the wording and documents accurately distinguish agreement to Terms from acknowledgement of privacy information.

The user-facing document date must come from the current document revision, not an unrelated UI deployment date or an invented placeholder.

## 5. Account and wallet security boundaries

- Account registration creates only an AstroCrown account and does not automatically enrol the owner in any separate programme.
- Account creation does not automatically create membership, entitlements or payment obligations under any separate programme.
- The immutable primary owner wallet remains the only ordinary account sign-in and recovery authority.
- Additional wallets linked through the Account Profile remain explicitly linked, purpose-scoped and separately authorized. They cannot sign in as, replace or recover the primary owner wallet.
- Wallet-only connections are not linked wallets and must not be presented as account-linked wallets.
- Wallet connection is address access only. It does not itself require a signature.
- Account sign-in and creation use the existing qualified chain-specific, short-lived off-chain proof adapters.
- Account proof signatures must not authorize transactions, gas, token approvals, transfers, payments or spending.
- Every transaction, approval, transfer or automated operation requires its own operation-specific authorization and clear transaction details.
- Do not request seed phrases, private keys, wallet passwords or recovery material.
- Preserve existing staging notices, consent security, server-side origin checks, rate limits, account-owner immutability, separation from programme-specific enrolment flows and the current multi-family primary-wallet verification boundaries.

## 6. Implementation and qualification rules

- Build from current `main`, not from stale feature branches.
- Inspect open pull requests that overlap the target files before implementing. PR #244 is a stale, still-open single-screen signup proposal; reuse only compatible ideas and do not merge it blindly.
- Keep all code changes on a new branch and submit a pull request. Do not edit `main` directly.
- Keep the staging build allowlist in sync when adding new static assets or legal documents.
- Make the header, Account dialog and Wallet dialog part of one coherent visual system with responsive desktop/mobile layouts, keyboard access, focus management and reduced-motion support.
- Update browser and Worker tests for agreement gates, version validation, per-connection consent records, new/existing owner paths, independent wallet-only connections, session selection and no transaction authorization.
- Preserve historical audit records. Append new findings and qualification evidence rather than rewriting history.
- A local render, local Worker with remote D1, deployed staging Worker, live browser extension, hardware wallet and production test are different qualification levels. Report each accurately.
- Do not deploy or migrate shared D1/Cloudflare resources as part of an ordinary pull request. Use the existing explicitly authorized manual staging workflow and isolated qualification databases; do not change billing or request broader permissions.


## 7. Owner-confirmed follow-up requirements — concurrent wallets and independent workspaces

**Recorded:** 5 December 2026  
**Status:** Product requirements confirmed; detailed technical design and qualification remain outstanding.

These requirements extend the current Wallet and Account entry UX. They do not authorize a change to the account ownership model or select a particular desktop technology.

### 7.1 Multiple connected wallets and visible assignment

- A user must be able to retain more than one wallet connection at the same time rather than having each new connection silently replace the previous one.
- The connected-wallet list must visibly identify each wallet's provider, public address, network and assignment.
- Keep these assignments distinct: **Primary owner** (immutable account identity), **Additional linked** (purpose-scoped account link, never an alternate owner/login), **Wallet-only** (independent connection, not an account link), and **Selected for operation** (temporary operation-specific selection).
- Selecting a wallet for one operation must not silently alter its permanent assignment or disconnect another wallet.
- A provider's actual account/network state must be rechecked before signing or transacting. If another window or the wallet extension changes the exposed account or network, abort the affected operation rather than silently substituting a different address.
- Do not claim simultaneous provider-level access where a wallet extension exposes only one selected account or otherwise cannot support the requested behavior; detect and explain that limitation.

### 7.2 Reuse an already-connected wallet for account sign-in

- The Account dialog must be able to present an already-connected and still-authorized wallet as a sign-in choice.
- If the provider still exposes the exact selected address and expected network, do not request the same connection permission again unnecessarily.
- Reusing a connection does **not** authenticate the account. Account sign-in and account creation still require a fresh, short-lived, origin- and chain-bound off-chain proof.
- The server determines whether the selected wallet is the immutable primary owner of an existing account. An existing owner signs in to that account; a wallet that does not own an account may enter the separately consented new-account flow.
- A wallet already linked as an additional account wallet cannot become an alternative login or replace the primary owner. A wallet-only connection does not automatically create or access an account.

### 7.3 Independent account workspaces in separate desktop windows

- Separate desktop windows are the primary multi-account workflow; multiple tabs may also be supported, but tabs alone do not satisfy the professional use case.
- Each window must be able to hold a distinct AstroCrown account/workspace context, including its own authenticated account, displayed owner wallet, wallet assignments, operation selection and relevant UI state.
- Opening a new workspace/window must not copy or inherit the source window's authenticated account context. It must permit the user to sign in to another existing account or create a new account with a different, unassigned primary owner wallet.
- Signing in, signing out, refreshing, changing account or selecting an operation wallet in one window must not silently change or terminate another window's account session.
- The same wallet owner must not be registered as multiple independent primary accounts merely because several windows are open; the server's wallet-to-account identity mapping remains authoritative.
- Browser windows under the same profile share origin cookies and may share wallet-extension state. A per-window identifier or client-side storage value alone is not sufficient session isolation. The server-side workspace/session design must be explicitly evaluated, and every request must be bound to the correct authenticated workspace.
- A dedicated installable/app-like workspace experience is a product candidate. PWA, browser site-as-app and native desktop options must be compared before selecting an implementation; no paid hosting or desktop framework is pre-approved.

### 7.4 Independent wallet and account workspace qualification

A future browser qualification must use at least three separate desktop windows with three distinct synthetic primary-owner accounts. It must verify independent sign-in, account display, wallet assignment, refresh, account switching, logout and cross-window isolation. It must also test reuse of an already-authorized wallet without a duplicate permission prompt, fresh authentication signatures, extension account/network changes, and rejection of an additional linked wallet as an account login.

The current implementation and browser qualification must be inspected against these requirements before any new session mechanism is added. This section records required behavior; it is not evidence that concurrent multi-window authentication or simultaneous wallet-provider operation is already implemented or qualified.
