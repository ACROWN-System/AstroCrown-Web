# AstroCrown Account and Wallet Entry UX Specification

**Status:** Approved product/UX direction for implementation; implementation and qualification remain in progress.  
**Decision date:** 2 December 2026  
**Scope:** Staging website header, account entry, independent wallet connection, agreement presentation and consent evidence.

This document is the consolidated source of truth for the agreed Account and Wallet entry experience. Where older prototype text, open pull requests or historical audit records conflict with this specification, preserve the security requirements and use this current specification for the new UX. Historical audit records remain historical and must not be silently rewritten.

## 1. Reusable Account control and independent Wallet entry

Each major product area may retain its own header design, navigation, composition and visual identity. AstroCrown Network and AstroCrown Market Discovery must not be forced into one identical header. Reuse the exact same Account control in both product headers so the two areas feel connected without losing their distinct identities. Where both controls are shown, keep Account immediately to the left of Wallet:

- **Account** is immediately to the left of **Wallet**.
- **Wallet** stays closest to the right edge of the header.

The controls have different purposes and must not be merged.

### Account button states

- Signed out: compact rectangular **Account** button. The label must fit; it must not be forced into a 44 × 44 square.
- Signed in: a round/compact account-avatar control with a visible menu/burger affordance.
- The authenticated account control opens an accessible account menu. Hover may reveal it on desktop, but click, keyboard and touch must also work.
- Keep each product area's own header consistent and usable across its pages, while allowing its navigation and visual presentation to differ from the other product area's header. Each header may use an appropriate sticky/persistent layout that does not obscure content, dialogs, keyboard focus or mobile safe areas. Do not impose one shared full-header design across Network and Market Discovery.
- Provide two direct public homepages: **AstroCrown — Market Discovery** (the existing homepage) and **AstroCrown — Network** (the multimedia and community homepage). Visitors may arrive directly at either; neither is a gated subsection of the other.
- Both homepages reuse the exact same **Account** control, including its signed-out button, signed-in avatar state, unified Account dialog, wallet onboarding flow and authenticated menu. The rest of each header remains product-specific. The Wallet control remains independent; its presence or styling need not make the two headers identical. After successful authentication, return the member to the validated internal page from which they opened Account.
- When signed in, the Account control becomes the same avatar-based menu wherever it is used throughout AstroCrown. Its first two product destinations, always shown in this order, are:
  1. **AstroCrown Network** — opens the Network homepage.
  2. **AstroCrown Market Discovery** — opens the existing Market Discovery homepage.
- After those product destinations, keep personal account controls in a separate group:
  1. **My Profile** — opens the member's own profile and identity presence within AstroCrown Network. Owner access does not depend on whether the public presentation has been published.
  2. **Dashboard** — opens the private User Dashboard.
  3. **Settings** — opens the central account Settings area directly from the current page.
- Place **Sign out** at the bottom of the menu in its own visually separated section.
- Public-profile publication remains a separate visibility decision. Saving profile settings or accessing My Profile does not publish a public profile.
- Public-profile editing, preview and publication controls remain in central **Settings**; My Profile is a member-facing Network destination, not a duplicate settings store.
- The Account control must not be labelled Log In or Sign Up.

### Shared Profile & identity settings

Inside the central **Account menu → Settings → Profile & identity** area, provide one canonical set of owner-managed presentation attributes, including the public handle (for example, `@name`), display name and avatar, with optional biography and self-described profile representation. The same selected values may be reused in the private Dashboard, published public profile, community interactions and eligible transaction-counterparty views. They are not separate copies and are not automatically public.

The owner should be able to choose a built-in avatar and, once a storage and validation approach is qualified, upload and customize an image. The implementation must not introduce a paid dependency or unsafe external-image workaround. Until safe storage is qualified within the existing free-tier constraints, built-in avatar choices remain available.

Visibility is context-specific. A field may be owner-only, public-profile, authenticated-community, transaction-counterparty or restricted-service data. Saving a profile value does not publish it or authorize every context to display it. A P2P or other two-party financial flow must separately identify the exact information it will show to the counterparty, why it is needed and when it becomes visible. Transaction-specific disclosure is not transaction authorization.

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

- Existing owner wallet: after successful fresh off-chain authentication, show a confirmation dialog reading **Welcome back!** or **Welcome back, [available account display name]**, with an **OK** button. OK returns the user to the validated internal page that initiated Account access (for example, the Network or Market Discovery homepage) while retaining the valid account session.
- New owner wallet: after the owner warning has been acknowledged and the explicit creation step succeeds, show **Account created successfully** with an **OK** button. OK returns the user to the validated internal page that initiated Account access (for example, the Network or Market Discovery homepage). The private User Dashboard remains available from the authenticated Account menu.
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
- Additional wallets linked through the private Dashboard remain explicitly linked, purpose-scoped and separately authorized. They cannot sign in as, replace or recover the primary owner wallet.
- Shared Profile Settings are presentation attributes, not account identifiers or authenticators. They must not change the immutable primary-wallet ownership/sign-in model.
- A display name, handle or avatar may be reused in a P2P or other two-party interaction only under that interaction's explicit counterparty-disclosure rules; generic account assent or public-profile publication is not blanket disclosure consent.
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
- Keep the same reusable Account control and Account menu available in each relevant first-party product header, with the Settings destination reachable while signed in. Each product area may retain its own header design. Make the Account control/dialog and independent Wallet dialog accessible, responsive and coherent with the header in which each appears, with keyboard access, focus management and reduced-motion support.
- Update browser and Worker tests for agreement gates, version validation, per-connection consent records, new/existing owner paths, independent wallet-only connections, session selection and no transaction authorization.
- Preserve historical audit records. Append new findings and qualification evidence rather than rewriting history.
- A local render, local Worker with remote D1, deployed staging Worker, live browser extension, hardware wallet and production test are different qualification levels. Report each accurately.
- Do not deploy or migrate shared D1/Cloudflare resources as part of an ordinary pull request. Use the existing explicitly authorized manual staging workflow and isolated qualification databases; do not change billing or request broader permissions.
