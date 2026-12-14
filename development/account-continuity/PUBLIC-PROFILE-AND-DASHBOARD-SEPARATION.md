# Public Profile and Private Dashboard Separation

**Status:** DEVELOPMENT DESIGN BASELINE — NOT IMPLEMENTED  
**Decision context:** Owner direction, 14 December 2026  
**Base revision:** `790d4144486d1e594e6f2a4556ae777de3af09de`  
**Scope:** Separate optional public identity and community presentation from the authenticated private AstroCrown account workspace.

This document defines the account/profile boundary for the next development phase. It complements the [Account and Wallet Entry UX Specification](ACCOUNT-AND-WALLET-ENTRY-UX-SPECIFICATION.md). The existing wallet ownership, sign-in, consent and administrator authorization rules remain in force. This document does not authorize Genesis activation, payment functionality, production deployment or public profile publication.

## 1. Product structure

AstroCrown must distinguish three related but non-interchangeable layers.

### 1.1 AstroCrown Account — private ownership and authentication

The account is the security and ownership anchor. It contains the immutable primary owner-wallet relationship, account identifier, authenticated session state and other private account records.

- The primary owner wallet remains immutable and is the sole ordinary account sign-in authority.
- No public profile, social identity, avatar, handle or post becomes an alternative account authenticator.
- A public profile cannot own, recover, replace, transfer or administer an AstroCrown account.
- Wallet-only connection remains separate from account sign-in and does not create an account or public profile.

### 1.2 User Dashboard — authenticated private workspace

The User Dashboard is the private workspace available to every authenticated account, including accounts that also hold administrative roles.

It is where an owner manages account and wallet settings, private activity, preferences and access to enabled AstroCrown services. It may contain a **Public Profile settings** area, but that settings area is not itself the public profile.

The dashboard must not be publicly accessible. A valid account session is required, and every sensitive operation remains subject to server-side authorization. Administrators continue to have the same ordinary User Dashboard as other members; the separate Administrator Dashboard remains separately gated.

### 1.3 Public Profile — optional, owner-controlled presentation

A Public Profile is a separate, shareable public-facing identity page. It can support community participation and, in later phases, posts, media, contributions and verified professional or financial information.

- A public profile is optional. Creating an AstroCrown account must not create, publish or announce one.
- The default state is **no published public profile**.
- A profile may use a pseudonym. A real-world name, legal identity or public wallet address is not required.
- The profile may represent a person, organization, bot or AI agent. A self-described profile type must not be presented as independently verified.
- Public-profile visibility does not affect account ownership, authentication, wallet permissions or access to ordinary account functions.
- The profile must not be treated as a second login, a second account or a separate financial account.

## 2. Required separation in the existing interface

The current authenticated route `#account` renders the private User Dashboard. Its existing **Profile & avatar** card is a private account-interface setting; it is not a published public profile. The existing primary-wallet details are private dashboard information and must stay private.

The authenticated Account menu should distinguish its destinations:

- **Dashboard** opens the private User Dashboard.
- **Public profile** opens the public-facing page only when the owner has published one.
- Profile creation, editing, preview and publication controls remain in the authenticated dashboard.
- **Sign out** ends the ordinary account session.

When no profile has been published, do not show a public-profile link that leads to an empty or misleading page. Offer an optional **Create public profile** action in the dashboard instead.

The current header avatar remains an account-interface control. It must not silently become the public profile avatar. Account-interface avatar and public-profile avatar are separate fields, even if a future interface allows the owner to select the same image deliberately.

The separate Administrator Dashboard and its server-enforced role and wallet step-up are unchanged.

## 3. Publication lifecycle and user control

The initial lifecycle is:

1. **No profile** — the default for every existing and newly created account.
2. **Draft / unpublished** — the owner has chosen to create a profile but has not made it public.
3. **Published** — the owner has reviewed the public fields and explicitly confirmed publication.
4. **Unpublished** — the owner has withdrawn public visibility. The public route no longer returns the profile as a public page.

The owner must be able to preview the exact public presentation before publishing. The publication confirmation must identify the fields that will be visible. Publishing must not automatically reveal fields that were not explicitly selected.

The owner must be able to unpublish without losing access to the private dashboard or account. Unpublishing must not be treated as account deletion, owner-wallet replacement or a request to delete unrelated account records. Data-retention and deletion rules must be decided separately rather than inferred from the visibility toggle.

Account creation, account sign-in, wallet connection and ordinary dashboard use must never trigger profile publication. No public post, profile update, follower notification or external share should be generated automatically.

## 4. Minimum first profile scope

Keep the first implementation deliberately small. It should establish the separation and prove the publication boundary before adding a full social network.

Proposed initial fields:

- **Public handle:** a user-selected public URL name, subject to uniqueness, normalization and reserved-name rules.
- **Display name:** the name shown on the public page; it may be a pseudonym.
- **Profile representation:** optional self-description such as person, organization, bot or AI agent. It is not a verification badge.
- **Public avatar:** optional profile-specific avatar. Start with approved built-in choices; do not add image uploads in this phase.
- **Short biography:** optional, length-limited plain text.

Do not include public wallet addresses, linked-wallet lists, account identifiers, login state, private dashboard content, holdings, balances, account creation metadata, email addresses, phone numbers or browser-recognition information in the first public profile.

Do not include public posts, media uploads, messaging, follower/following lists, strategy subscriptions, trading-performance rankings or financial claims in this first profile slice. These can be added only as separate capabilities with their own requirements and verification.

The exact public URL pattern and reserved-handle policy remain implementation decisions. A public URL must not be derived from the wallet address or expose the internal account ID.

## 5. Data and API boundary

The public-profile record must be logically separate from the private account and authentication records. A first implementation may use the existing account database, but it must use separate profile storage and an explicit relationship to the owning account. A new database or service is not required merely to create this separation.

Required controls:

- Public reads return an explicit allowlist of published profile fields only. Never serialize an account row, account-status response or dashboard object as a public-profile response.
- Public lookup must return no profile for a missing, unpublished or non-public profile. It must not disclose whether a corresponding private account exists.
- Profile creation and mutation require a valid authenticated session and server-side ownership checks. The client must not be able to assign a different owner account ID.
- Only the authenticated owner may edit or publish their profile through the ordinary user flow. Administrator status does not silently grant permission to impersonate a profile owner or edit their profile.
- Validate and length-limit every field server-side. Render text as text, not executable HTML. External links and uploaded media are outside the first implementation scope.
- Public profile reads must not reveal owner wallet addresses, internal account identifiers, linked wallets, session tokens, authentication challenges or other private metadata through HTML, JSON, page metadata, logs or error messages.
- Profile publication and unpublication must be explicit, auditable state changes. A public-profile state must never be inferred from a local-storage value or client-supplied flag.
- Updating a public profile must not request a transaction, token approval or spending authorization. A wallet signature is not a publication control.

Whether public profile data receives a separate table in the current D1 database or a separately versioned profile module should be decided from the smallest implementation that satisfies these boundaries. Do not add another database solely for organizational neatness.

## 6. Public identity, verification and financial information

A public profile is a presentation controlled by its owner, not evidence that every statement on it is true.

- A self-described name, role, organization, bot identity or AI-agent identity must not be labelled verified without a defined verification process and supporting evidence.
- A verified wallet-control indicator, if introduced later, must state exactly what it proves and must not imply legal identity, beneficial ownership, investment authority or account ownership beyond the verified scope.
- Future strategy-provider profiles and performance information must use a distinct verified-data layer. Profit, losses, drawdowns, volatility, execution quality, fees, methodology, observation period and data provenance must remain distinguishable.
- No strategy or financial-performance display is part of the initial public-profile implementation. No profile ranking may be presented as an investment recommendation or guarantee.

## 7. Relationship to the first-party Community network

AstroCrown's first-party community network remains the intended home for public posts, specialist communities and discussions. It must reuse the existing AstroCrown account identity rather than create a social-only login.

The open draft [Community Network Foundation pull request #194](https://github.com/ACROWN-System/AstroCrown-Web/pull/194) contains community API and UI work but explicitly lists member profiles/search and media as remaining work. It also predates the current wallet-first account baseline and overlaps the account UI and Worker entry points. It must be reviewed and reconciled against current `main` before merge; this document does not authorize merging or deploying it.

The public-profile boundary defined here should become the shared profile foundation for community posts and author attribution. Community membership, posting, messaging, media and moderation are separate capabilities and must not be implied by the existence of a profile.

## 8. Genesis relationship

Genesis remains a programme profile and entitlement set attached to the existing AstroCrown account. It is neither the account's public social profile nor a replacement for the private User Dashboard.

- Account creation must not enrol the owner in Genesis.
- Publishing a public profile must not enrol the owner in Genesis.
- Genesis must not require a public profile.
- Public-profile publication and Genesis membership have separate data, visibility and consent scopes.

Account structuring and the profile/dashboard boundary should be implemented and qualified before Genesis development resumes.

## 9. Implementation sequence and acceptance gates

### Phase A — boundary and design

- Confirm the distinction between account, User Dashboard and optional Public Profile.
- Keep the current wallet ownership, sign-in, consent and administrator rules unchanged.
- Define the profile fields, handle rules, publication confirmation and public response allowlist.
- Reconcile this specification with the open Community network work before changing shared code.

### Phase B — smallest working profile slice

- Add separate profile storage and authenticated owner endpoints.
- Support draft creation, preview, publish, edit and unpublish.
- Add a public read-only profile route that returns only published, allowlisted fields.
- Keep the private User Dashboard and public profile page separate.
- Do not add media uploads, posts, messaging, financial metrics or strategy execution.

### Phase C — verification

At minimum, test:

1. New and existing accounts have no public profile unless the owner creates and publishes one.
2. A wallet-only connection cannot create or publish a profile.
3. A signed-out visitor cannot read the private dashboard or mutate a profile.
4. Public lookup returns only allowlisted fields and never exposes account or wallet identity.
5. Unpublished profiles are not publicly retrievable, and publishing requires an explicit owner action.
6. An owner can edit and unpublish their profile without losing account or dashboard access.
7. One account cannot edit another account's profile by changing a client-supplied identifier.
8. The account menu routes to the private dashboard and, only when published, to the public profile.
9. The existing owner-wallet sign-in, linked-wallet scope, administrator separation and wallet-session restoration tests continue to pass.
10. Public profile functionality does not create Genesis records, accept payments, request blockchain transactions or enable token approvals.

Use the existing local and isolated staging qualification workflows. Preserve the staging-only, zero-paid-upgrade and no-production-migration boundary. Report local tests, isolated Worker tests, deployed staging tests and hands-on wallet tests as distinct evidence levels.

## 10. Non-goals and open decisions

This first phase does not settle the final social-network information architecture, handle dispute process, media storage/provider, follower graph, privacy-preserving analytics, profile verification framework, moderation/appeal policy, financial strategy marketplace, strategy execution or legal eligibility of financial services.

Those questions should be resolved when the corresponding capability is scheduled. Do not introduce them as hidden prerequisites for basic account access or as speculative abstractions in the first profile implementation.
