# Shared Profile Settings and Contextual Disclosure

**Status:** DEVELOPMENT DESIGN BASELINE — NOT IMPLEMENTED  
**Decision context:** Owner direction, 14 December 2026  
**Base revision:** `790d4144486d1e594e6f2a4556ae777de3af09de`  
**Scope:** Establish one user-controlled profile-settings layer that can supply selected identity elements to private, public and transaction-counterparty experiences under separate disclosure rules.

This document defines the next account-structuring phase before Genesis. It complements the [Account and Wallet Entry UX Specification](ACCOUNT-AND-WALLET-ENTRY-UX-SPECIFICATION.md). Existing wallet ownership, authentication, consent and administrator authorization rules remain in force. This document does not authorize Genesis activation, payment functionality, production deployment or public profile publication.

## 1. Product structure

AstroCrown must distinguish three related but non-interchangeable layers.

### 1.1 AstroCrown Account — ownership and authentication

The account is the security and ownership anchor. It contains the immutable primary owner-wallet relationship, internal account identifier, authenticated session state and other account records.

- The primary owner wallet remains immutable and is the sole ordinary account sign-in authority.
- A public profile, handle, display name, avatar or other presentation attribute is never an alternative authenticator.
- A public profile cannot own, recover, replace, transfer or administer an AstroCrown account.
- Wallet-only connection remains separate from account sign-in and does not create an account or publish profile information.

### 1.2 User Dashboard — authenticated private workspace

The User Dashboard is the private workspace available to every authenticated account, including accounts that also hold administrative roles.

It is where an owner manages account and wallet settings, private activity, preferences and access to enabled AstroCrown services. The Dashboard includes a **Settings** area. Profile and identity settings belong inside that Settings area rather than being maintained as a duplicate, separate public-profile record.

The Dashboard must not be publicly accessible. A valid account session is required, and every sensitive operation remains subject to server-side authorization. Administrators continue to have the same ordinary User Dashboard as other members; the separate Administrator Dashboard remains separately gated.

### 1.3 Shared Profile Settings — one set of owner-managed identity attributes

Profile Settings is the authoritative place where the owner manages selected presentation identity attributes. The same approved attribute may be reused in more than one AstroCrown interface, avoiding inconsistent duplicate identities.

The initial shared attributes may include:

- **Public handle** (for example, `@name`): a user-selected unique handle, subject to normalization and reserved-name rules.
- **Display name:** the name shown in the relevant interaction. It may be a pseudonym.
- **Avatar:** the owner's selected profile image, which may be displayed in the Dashboard, public profile, community interactions and transaction-counterparty interfaces where the relevant disclosure rules allow it.
- **Short biography:** optional text for the public profile or other contexts where the owner has explicitly chosen to disclose it.
- **Profile representation:** optional self-description such as person, organization, bot or AI agent. This is not independent verification.

The owner should not need to maintain one handle, display name and avatar for the public page and another unrelated copy for ordinary interactions. A shared value can be reused while its visibility remains context-controlled.

The handle, display name and avatar do not become public merely because they are stored in Profile Settings. Saving a value is distinct from publishing it.

## 2. Two public homepages, distinct headers and one shared Account control

AstroCrown has two direct public entry points:

- **AstroCrown — Market Discovery:** the existing Market Discovery homepage.
- **AstroCrown — Network:** the dedicated multimedia and community homepage.

Visitors may arrive directly at either homepage. Neither homepage is a login prerequisite for the other, and the Network must not be hidden behind Market Discovery. Both are first-party parts of the same AstroCrown website and ecosystem.

Each product area retains its own header design, navigation, composition and visual identity. Do not force AstroCrown Network and AstroCrown Market Discovery into one identical header or make them look like the same product surface. The unifying element is the **same reusable Account control**: both homepage headers show the identical signed-out Account button and, after authentication, the identical avatar-based Account menu with the same behavior and destinations. Its placement may fit each area's header layout, but its identity, visual treatment, state and interaction remain consistent. The separate Wallet control retains its own independent purpose wherever that control is presented; sharing the Account control does not require every product header to have an identical Wallet control or identical header layout. Each area's own header should remain consistent across its pages and usable while scrolling without obscuring content, dialogs, keyboard focus or mobile safe areas.

### Shared Account control and product destinations

- Signed out: show the existing compact rectangular **Account** button on both homepages. Clicking it opens the same unified Account dialog and existing wallet-based onboarding flow. Do not introduce a Network-only account, social-only registration, or different authentication system.
- Signed in: the same control becomes the compact account-avatar/menu control on both homepages and throughout first-party AstroCrown routes.
- The authenticated Account menu begins with these two product destinations, in this exact order:
  1. **AstroCrown Network** — opens the Network homepage.
  2. **AstroCrown Market Discovery** — opens the existing Market Discovery homepage.
- These two destinations are product navigation, not profile-publication links. They are always available to an authenticated member and remain in the first and second positions regardless of which homepage is currently open.
- After the two product destinations, keep personal account controls in a distinct group:
  1. **My Profile** — opens the member's own profile and identity presence within AstroCrown Network. The owner's ability to access and manage their own profile must not depend on whether its public presentation is published. Public visibility remains governed separately by the publication lifecycle in Section 4.
  2. **Dashboard** — opens the authenticated private User Dashboard.
  3. **Settings** — opens central account Settings directly from the current page. Users must not have to return to the Dashboard or a profile page to reach account settings.
- Place **Sign out** at the bottom of the menu in its own visually separated section, apart from product navigation and personal account destinations.
- Profile & identity settings, privacy and contextual disclosure preferences remain in central **Settings**. My Profile is a member-facing Network destination, not a duplicate settings store.
- The separate **Wallet** header button retains its independent wallet-connection purpose. It must not be conflated with Account registration or sign-in.

### Context-preserving account authentication

The same Account dialog and wallet-owner authentication flow must operate from both public homepages. After a successful login or account creation, return the member to the internal AstroCrown page from which they opened Account, preserving whether they arrived through Network or Market Discovery. Do not always force Network users to Market Discovery or force Market Discovery users into the private Dashboard. Dashboard remains directly accessible from the authenticated Account menu.

Preserve only validated internal first-party return destinations. Do not accept arbitrary external redirect URLs or allow a client-supplied return target to bypass route authorization. If the initiating route is no longer valid, use the established safe homepage fallback.

The current authenticated route `#account` renders the private User Dashboard. Its existing **Profile & avatar** card is a private account-interface setting, not a public profile. The existing primary-wallet details are private account information and must remain protected. Move canonical owner-managed profile attributes into central Settings rather than expanding the Dashboard into a large settings catalogue.

The public page is a presentation of selected Profile Settings values, not a second profile database with independently diverging copies of those values. It can later display public posts, contributions and other separately approved information. It is a presentation surface; profile editing and disclosure choices remain accessible through the Account menu available in the current product area's header → Settings.

The separate Administrator Dashboard and its server-enforced role and wallet step-up remain unchanged.

## 3. Contextual disclosure model

AstroCrown must not reduce visibility to a binary choice between **public** and **private**. A field may be private during ordinary browsing but legitimately disclosed to a specific counterparty for a defined transaction or service.

Each attribute must have a defined disclosure purpose and permitted contexts. At minimum, design for these distinct contexts:

1. **Owner-only:** visible only to the authenticated owner inside private settings or dashboard surfaces.
2. **Public profile:** visible to anyone only when the profile is published and that field is explicitly included.
3. **Authenticated community:** visible to signed-in members in a defined community interaction, subject to that community's visibility.
4. **Transaction counterparty:** disclosed only to the other participant(s) in a specific active financial interaction when needed for that interaction.
5. **Restricted service processing:** available only to the AstroCrown service component that requires the data to perform a defined operation; it is not thereby public or visible to the counterparty.

These are disclosure contexts, not five duplicate profile records. A single display name or avatar may be used in multiple contexts, but the permission to show it must be evaluated for each context.

### 3.1 P2P and other two-party financial interactions

For an AstroCrown P2P transaction, the parties may need to see selected information about each other to identify the counterparty, coordinate the transaction, assess relevant transaction history or complete the agreed exchange.

The transaction interface may therefore display selected Profile Settings values, such as a handle, display name or avatar, and may disclose additional transaction-specific information where the transaction design genuinely requires it.

The applicable information must be determined per transaction type. Do not assume that every P2P transaction requires the same data. Possible categories for later evaluation include:

- counterparty display identity, such as handle, display name and avatar;
- a transaction-specific settlement or receiving address, where the approved flow requires it;
- delivery, contact or settlement details, where they are genuinely necessary for the selected transaction;
- narrowly scoped transaction history, completion record or reputation indicators, where verified and relevant.

The immutable primary owner wallet address, linked-wallet list, unrelated balances, holdings, private account activity, legal identity and contact details must not be disclosed merely because a user enters a P2P flow. A separate, documented purpose and authorization are required for each such disclosure. A transaction-specific payment or settlement destination must not be silently substituted with the primary owner-wallet identity.

Before the user commits to a transaction or reaches the point at which information is shared, the interface must explain:

- the exact information that will be disclosed;
- which counterparty or parties will receive it;
- the purpose of each disclosure;
- when it becomes visible and for how long the service will retain it, where known;
- which details are required for the selected transaction and which are optional.

Where a particular disclosure is a condition of participating in a specific P2P transaction, communicate that before the user commits. The user may decline that transaction without losing access to their ordinary AstroCrown account or unrelated services.

Do not use general Account Terms acceptance, profile publication or a broad privacy acknowledgement as blanket permission to disclose every profile field in every future transaction.

Information already shown to a counterparty cannot reliably be made unknown again. The interface must not promise that unpublishing a profile or revoking a future disclosure setting can erase information already received or copied by another participant. Any retention, dispute-evidence and record-access rules must be defined for the applicable transaction service.

### 3.2 Disclosure preferences and transaction authorization

Profile Settings should make it understandable where shared attributes may appear. For fields that are optional to disclose, owners should be able to configure the relevant contexts separately.

A user's general preference must not override an essential transaction disclosure requirement that has been clearly stated for a particular transaction type. Conversely, a transaction must not obtain more disclosure merely because the user has enabled a different public or community context.

The exact disclosure set for an individual transaction must be determined by its server-enforced workflow and presented to the user. The owner must not be able to change the counterparty or disclosure recipient by manipulating client-supplied account identifiers.

Disclosure of information is not transaction authorization. Revealing a display name, avatar, wallet address or settlement detail does not authorize a transfer, token approval, payment, escrow release or other asset-moving operation. Each such operation requires its own existing, explicit authorization.

## 4. Public profile publication lifecycle

A public profile is optional and must be unpublished by default.

1. **No published profile** — the default state for every existing and newly created account.
2. **Draft / unpublished** — the owner may fill out Profile Settings and preview a proposed public page without making it public.
3. **Published** — the owner reviews the actual public fields and explicitly confirms publication.
4. **Unpublished** — the owner withdraws public visibility. The public route no longer returns the profile as a public page.

The owner must be able to preview the exact public presentation. Publication confirmation must identify which Profile Settings fields and other content will be visible publicly. Saving a handle, display name or avatar must not itself publish the profile.

Unpublishing must not remove the user's access to the private Dashboard or to separate, appropriately authorized transaction interactions. It must not be treated as account deletion or as a request to erase unrelated account records.

Account creation, account sign-in, wallet connection and ordinary Dashboard use must never trigger profile publication. No public post, profile update, follower notification or external share should be generated automatically.

## 5. Avatar and image customization

The intended Profile Settings experience should allow the owner to choose a built-in avatar or customize it with an image they provide. The selected avatar may be reused in private and public interface contexts, including a P2P counterparty view, where the corresponding disclosure rule permits display.

An image upload capability must not be simulated by a browser-only image that disappears across devices, or by exposing an arbitrary external image URL as if AstroCrown had securely stored and validated the image.

Before enabling uploads, qualify a storage and processing approach that:

- remains compatible with the project's zero-paid-upgrade constraint;
- uses a controlled file-size and dimension limit;
- accepts only explicitly supported image formats;
- rejects active content and unsafe or malformed files;
- normalizes or re-encodes images and removes unnecessary metadata such as EXIF location data;
- prevents uploaded files from being interpreted as executable content;
- supports replacing or removing an avatar;
- provides a defined access, caching and deletion policy;
- does not expose private storage paths or unrelated account data.

The first code slice may offer built-in choices until an upload/storage approach is proven within the current free-tier constraints. The product requirement for owner-customizable images should remain recorded; do not introduce a paid media service or an unsafe permanent workaround to make it appear complete.

## 6. Data and API boundary

Profile attributes, public publication state and contextual disclosure rules must be logically separated from account authentication and wallet ownership records. A first implementation may use the existing account D1 database, but should use separate profile/disclosure storage associated with the owning account. A new database or separate service is not required merely for organizational neatness.

Required controls:

- Public reads return an explicit allowlist of fields for published profiles only. Never serialize an account row, account-status response or Dashboard object as a public-profile response.
- Public lookup returns no profile for a missing, unpublished or non-public profile. It must not disclose whether a corresponding private account exists.
- Profile creation and mutation require a valid authenticated session and server-side ownership checks. The client cannot assign a different owner account ID.
- Only the authenticated owner may edit their Profile Settings, publication state and optional disclosure preferences through the ordinary user flow. Administrator status does not silently grant permission to impersonate a profile owner or alter their settings.
- Transaction-counterparty views return a separate, context-specific allowlist based on the server's active transaction state and recipient identity. They must not reuse the public profile endpoint as a shortcut to expose information.
- Every disclosure field is validated and purpose-bound server-side. A client flag such as `isPublic`, a local-storage value or an arbitrary account ID cannot grant access.
- Render user text as text, not executable HTML. Uploaded media remains blocked until the upload and storage requirements in Section 5 are qualified.
- Public and counterparty responses must never expose authentication challenges, session tokens, internal account identifiers, secrets, wallet permissions or unrelated private metadata.
- Publication, unpublication and sensitive disclosure events must be auditable. Audit records must identify the purpose and recipient context without unnecessarily copying sensitive values into logs.
- Updating settings or publishing a profile must not request a blockchain transaction, token approval or spending authorization. A wallet signature is not a publication control.

Whether the initial implementation uses one profile table and a small disclosure-policy table or a simpler equivalent should be decided from the minimum schema that satisfies these boundaries. Do not create speculative generalized policy machinery before a real use case requires it.

## 7. Identity, verification and financial information

A profile is an owner-controlled presentation, not evidence that every statement on it is true.

- A self-described name, role, organization, bot identity or AI-agent identity must not be labelled verified without a defined verification process and supporting evidence.
- A verified wallet-control indicator, if introduced later, must state exactly what it proves. It must not imply legal identity, beneficial ownership, investment authority or account ownership beyond that verified scope.
- Reputation or transaction-history information shown to a counterparty must be tied to verifiable platform records and a defined calculation method. It must not be a user-entered claim presented as verified performance.
- Future strategy-provider profiles and performance information must use a distinct verified-data layer. Profit, losses, drawdowns, volatility, execution quality, fees, methodology, observation period and data provenance must remain distinguishable.
- No strategy or financial-performance ranking is part of the initial profile-settings implementation. No profile ranking may be presented as an investment recommendation or guarantee.

## 8. Relationship to the first-party Community network

AstroCrown's first-party community network remains the intended home for public posts, specialist communities and discussions. It must reuse the existing AstroCrown account identity rather than create a social-only login.

The open draft [Community Network Foundation pull request #194](https://github.com/ACROWN-System/AstroCrown-Web/pull/194) contains community API and UI work but explicitly lists member profiles/search and media as remaining work. It also predates the current wallet-first account baseline and overlaps the account UI and Worker entry points. It must be reviewed and reconciled against current `main` before merge; this document does not authorize merging or deploying it.

The shared Profile Settings values should become the common identity source for community author attribution where their context-specific rules permit. Community membership, posting, messaging, media, moderation and appeals remain separate capabilities.

## 9. Genesis relationship

Genesis remains a programme profile and entitlement set attached to the existing AstroCrown account. It is neither the account's shared Profile Settings nor the private User Dashboard.

- Account creation must not enrol the owner in Genesis.
- Publishing a public profile must not enrol the owner in Genesis.
- Genesis must not require a public profile.
- Genesis-specific identity and entitlement disclosures must be kept distinct from public-profile and P2P counterparty disclosure.

Account structuring and the shared Profile Settings/disclosure boundary should be implemented and qualified before Genesis development resumes.

## 10. Implementation sequence and acceptance gates

### Phase A — boundary and design

- Confirm the distinction between account ownership/authentication, the private Dashboard, shared Profile Settings and the optional public page.
- Define each field once, then specify where it may be reused: owner-only, public profile, authenticated community, transaction counterparty or restricted service processing.
- Define the exact initial P2P counterparty disclosure requirements by transaction type before building that transaction view.
- Preserve all current wallet ownership, sign-in, consent and administrator rules.
- Reconcile this specification with the open Community network work before changing shared code.

### Phase B — smallest working profile-settings slice

- Add shared Profile Settings associated with the authenticated account.
- Support a public handle, display name, profile representation, avatar selection and short biography.
- Keep Profile Settings in central Account Settings, directly reachable from the Account menu from any first-party page; the Dashboard may provide a convenient link but is not its exclusive parent.
- Support draft, preview, explicit publish, edit and unpublish for the public page.
- Add a public read-only route that returns only explicitly published fields.
- Keep the P2P/counterparty API separate; do not expose it until an actual transaction type and its disclosure list are approved.
- Offer built-in avatar choices until image upload storage is qualified under the zero-paid-upgrade constraint.
- Do not add posts, general media uploads, messaging, financial metrics or strategy execution in this slice.

### Phase C — verification

At minimum, test:

1. New and existing accounts have no published public profile unless the owner explicitly publishes one.
2. A wallet-only connection cannot create or publish Profile Settings.
3. A signed-out visitor cannot read the private Dashboard or mutate Profile Settings.
4. Public lookup returns only explicitly published allowlisted fields and never exposes account or wallet identity.
5. A shared display value can be reused in multiple authorized contexts without duplicating or silently widening its disclosure permission.
6. Unpublished profiles are not publicly retrievable, while approved transaction flows can use only their separately defined counterparty allowlist.
7. A counterparty cannot retrieve information about a different account by changing an account ID or transaction reference.
8. A transaction cannot disclose a field before the defined stage, to an unverified recipient, or for a purpose outside its approved transaction type.
9. An owner can edit and unpublish their public page without losing account, Dashboard or eligible transaction access.
10. The authenticated Account menu always places AstroCrown Network first and AstroCrown Market Discovery second, followed by My Profile, Dashboard and Settings; Sign out remains in a separate section at the bottom.
11. The existing owner-wallet sign-in, linked-wallet scope, administrator separation and wallet-session restoration tests continue to pass.
12. Profile creation or publication does not create Genesis records, accept payments, request blockchain transactions or enable token approvals.

Use the existing local and isolated staging qualification workflows. Preserve the staging-only, zero-paid-upgrade and no-production-migration boundary. Report local tests, isolated Worker tests, deployed staging tests and hands-on wallet tests as distinct evidence levels.

## 11. Non-goals and open decisions

This first profile-settings slice does not settle final social-network information architecture, handle disputes, media hosting provider, follower graph, private messaging, exact P2P transaction disclosure sets, transaction dispute evidence retention, reputation methodology, profile verification, financial strategy marketplace, strategy execution or the legal eligibility of financial services.

These questions should be resolved when the corresponding capability is scheduled. Do not turn them into hidden prerequisites for basic account access, nor introduce speculative abstractions before there is a tested use case.
