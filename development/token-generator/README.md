# AstroCrown Token Studio

**Product name:** Token Studio  
**Current implementation boundary:** The source contains an implemented Solana DevNet issuance path with deterministic automated qualification (not yet live-qualified against the latest staging build), a read-only Mainnet identity-verification path, and provider-gated Mainnet Classic SPL mint/Metaplex inspection and public owner-balance paths integrated into the Asset Workspace. The Mainnet provider secret is not configured, so Mainnet identity and mint reads are not yet operational or live-qualified; Mainnet and Testnet issuance are unavailable. The application and allowlisted static-site build are merged, but the Token Studio route is not live until the existing staging deployment is explicitly authorized and completed. This is an implementation-status snapshot, not the final public-release scope. The [Token Studio acceptance criteria](./TOKEN-STUDIO-ACCEPTANCE-CRITERIA.md) define the target product and completion gates.

## Product acceptance contract

[TOKEN-STUDIO-ACCEPTANCE-CRITERIA.md](./TOKEN-STUDIO-ACCEPTANCE-CRITERIA.md) is the authoritative definition of complete Token Studio, its competitive product requirements, the five-step development sequence and public-release gates. This README describes implementation details and current status; it must not be used to imply that unqualified capabilities are operational.

## Product principles

- One provider-neutral composer uses explicit per-chain capability gates. An adapter is enabled only when its network identity, token program, wallet, transaction, fee, recovery and verification paths have been implemented and qualified.
- Mainnet remains the default configuration mode, but the selector never enables Mainnet signing or deployment. Testnet remains a separate configuration-only option until its own adapter passes qualification.
- The first live issuance standard is **Classic SPL Token + Metaplex Token Metadata**. Token-2022 extensions remain a separate future option; this first path favours conventional fungible-token compatibility.
- A creator-declared reference price is not a market price, redemption promise, exchange quote or liquidity pool.
- Service, provider and network costs remain separate. Missing provider prices stay pending and are never presented as zero. Checkout and payment are not connected.
- Token Continuity is an optional managed service. The token and canonical permanent publication do not depend on subscription renewal.

## Current implementation boundary (status snapshot)

The current zero-budget live-issuance candidate remains a **Solana DevNet-only slice** intended for qualification through the existing AstroCrown Cloudflare Workers Free staging environment and its existing `workers.dev` hostname. A separate provider-gated, read-only Mainnet Classic SPL mint-inspection path is integrated in source but is not operational until its private provider endpoint is configured and qualified. This section records current implementation limits; it does not define the final public product or supersede the acceptance criteria. A staging deployment still requires explicit authorization.

This current implementation slice includes:
- Local token configuration and instruction-plan preview, with Mainnet still selected by default as a configuration mode only.
- Real Solana DevNet creation of Classic SPL fungible tokens with Metaplex metadata, only after explicit DevNet identity verification, reuse of an already-authorized Wallet Standard account (or a user-initiated connection when none is active), exact rent/fee/balance review, a final Create confirmation, finalized readback and safe uncertain-submission reconciliation. The initial token recipient can differ from the transaction signer; the signer remains payer and authority by default.
- A bounded, browser-local workspace for up to 25 named configuration projects, with explicit open/update, duplicate, reversible archive/restore, delete and portable Token Blueprint JSON import/export. Before requesting the creation signature, Token Studio saves the exact current configuration into the active named project. When token creation is finalized and independently verified, it links the public mint, transaction signature, finalized slot, token identity/supply, signer/recipient, authority and metadata-account references to that saved project. The originating project ID is carried in the pre-broadcast recovery record, and that record is retained until the project link is saved, so a reload can complete or retry the link only after independent readback succeeds. Duplicate drafts do not inherit deployment links. These are historical browser-local references, not cached live chain state; inspect the mint again to refresh chain information. The project workspace now includes a user-initiated **Sync with Account** control. It is active only in the authenticated HTTPS staging Worker runtime. It checks Account sign-in only after the user presses the control, previews the destination Account and affected project names, and requires confirmation before any transfer. Sync state stores only per-project revisions and SHA-256 fingerprints under a locally hashed Account key; it does not duplicate project content in sync metadata. Concurrent edits are surfaced as conflicts, and the user chooses whether to keep the browser copy or restore the Account copy. The local project copy is retained throughout synchronization. This UI and the account-scoped API are source implementations only: until migration `0014_token-studio-projects.sql` is applied to the existing staging Account D1 and the matching Worker is deployed, Account synchronization and cross-device continuity are not operational. The older single-configuration save remains readable. The local constant-product liquidity simulator uses user-entered virtual reserves.
- A six-stage guided journey for network and purpose, optional wallet setup, identity and supply, authorities, artwork/metadata/services, and final review. Wallet connection is optional during setup; the shared Wallet dialog is opened only by an explicit user action.
- User-supplied HTTPS metadata URI or no off-chain media. Token Studio does not upload, host, pin or publish artwork.
- Network-scoped, browser-local Asset Workspace references for up to 25 public mint/network pairs. Existing DevNet references remain readable, and the same mint address may be saved separately for DevNet and Mainnet. A reference can be explicitly linked to the currently open local project, and a verified DevNet creation is associated with its originating project when one was active. The Project Workspace shows the references linked to the active project and can load one into the Asset Workspace without an RPC read. The association is a lightweight browser-local pointer on the Asset Workspace record; it does not duplicate mint data in the project or establish ownership or authority. Project links are not included in portable asset-reference archives or Account project data.
- Asset Workspace references show either a local Token Studio creation marker or an external-token label. The marker is editable browser metadata, not tamper-resistant proof of creation, ownership or authority. Imported archives cannot assert the marker; legacy entries and all imported archive references are treated as external.
- Solana DevNet Classic SPL Asset Workspace: a user can add an externally created token by entering its public mint address, explicitly inspecting it against the fixed DevNet identity and finalized mint state, then saving the public reference locally. Inspection reads supply/decimals/authorities and Metaplex metadata status. A separately entered public owner address can be queried for its balance of the selected mint, including each token account and frozen state. Successfully verified Token Studio creations are added to the local reference list automatically. Loading a saved reference does not trigger RPC or reuse cached chain values.
- Provider-gated read-only Solana Mainnet Beta Classic SPL mint and Metaplex metadata inspection and public owner-token-account balance lookup are integrated into the same Asset Workspace. Both require an explicit successful Mainnet identity check plus the current authenticated Account workspace, then use only the authenticated same-origin Mainnet RPC client and finalized reads. Owner balances are filtered to the exact verified mint, validate every returned Classic SPL token account and withhold over-limit or malformed result sets. Neither operation is live-qualified yet because the private provider secret is not configured.
- One conditional DevNet token-management write, including for an external token: add supply to a previously verified Classic SPL mint only when the selected live Wallet Standard signer is its current on-chain mint authority. An external reference itself grants no permission; the operation relies on fresh finalized mint state and a live selected authority signer, with exact amount, recipient, associated-account rent, network-fee and signer-balance review, pre-sign revalidation, persisted pre-broadcast recovery and finalized instruction/mint/recipient readback. This does not add burn, freeze, authority transfer/revocation or metadata-write operations. Mainnet and all other imported-token operations remain read-only.

A first local Token Studio Help panel now uses a bounded symbolic GOFAI production-rule engine. It extracts product facts from a question, applies a closed forward-chaining rule set, records the rules and facts used, and selects a pre-authored answer grounded in Token Studio's current capability registry. It runs locally in the browser with no external AI/SI API, model, database, or connected NOVA service. It makes no external AI/SI calls, stores no conversation, performs no wallet or blockchain action, and asks for satisfaction/resolution feedback only in the current page; those answers are not transmitted or retained for AstroCrown review. Possible platform defects are identified without creating a fictitious ticket. There is not yet an authorized internal technical-defect intake destination.

The current implementation does **not yet** include operational Mainnet or Testnet issuance or live-operational Mainnet owner-token-account balance lookup, payments or checkout, paid AI image/video generation, model-backed AI requests, centrally collected satisfaction/resolution feedback, conversation review for product improvement, an internal technical-defect intake path, file uploads, metadata hosting/pinning, permanent publication, Token Continuity, directory registration, external DEX integration, liquidity-pool creation or swap execution, multi-token imported-asset portfolios, further token-management writes beyond the conditional DevNet additional-mint action described above, or transaction-history indexing. NOVA Live Token Composer generates a configuration-bound JavaScript source blueprint that updates when token settings change, with changed lines animated in the viewer. A separate tab shows the detailed instruction sequence. For Solana, this is a reference blueprint for the already-deployed Classic SPL Token and Metaplex programs, not fabricated custom per-token program source or a standalone executable transaction.

No additional Worker, D1 database, paid provider, custom domain, API subscription or paid Cloudflare plan is required for the current implementation scope. Token Studio already uses the canonical Account session and shared Wallet connection where required, plus the existing authenticated Account Worker for its bounded Mainnet read-only RPC gateway. The signed-in Account dashboard now provides a Token Studio entry card with current capability status; it deliberately exposes no project names or project internals. The browser now contains the explicit, user-initiated Account sync workflow, and the Account Worker source contains the revisioned, account-scoped project API plus migration `0014_token-studio-projects.sql`. Sync does not run on login or page load. Before a delayed Account restore or local deletion, Token Studio compares the full captured local project record rather than relying on timestamps alone, so a same-millisecond edit is not overwritten or deleted. Neither the migration nor the Worker change has been activated in staging. Cross-device continuity is therefore not available yet. The separate public Token Studio card on the Market Discovery home page already exists. No additional Worker, D1 database, external service or paid infrastructure is introduced. The local symbolic GOFAI help engine is implemented; centralized feedback retention and a technical-defect intake destination are not. No staffed consumer-support service is implied.

The Free plan is a hard ceiling, not a promise of unlimited service: Cloudflare Workers Free has a shared 100,000 Worker-invocation daily allowance and a 10 ms CPU limit per invocation. This site's current `run_worker_first` routing means its asset requests also enter the Worker. At the free limit, requests may fail; the system must not upgrade, add paid capacity or incur charges automatically. Solana DevNet RPC is also shared and rate-limited; DevNet SOL is valueless test SOL supplied by the user, and the network may reset. This DevNet-only candidate has no production availability SLA.

The staging deployment remains a separate manual action. The release workflow requires both the explicit Free/no-card confirmation and the explicit staging-deployment authorization. Do not invoke or bypass that workflow from an ordinary code merge.



## Shared Account Wallet Standard session

Token Studio now passively discovers Wallet Standard providers using the standard app-ready handshake. It reads the same-origin `astrocrown.wallet-session.v3` public metadata and the current tab's Account workspace status as hints for presentation, then verifies the actual live `wallet.accounts` returned by each provider before showing an account as selectable. Stored metadata alone never grants a signing capability.

The user must explicitly select the exact chain/account and the Kit signer is built from that Wallet Standard account through `@solana/wallet-account-signer`. This avoids a second connect prompt when Account has already authorized the site. If no active account exists, a Connect action is explicit and user-initiated. Token Studio does not call `standard:disconnect` when the user stops using an account; it clears only its local signer selection so the Account session remains intact. Account owner identity is displayed separately from the transaction signer.

The current signer bridge only creates a transaction client for the separately verified Solana DevNet adapter. Mainnet and Testnet transaction signing remain disabled in this module until their own gateway and transaction validators qualify.

## Solana production RPC gateway

See [RPC gateway and release gates](./SOLANA-PRODUCTION-RPC-GATEWAY.md) for the current secure Mainnet provider boundary and outstanding launch prerequisites. The Worker proxy is source-only until a provider is selected and its secret is configured; no Mainnet issuance is enabled by this code alone.

## Read-only Solana Asset Workspace

The Token Asset Workspace is a first post-creation management step, not a token-control console. The Project Workspace can show local Asset Workspace references associated with its active project and load a selected public mint reference into the Asset Workspace; this navigation does not inspect the chain or imply ownership. On DevNet, a user explicitly selects DevNet, pastes or loads a public mint address and presses **Inspect selected Solana network**. The inspector verifies the exact fixed DevNet RPC/genesis identity, then checks that the mint account is owned by the Classic SPL Token Program and reads the mint using finalized commitment. It displays exact supply (formatted without floating-point arithmetic), decimals, mint authority and freeze authority. The Metaplex metadata PDA is inspected independently; missing, unreadable or mismatched metadata is shown as a separate status and does not erase otherwise verified mint facts.

A provider-gated Mainnet Beta path is integrated into the same workspace. The user must select Mainnet and explicitly verify the Mainnet identity through the authenticated Account Worker gateway before inspecting a public mint. The current authenticated Account workspace must match the workspace used for identity verification. Mainnet reads use the bounded Mainnet read client and finalized account reads; the mint must be owned by the Classic SPL Token Program, and the derived Metaplex metadata account must be owned by the Metaplex metadata program before decoding. The private provider endpoint remains unconfigured, so this path is not live-operational or live-qualified. It fails closed and never falls back to a public RPC endpoint.

Testnet asset inspection is not qualified and is rejected before any network request. Mainnet owner-token-account balance lookup now has a narrow Worker/client allowlist path and a separate exact-integer inspector; it is still provider-gated and not live-qualified. The existing DevNet owner-balance workflow remains unchanged.

This first inspector does not decode Token-2022 extensions or other token programs. Those addresses are explicitly reported as unsupported rather than interpreted as Classic SPL mints. It does not enumerate all holders, index transaction history or read market data, and it exposes no mint/burn/freeze/authority/metadata-write action.

After a mint has been explicitly inspected and verified, the user may enter any public Solana owner address and explicitly request that address's balance for the selected mint:
- **DevNet:** uses the existing fixed DevNet endpoint and its finalized `jsonParsed` token-account read.
- **Mainnet Beta:** uses the authenticated same-origin Worker gateway and the private Mainnet read client. It requires the current authenticated Account workspace to match the workspace used for the explicit Mainnet identity check. The Worker permits only `getTokenAccountsByOwner(owner, { mint }, { encoding: "jsonParsed", commitment: "finalized" })` with one exact mint filter; it rejects program-wide scans, extra filter fields, other encodings or commitments, and non-canonical owner/mint addresses.

Both paths validate the returned Classic SPL program, account public key, owner, mint, state, raw amount and decimals; sum raw integer `amount` values with `BigInt`; and independently format them using the mint's decimal count. RPC `uiAmount` values are ignored. Each account's public address, balance and initialized/frozen state is shown with the response slot and read timestamp. The Mainnet path is integrated but not live-operational because the private provider secret is not configured; it fails closed and no live Mainnet result is claimed.

No matching token account is a verified zero balance, not an RPC failure. An existing zero-amount account is shown separately from no account. Any owner/mint/program mismatch, malformed parsed account, invalid amount or duplicate account withholds the entire result. Mint supply can change, so the lookup never compares a current balance with the earlier mint-supply snapshot; account balances are read at the request's finalized context slot and summed from raw integer amounts. RPC errors are shown as errors and never leave stale values visible. The owner address is user-entered public information; it is not proof of ownership. No wallet connects, no signature is requested and no transaction method is called. Balance results are ephemeral and are not saved to local storage.

The balance lookup is limited to verified Classic SPL mints on Solana DevNet and provider-gated Mainnet Beta; Testnet balance reads are not qualified. It is not an account-wide multi-token portfolio, Token-2022 balance reader, holder directory, transaction-history index or token-management console. Frozen accounts are included in the total balance and identified individually; a frozen account cannot transfer its tokens until its freeze authority unfreezes it.

A verified mint can be saved as a local public reference. The reference list contains only the network, mint address and local timestamps—never cached supply, metadata, balance or wallet data. Up to 25 references can be exported/imported as a bounded JSON archive. Loading a saved reference does not make an RPC request or show old chain values; the user must explicitly inspect again to refresh finalized state. Successfully created and readback-verified DevNet tokens are added automatically. This workspace remains browser-local; it is not synced to Account or another device.

The page clears the previously displayed inspection before any new read, and also invalidates in-flight results if the mint address or selected network changes. An RPC failure therefore cannot leave an older balance or authority value presented as current. The read timestamp and observed slot accompany the current result. The initial write-management action is a deliberately narrow **Mint additional supply** operation for an already deployed Classic SPL mint on Solana DevNet. It is enabled only when a fresh finalized mint inspection confirms the selected live Wallet Standard signer is the current mint authority. The signer is separately identified as the fee/rent payer; the recipient is a public address and never connects or signs. Before approval, Token Studio quotes the exact `MintToChecked` instruction, amount in base units, current and expected supply, destination token account state, ATA rent (if needed), network fee, signer balance and blockhash expiry. A frozen or mismatched recipient account is rejected. Immediately before asking for a signature, Token Studio rechecks the live mint authority, mint decimals/current supply, recipient ATA state and signer balance. After signature, the public recovery record must be persisted and read back before broadcast. The finalized transaction must contain the exact reviewed mint instruction, and the final mint and recipient token account are independently read back. If the outcome is uncertain, the separate recovery panel blocks further creation or management writes until that same signature is reconciled. If the live session changes after signing but before the only RPC broadcast call, Token Studio persists and reads back a `submissionDisposition: "not-submitted"` marker before releasing the lock. If that marker cannot be safely saved, the original recovery record remains locked; absence of an RPC history result alone never clears it. Creation and additional minting share a cross-tab Web Lock and both recovery stores. The operation cannot be used after mint authority has been revoked or from a different wallet; it does not change metadata or freeze authority. An expired blockhash plus missing signature/transaction history is not proof that an additional mint did not land: recovery remains unknown and write-locked until the finalized transaction can be verified or a finalized on-chain failure is reported.

This is a first management action, not a complete token-control console. Burning, freezing/unfreezing, authority changes, metadata updates, Token-2022 management, Mainnet transaction signing and management, holder lists, account-wide portfolios and transaction-history indexing remain separate acceptance items. Read-only Mainnet mint/metadata inspection is integrated separately but remains provider-gated and not live-qualified.

## Solana DevNet issuance flow

Live issuance is restricted to the fixed official Solana DevNet RPC endpoint and the expected DevNet genesis hash. It cannot be redirected to another cluster.

1. The user deliberately selects DevNet and presses **Verify DevNet network identity**. The bounded, read-only `getGenesisHash` request must return the exact expected DevNet identity.
2. The user chooses a detected Wallet Standard provider and approves one explicit Wallet Standard connection. The same DevNet wallet client exposes payer/identity capabilities for preparation, with silent reconnect and browser persistence disabled. Connecting does not call a signing feature or sign anything.
3. The user prepares a token transaction. Legacy transaction support and the matching connected transaction signer/payer are checked before preparation. The initial recipient defaults to that signer, or may be a separately supplied and validated Solana public address. Preparation creates an ephemeral mint signer in memory, derives the Metaplex metadata PDA and the recipient's optional associated token account, builds the exact instructions, checks the legacy transaction-size limit, obtains live account-rent amounts, requests the fee for the exact compiled message and reads the signer wallet's available DevNet SOL balance. The recipient does not connect or sign. No wallet signature or transaction submission occurs during preparation.
4. The review shows the token name and symbol, decimals, initial supply in base units, transaction signer, initial recipient, metadata URI, mint/freeze authority policy, mint/metadata/recipient-account rent, network fee, total required SOL and signer wallet balance. Token creation remains disabled when the balance is insufficient. The signer's balance is queried again immediately before signing. The quote is tied to a recent blockhash and cannot be reused after expiry.
5. Only after the user presses **Create token on DevNet** does Token Studio request the wallet signature. The transaction atomically creates and initializes the mint, creates the Metaplex fungible metadata account, optionally creates the recipient ATA and mints the initial supply, and optionally revokes mint authority last. A failure does not intentionally leave a partially created token.
6. After submission, Token Studio waits for finalized status and independently reads back the mint, metadata and recipient token account. It compares decimals, supply, authorities, recipient ownership, name, symbol and URI with the user's reviewed configuration.

The DevNet transaction path does not request airdrops, generate or store a wallet seed, transfer funds to an AstroCrown account, process payments, create liquidity, or publish off-chain artwork. Users supply their own test SOL using an appropriate wallet/faucet process. DevNet assets have no real-world value; DevNet is a shared, rate-limited test network that may reset.

## Authorities and metadata

- Retained mint authority means the selected transaction signer remains the mint authority and can mint additional supply later. That capability is disclosed in the review.
- Retained freeze authority can freeze token accounts under the Token Program rules. It is optional and disclosed separately.
- Metaplex metadata is created mutable, with the selected transaction signer retained as metadata update authority. The review discloses that this signer can later change the on-chain name, symbol and URI. A separate initial recipient may receive the initial supply without connecting or signing; the transaction signer remains payer and authority by default. Finalized verification checks the metadata account's mint, update authority and mutability.
- Revoke-after-initial-mint removes mint authority in the same transaction, after the initial supply is minted. It is irreversible and requires a separate acknowledgement in the review.
- The optional metadata URI must be an absolute HTTPS URL and comply with the on-chain URI byte limit. Token Studio stores the supplied URI but does not upload, host, pin or guarantee its JSON or artwork. When the URI is blank, the on-chain name and symbol remain available but no off-chain image/description is supplied.
- Creating a token or writing metadata does not guarantee wallet display, registry approval, exchange listing, liquidity, market value or trading availability.

## Asset-format compatibility

Token Studio filters identity formats against the selected Solana token metadata profile. The current DevNet adapter explicitly selects Metaplex `FungibleAsset` when decimals are zero and `Fungible` when decimals are one through nine; the compatibility registry mirrors that adapter rule and fails closed for unqualified chains, token programs or metadata programs.

| Current metadata profile | Metadata fields relevant to identity | Phantom surface documented by Phantom | Formats exposed by the current compatibility gate |
|---|---|---|---|
| `Fungible` (decimals 1–9) | `name`, `symbol`, `description`, `image` | Home tab; the fungible guide documents the `image` field | Logo: PNG, JPG, GIF. Animation: unavailable because this profile does not define `animation_url`. |
| `FungibleAsset` (decimals 0) | `name`, `description`, `image`, `animation_url`, `external_url`, `attributes`, `properties.files` | Collectibles tab; Phantom documents `animation_url` as the first media source | Logo: PNG, JPG, GIF. Animation: MP4, MOV. |

The format list is deliberately conservative: PNG/JPG/GIF for images and MP4/MOV for animation are documented in both the Phantom and Solflare media references used by this registry. This is evidence of documented format handling, not a guarantee that every wallet will display a token.

- **Phantom:** its official documentation describes the `image` field for standard Fungible tokens, places `FungibleAsset` tokens in Collectibles, and prioritizes `animation_url` when rendering collectible media. Phantom may still hide a token or show a warning through its trust-and-safety systems; metadata compatibility does not guarantee visibility, verification or a price.
- **Solflare:** its official URI schema documents SPL-token metadata URIs, `image` and `animation_url`, and the listed file types. Its wallet guide is NFT-oriented, so Token Studio labels this evidence partial and does not claim that a particular Fungible/FungibleAsset token view is confirmed.
- **Other wallets and platforms:** not yet qualified. Token Studio does not infer media display support from wallet connection support or from another wallet's documentation.

Zero decimals means indivisible token units and changes the metadata profile and Phantom display category. Do not change decimals solely to unlock animation. If the configured token is a conventional fractional fungible token, the animation feature remains unavailable rather than silently switching its standard or economics.

This compatibility view is documentation-based, not a live wallet UI qualification. The selected format is saved only in this browser configuration. This slice does not generate artwork, upload files, host metadata, pin content, publish permanent data, or modify the token's metadata URI. Those remain separate future capabilities and charges.

Official evidence:
- [Metaplex Token Standard](https://www.metaplex.com/docs/smart-contracts/token-metadata/token-standard)
- [Phantom: Display fungible tokens](https://docs.phantom.com/best-practices/tokens/home-tab-fungibles)
- [Phantom: NFTs and semi-fungibles media rendering](https://docs.phantom.com/best-practices/tokens/collectibles-nfts-and-semi-fungibles)
- [Phantom: Supported media types](https://docs.phantom.com/best-practices/tokens/supported-media-types)
- [Solflare: URI JSON Schema](https://docs.solflare.com/solflare/technical/our-nft-standard/uri-json-schema)

## Provider cost catalogue and pricing gates

The source-backed supplier-cost catalogue is implemented in `provider-cost-catalogue.mjs`. It records vendor rates and cost models for internal planning, but it deliberately does not populate `VERIFIED_SERVICE_PRICE_BOOK`. A vendor rate is not an AstroCrown customer price. Each linked source's `reviewBy` date is enforced: after the inclusive UTC review date passes, the affected rate detail is hidden and readiness changes to `source-review-required` until the evidence is revalidated. Missing, malformed or future-dated source evidence also fails closed.

### Qualified cost-source candidates

| Feature | Candidate and cost model | Current source evidence | Quote rule |
|---|---|---|---|
| Custom logo | OpenAI GPT Image 2.6; token-metered | Standard rates: $5 / million text input tokens, $8 / million image input tokens, $30 / million image output tokens. | Use measured API token usage. Cost varies with image size, quality, references and partial outputs; do not advertise a flat per-logo rate. |
| Animated identity | Replicate MiniMax H3 Lite; per output/reference-video second | 480P: $0.0125/second; 768P: $0.02/second, at a 50% promotion through December 31, 2026. | Re-quote after the promotion. Output duration is 4–15 seconds. The reviewed model examples return MP4; MOV conversion is not cost-qualified. |
| Permanent publication | ar.io Turbo / Arweave; dynamic per-upload price | Dynamic per-byte storage rate, $0.00002 per data item, and a currency-specific variable top-up infrastructure fee. | Quote exact file bytes, current free allowance, storage rate, per-item fee, infrastructure fee, payment route and expiry immediately before publication. |
| Managed mirror | Cloudflare R2 Standard; shared account-metered | 10 GB-month storage, 1 million Class A and 10 million Class B free monthly; egress free. Standard rates: $4.50/million Class A and $0.36/million Class B; storage $0.015/GB-month for eligible pre-2027 subscriptions until March 14, 2027, then $0.0185; new subscriptions from January 1, 2027 start at $0.0185. | Calculate only marginal account-wide usage after remaining free allowance. The account's existing usage and subscription start date are required. R2 is a mirror, not permanent canonical storage. |
| Continuity runtime | Cloudflare Workers; shared account plan and usage | Free plan: 100,000 requests/day and 10 ms CPU per invocation. Optional Paid plan: $5/account-month minimum, 10 million requests and 30 million CPU-ms included, then usage overages. | Keep Free while suitable. The Paid minimum is shared account infrastructure, not a separate $5 charge for every customer. Never activate it automatically. |
| IPFS pinning benchmark | Pinata; alternative monthly plan | Free: 1 GB storage / 10 GB bandwidth; Picnic: $20/month for 1 TB / 500 GB; Fiesta: $100/month for 5 TB / 2.5 TB. | Benchmark only. Pinning/gateway service is not treated as canonical permanent publication. |

### Permanent publication is not a subscription

Ar.io Turbo is a candidate for the one-time canonical publication operation. Its documentation describes one-time credit consumption, a dynamic per-byte storage rate, a $0.00002 per-item fee and a variable infrastructure fee on top-ups. Its free allowance is limited by a 105 KiB per-item limit, a 10 MiB lifetime wallet allowance and a separate deployment/network cap. The wallet SDK's `getFreeStatus()` is advisory; `/info` reports deployment-wide limits, and the upload service makes the authoritative free/charge decision. Both wallet and network allowance plus per-item size must be checked; no order may assume either allowance remains unused. USDC on Solana is documented for just-in-time payment, but Token Studio has not connected the SDK, payment route or wallet authorization.

R2 is evaluated separately for managed continuity mirrors and ordinary mutable service files. A Token Continuity lapse may stop AstroCrown-managed mirrors and monitoring, but it must not delete the Arweave canonical publication or affect the token.

### Cost attribution and customer price calculation

The module includes exact calculators for OpenAI token usage, the currently published H3 Lite promotional rate, incremental R2 account usage, Cloudflare Workers Paid usage, and weighted allocation of a supplied shared monthly cost. The R2 calculator requires account-wide usage before the order because free quotas and rounding are shared by the account. A missing account usage or plan start date is a pending result, never an assumed zero.

Shared account costs and supplier invoices are internal AstroCrown operating costs. They are not separate customer invoice lines and are not charged again as a full domain, hosting or shared-runtime purchase to every customer.

AstroCrown establishes a fixed price for the complete service it sells. Internal supplier qualification and cost review verify that the price can cover delivery using the most expensive qualified, compatible supplier that accepts cryptocurrency, plus the required internal delivery and fair shared operating costs. This is a viability check, not a cost-plus formula that calculates or changes the customer price. The preferred eligible supplier is used first; another qualified supplier is attempted only if the first cannot fulfill the order. Exactly one supplier service is purchased for the order. If a purchase result is uncertain, the first provider is reconciled before another purchase is attempted to prevent duplicate charges or subscriptions.

Provider rates and supplier names are internal delivery-planning data. Customers see AstroCrown's fixed service price and the complete scope they are buying, not supplier bills or backup-provider charges. AstroCrown collects the customer's payment first, then performs provider payments, domain registration, provisioning and configuration as fulfillment.

For services that require a domain, the AstroCrown Logo Hosting service is planned to include one eligible standard domain registration within its fixed service price. There is no separate customer domain charge. The registration term, eligibility and renewal terms must be disclosed before purchase. A preferred-domain field is present in the development UI, but live availability lookup and registration are not enabled until a crypto-accepting registrar with the required API operations is qualified.

Provider rates may be denominated in a different currency from the crypto asset used to pay a supplier or the asset accepted from the customer. Any conversion used for actual accounting or payment must use a current, verified quote; the system does not assume USD, USDT and USDC are exactly interchangeable.

Network gas and rent are not AstroCrown supplier expenses or customer service-price line items. The selected chain adapter displays the exact transaction fee/rent in the wallet review, and the connected wallet pays the blockchain directly when the user authorizes the transaction.

### Crypto-pay-per-call image and video suppliers

The internal candidate registry is `media-provider-qualification.mjs`; the research and qualification record is `MEDIA-PROVIDER-QUALIFICATION.md`.

- **BlockRun** is the preferred evaluation candidate for custom image generation/editing and animated identity. Its embedded-platform documentation explicitly describes white-label resale, and it advertises per-request x402 USDC settlement. The Solana gateway is available for image endpoints; the reviewed direct video API currently documents Base USDC, so do not assume Solana video support.
- **Agent402** is an alternative evaluation candidate for image/edit/video calls. It advertises USDC x402/MPP across several networks, but each resource's actual 402 challenge must be checked. White-label resale permissions and equivalent quality/recovery are not yet qualified.
- Neither provider is production-enabled. No paid test, provider purchase, wallet signature, image generation, video generation or customer payment is triggered by this registry.

The supplier charge is an internal AstroCrown fulfillment cost after the customer pays AstroCrown. The customer sees one fixed price for the complete AstroCrown service. Supplier charges never become quote lines. NOVA purchases only one provider operation per order; it tries an alternative only after reconciling that the preferred operation did not succeed. A fallback must meet the same accepted output quality and capability; otherwise the order stops rather than silently degrading.

The live HTTP 402 challenge—not a hard-coded documentation price—must provide the current payment amount and exact accepted network/asset for the endpoint. A production adapter must verify the origin, endpoint, method, amount, network, asset, pay-to recipient, expiry and spend cap before signing. It must keep signer secrets server-side and reconcile a lost/ambiguous result before retry or supplier fallback.

## Still pending

- Select and integrate the actual image and video providers; store API credentials only in an approved server-side secret boundary, never in the browser bundle.
- Obtain usage receipts and validate them against provider billing records.
- Integrate Turbo live upload pricing/free-status and a separately authorized crypto payment route; do not pre-fund non-refundable credits without explicit authorization.
- Decide the managed mirror architecture and obtain actual R2 account usage/plan data before calculating marginal monthly cost.
- Measure internal delivery, support, abuse-control and shared operating costs, then approve fixed AstroCrown service prices separately from the supplier-cost catalogue.
- Qualify the most expensive compatible crypto-accepting fallback supplier for each service and verify that the fixed customer price remains sustainable under that route.
- Qualify crypto-accepting hosting and registrar providers with automated domain availability, registration, provisioning, renewal and purchase-status operations before enabling Logo Hosting checkout.
- Keep external registration and liquidity integration unpriced until a named directory or venue, its actual fees and its terms are qualified.

The source catalogue is a research and calculation foundation only. It performs no provider API calls, purchase, upload, plan change, wallet connection, payment, token creation or deployment. Mainnet/Testnet issuance and checkout remain unavailable.

Official sources:
- [OpenAI image API pricing](https://developers.openai.com/api/docs/pricing)
- [OpenAI image generation usage/cost guide](https://developers.openai.com/api/docs/guides/image-generation)
- [Replicate MiniMax H3 Lite pricing](https://replicate.com/minimax/h3-lite)
- [ar.io Turbo upload pricing and crypto methods](https://docs.ar.io/build/upload/turbo-credits)
- [ar.io Turbo SDK free status and deployment caps](https://docs.ar.io/sdks/turbo-sdk/turboauthenticatedclient)
- [ar.io upload verification and exact free-tier rules](https://docs.ar.io/build/upload/upload-and-verify/)
- [Arweave live transaction price API](https://docs.arweave.org/developers/arweave-node-server/http-api)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Pinata plans](https://pinata.cloud/pricing)

## Local liquidity simulator

Token Studio includes an AstroCrown Liquidity Simulator as its local, no-provider swap-testing path. It models an exact-input constant-product pool using user-supplied virtual reserves and asset symbols. The simulation is independent of token creation and is not a real DEX, live pool, market-price source, executable quote or liquidity service.

The simulator:
- accepts user-entered asset labels and 0–18 decimal precision for each side;
- parses human amounts into exact integer base units and performs every calculation with JavaScript BigInt;
- applies a configurable model fee in basis points, with the example default clearly labeled as an assumption rather than a venue quote;
- keeps the modeled pool fee in the input-side reserve, rounds token output down, and reports fee, curve price impact (excluding the fee), minimum model output at the configured slippage cap and simulated post-trade reserves;
- rejects malformed amounts, excess decimal precision, zero reserves, invalid fee/slippage ranges and trades that round to zero output.

The model uses:

- net input = floor(input × (10,000 − fee basis points) / 10,000);
- output = floor(output reserve × net input / (input reserve + net input)).

This is a deterministic educational CPMM model, not a live quote. Asset labels are not mint addresses and reserves are not read from any chain. The simulator makes no network request, does not connect or sign with a wallet, does not change a token configuration, does not persist a pool and cannot submit a transaction. A simulation result must never be represented as a market price or available liquidity.

### External Solana DevNet venues

Current documentation supports a cautious DevNet-first integration sequence:
- Orca Whirlpools documents a DevNet swap example and sample DevNet pool. It is a research-qualified candidate, not integrated.
- Raydium's quick start documents DevNet operation but warns that DevNet seed liquidity is sparse and may require creating pools with test assets. It is a research-qualified candidate, not integrated.
- Solana Testnet is intended primarily for validator and network stress testing. No Testnet DEX venue has been qualified for this product.
- Jupiter's current Swap API V2 is a production Solana routing candidate, but the reviewed transaction-landing route is Mainnet-specific. No DevNet/Testnet integration is claimed.

External DEX integration remains a separate feature and must independently verify cluster identity, deployed program addresses, pool state, token mint/decimals, quote and slippage calculations, wallet transaction review, rent/network fees, finality and readback. The local simulator does not satisfy any of those gates.
## Transaction safety and recovery

- The issuance adapter has one fixed DevNet RPC URL and re-verifies the DevNet genesis hash before signing and again before read-only recovery.
- Finalized signature status is accepted only with a documented finalized confirmation signal and a null transaction error. A non-empty string or single-variant object transaction error is treated as failure; empty or malformed objects, missing fields and unrecognized status data remain unknown. Recovery never interprets malformed data as success or proof of failure.
- It rejects non-DevNet configuration, unsupported wallet transaction versions, oversized transactions, missing fee quotes and expired blockhashes.
- The exact public signature, mint address, blockhash expiry and intended public token configuration are written to same-origin browser `localStorage` immediately after signing and before RPC submission. The record is available across Token Studio tabs and subsequent visits in the same browser profile. Wallet credentials, signer objects, keypairs and private keys are never stored.
- The browser's Web Locks API is required for transaction issuance. An exclusive origin-wide lock is held across wallet signing, submission and finality polling, so two Token Studio tabs cannot start concurrent issuance flows. A tab that sees another tab's pending recovery record blocks further creation.
- If submission or finality is uncertain, another creation is blocked. **Check previous transaction** performs a separate read-only reconciliation. The lock is cleared only when the transaction is proven failed, proven expired and unlanded, or finalized with the expected mint/metadata/supply state verified. Unknown, pending or mismatched results remain locked.
- If persistent browser storage or cross-tab locking is unavailable, token preparation is blocked before the wallet signature is requested; Token Studio will not submit a transaction that cannot be safely serialized and reconciled.
- CI tests use local fakes and static checks. They must never submit a DevNet transaction or contact the public Solana RPC for mint creation.

## Explicitly unavailable

- Solana Testnet issuance and every Mainnet transaction/signing/deployment path.
- Ethereum, BNB Smart Chain, Polygon, Avalanche, TRON, Bitcoin and other candidate adapters.
- Payment, checkout, token purchase, automatic airdrop, automatic fee sponsorship, liquidity pool creation, DEX/exchange integration and market-price claims.
- Token image/animation upload, off-chain metadata hosting/pinning, managed Logo Hosting, live domain availability lookup/registration, permanent publication, directory registration and annual Token Continuity operations.
- The separate AI website generator for token projects.

A Mainnet adapter must not be enabled by simply changing a URL or chain selector. It needs a separately reviewed adapter, network identity gate, wallet capability checks, transaction review, live price/rent/fee handling, recovery, independent on-chain verification and explicit release authorization.

## Isolated browser package

Token Studio uses a dedicated package rather than adding blockchain SDK dependencies to the shared Account Worker:

- `@solana/kit` 8.7.0
- `@solana/kit-plugin-wallet` 0.23.0
- `@solana/kit-plugin-rpc` 0.23.0
- `@solana-program/system` 0.16.0
- `@solana-program/token` 0.19.0
- `@metaplex-foundation/mpl-token-metadata-kit` 0.0.3
- `vite` 8.4.6

The Vite build bundles the page and SDK dependencies into local static assets. The restricted staging publisher copies only the bundled page and assets; it does not publish the unbundled composer or SDK modules. These dependencies do not change the account Worker, its database bindings, treasury or payment credentials.

## Browser-level DevNet qualification

The Account Browser Wallet Qualification workflow also runs `scripts/test-token-studio-browser-qualification.py` against the isolated local HTTPS Worker. It injects a synthetic Wallet Standard DevNet provider and intercepts every Solana DevNet RPC request with local fixtures. It verifies that Mainnet remains the default, DevNet selection alone does not issue a request, identity verification requires an explicit click, a single wallet connection is followed by transaction signing only after the final reviewed Create action, and preparation displays the exact fee/rent/balance review without invoking wallet signing or transaction submission. It then exercises two failure paths after the final Create action: a balance reduction after review must be caught before the wallet-signature prompt, and an explicitly rejected synthetic wallet-signature request must produce no signed transaction, recovery record or `sendTransaction` RPC. The test never produces a valid wallet signature or broadcasts a transaction; it uses no real wallet, live DevNet endpoint, funded account or blockchain write.

## Deterministic local tests

From the repository root:

```sh
node --check development/token-generator/chain-capabilities.mjs
node --check development/token-generator/pricing.mjs
node --check development/token-generator/provider-cost-catalogue.mjs
node --check development/token-generator/liquidity-simulator.mjs
node --check development/token-generator/solana-token-config.mjs
node --check development/token-generator/solana-devnet-rpc.mjs
node --check development/token-generator/solana-devnet-wallet.mjs
node --check development/token-generator/solana-devnet-token-creation.mjs
node --check development/token-generator/composer.js
node --test development/token-generator/tests/*.test.mjs
npm ci --prefix development/token-generator
npm run build --prefix development/token-generator
```

Each clean CI and manual staging build generates an ephemeral npm lockfile from the exact direct-version pins in `package.json`, then installs that resolved tree with `npm ci` for the duration of the job. The generated lock is exposed as a short-lived CI artifact for review; it is not committed in this branch. The staging qualification also runs the Worker tests, local-only D1 schema tests, restricted static-site build and published-asset regression tests. Browser qualification builds the same Token Studio bundle before building the restricted static site.

## Official technical references

- [Solana JavaScript/TypeScript SDK guidance](https://solana.com/developers/docs/clients/official/javascript)
- [Solana Token Program: create a mint](https://solana.com/developers/docs/tokens/basics/create-mint)
- [Solana Metaplex token metadata](https://solana.com/developers/docs/tokens/metaplex)
- [Solana DevNet cluster and public RPC guidance](https://solana.com/developers/docs/references/clusters)
- [Solana RPC: getGenesisHash](https://solana.com/developers/docs/rpc/http/getgenesishash)
- [Solana Kit: sending transactions](https://www.solanakit.com/docs/guides/sending-transactions)
- [Orca Whirlpools: executing a DevNet token swap](https://docs.orca.so/developers/sdks/trade)
- [Raydium: DevNet quick start and liquidity notes](https://docs.raydium.io/quick-start)

## Read-only Solana Mainnet Beta mint inspection (provider-gated)

The Token Asset Workspace now includes an explicit Mainnet inspection path for Classic SPL mints and Metaplex metadata. In Step 1, the user must select Mainnet and explicitly verify the Mainnet Beta identity through the authenticated Account Worker gateway. In the Asset Workspace, the user then enters a public mint address and explicitly chooses Inspect. The UI rechecks the current authenticated Account workspace and requires it to match the workspace used for identity verification; each Mainnet RPC read independently verifies Mainnet identity through the same gateway.

The inspector reads only the public mint account and its derived Metaplex metadata account at finalized commitment. It verifies the mint account is owned by the Classic SPL Token Program and validates the metadata account's Metaplex program owner and mint relationship before decoding it. It reports exact base-unit supply, decimals, mint/freeze authorities, metadata status, the observed slot and read time. Unsupported token programs are reported rather than decoded as Classic SPL. A missing or unreadable metadata account does not erase otherwise verified mint facts.

This is a read-only inspection path: it has no wallet, signer, transaction builder, simulation, submission, or token-write capability. The Asset Workspace now has a separate Mainnet public owner-token-account balance path. It queries only one supplied public owner and the exact previously verified mint, using `getTokenAccountsByOwner` with `jsonParsed` and `finalized`. The Worker rejects program-wide scans, extra filters, non-finalized commitment, other encodings and non-canonical owner/mint addresses. The client accepts no generic options for this method. The inspector verifies each returned account is owned by the Classic SPL Token Program, matches the requested owner and mint, has the expected decimals and a valid u64 raw amount, rejects duplicates and withholds results above 1,024 accounts. It reports exact totals and frozen-account counts. The Mainnet owner-balance path is integrated but not live-operational: the private `TOKEN_STUDIO_SOLANA_MAINNET_RPC_URL` secret remains unconfigured, so requests fail closed. Unit tests use mocked RPC responses; no live Mainnet provider result is claimed.

Saved asset references now distinguish `solana-devnet` and `solana-mainnet-beta`. The same public mint address can be stored separately for both networks. The existing version-1 browser-local archive format and prior DevNet references remain compatible; chain state, metadata and balances are not cached in these references.

## Mainnet RPC client status

An internal Solana Kit-based read-only Mainnet client now exists in `solana-mainnet-read-client.mjs`. Its public facade exposes only blockhash/height, account balance/info, fee/rent, mint-filtered token-account and transaction-status reads; each read first verifies the Mainnet identity through the authenticated Account Worker gateway. The raw RPC client is not exported, and the transport independently rejects methods outside the read-only allowlist. Response integers remain `bigint` through the browser-side Kit parser. Signature-status reads also verify the returned `confirmationStatus` against the requested level, because older Agave nodes may ignore the RPC commitment parameter.

This is an internal read-only foundation connected to the Asset Workspace through explicit, provider-gated Mainnet mint-inspection and owner-balance actions. Neither runs on page load. Mint inspection requires a successful explicit Mainnet identity check; owner balance additionally requires a verified Classic SPL mint, the same authenticated Account workspace and a user-supplied public owner address. The private provider secret remains unconfigured, so both paths fail closed and are not live-qualified. Mainnet issuance, simulation, transaction submission, token-management writes and liquidity remain unavailable.
