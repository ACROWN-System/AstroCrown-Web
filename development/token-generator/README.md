# AstroCrown Token Studio

**Product name:** Token Studio  
**Current implementation:** DevNet-only Solana fungible-token creation candidate. Mainnet is the default configuration target, not an issuance authorization. Testnet and Mainnet issuance remain unavailable. The merged implementation has not yet been deployed to the staging site.

## Product principles

- One provider-neutral composer uses explicit per-chain capability gates. An adapter is enabled only when its network identity, token program, wallet, transaction, fee, recovery and verification paths have been implemented and qualified.
- Mainnet remains the default configuration mode, but the selector never enables Mainnet signing or deployment. Testnet remains a separate configuration-only option until its own adapter passes qualification.
- The first live issuance standard is **Classic SPL Token + Metaplex Token Metadata**. Token-2022 extensions remain a separate future option; this first path favours conventional fungible-token compatibility.
- A creator-declared reference price is not a market price, redemption promise, exchange quote or liquidity pool.
- Service, provider and network costs remain separate. Missing provider prices stay pending and are never presented as zero. Checkout and payment are not connected.
- Token Continuity is an optional managed service. The token and canonical permanent publication do not depend on subscription renewal.

## Solana DevNet issuance flow

Live issuance is restricted to the fixed official Solana DevNet RPC endpoint and the expected DevNet genesis hash. It cannot be redirected to another cluster.

1. The user deliberately selects DevNet and presses **Verify DevNet network identity**. The bounded, read-only `getGenesisHash` request must return the exact expected DevNet identity.
2. The user chooses a detected Wallet Standard provider and approves a public-address connection. Silent reconnect and browser persistence are disabled.
3. The user separately presses **Enable DevNet transaction signing**. The wallet is reconnected through a transaction-signing client, the same public address is checked, and legacy transaction support is required. This is a separate approval from connecting the public address.
4. The user prepares a token transaction. Preparation creates an ephemeral mint signer in memory, derives the Metaplex metadata PDA and optional associated token account, builds the exact instructions, checks the legacy transaction-size limit, obtains live account-rent amounts, requests the fee for the exact compiled message and reads the connected wallet's available DevNet SOL balance. No wallet signature or transaction submission occurs during preparation.
5. The review shows the token name and symbol, decimals, initial supply in base units, destination wallet, metadata URI, mint/freeze authority policy, mint/metadata/recipient-account rent, network fee, total required SOL and available wallet balance. Token creation remains disabled when the balance is insufficient. The balance is queried again immediately before signing. The quote is tied to a recent blockhash and cannot be reused after expiry.
6. Only after the user presses **Create token on DevNet** does Token Studio request the wallet signature. The transaction atomically creates and initializes the mint, creates the Metaplex fungible metadata account, optionally creates the recipient ATA and mints the initial supply, and optionally revokes mint authority last. A failure does not intentionally leave a partially created token.
7. After submission, Token Studio waits for finalized status and independently reads back the mint, metadata and recipient token account. It compares decimals, supply, authorities, name, symbol and URI with the user's reviewed configuration.

The DevNet transaction path does not request airdrops, generate or store a wallet seed, transfer funds to an AstroCrown account, process payments, create liquidity, or publish off-chain artwork. Users supply their own test SOL using an appropriate wallet/faucet process. DevNet assets have no real-world value; DevNet is a shared, rate-limited test network that may reset.

## Authorities and metadata

- Retained mint authority means the connected creator wallet can mint additional supply later. That capability is disclosed in the review.
- Retained freeze authority can freeze token accounts under the Token Program rules. It is optional and disclosed separately.
- Metaplex metadata is created mutable, with the creator wallet retained as metadata update authority. The review discloses that this wallet can later change the on-chain name, symbol and URI. Finalized verification checks the metadata account's mint, update authority and mutability.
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

## Transaction safety and recovery

- The issuance adapter has one fixed DevNet RPC URL and re-verifies the DevNet genesis hash before signing and again before read-only recovery.
- It rejects non-DevNet configuration, unsupported wallet transaction versions, oversized transactions, missing fee quotes and expired blockhashes.
- The exact public signature, mint address, blockhash expiry and intended public token configuration are written to same-origin browser `localStorage` immediately after signing and before RPC submission. The record is available across Token Studio tabs and subsequent visits in the same browser profile. Wallet credentials, signer objects, keypairs and private keys are never stored.
- The browser's Web Locks API is required for transaction issuance. An exclusive origin-wide lock is held across wallet signing, submission and finality polling, so two Token Studio tabs cannot start concurrent issuance flows. A tab that sees another tab's pending recovery record blocks further creation.
- If submission or finality is uncertain, another creation is blocked. **Check previous transaction** performs a separate read-only reconciliation. The lock is cleared only when the transaction is proven failed, proven expired and unlanded, or finalized with the expected mint/metadata/supply state verified. Unknown, pending or mismatched results remain locked.
- If persistent browser storage or cross-tab locking is unavailable, the separate transaction-signing connection is refused; Token Studio will not submit a transaction that cannot be safely serialized and reconciled.
- CI tests use local fakes and static checks. They must never submit a DevNet transaction or contact the public Solana RPC for mint creation.

## Explicitly unavailable

- Solana Testnet issuance and every Mainnet transaction/signing/deployment path.
- Ethereum, BNB Smart Chain, Polygon, Avalanche, TRON, Bitcoin and other candidate adapters.
- Payment, checkout, token purchase, automatic airdrop, automatic fee sponsorship, liquidity pool creation, DEX/exchange integration and market-price claims.
- Token image/animation upload, off-chain metadata hosting/pinning, permanent publication, directory registration and annual Token Continuity operations.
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

The Account Browser Wallet Qualification workflow also runs `scripts/test-token-studio-browser-qualification.py` against the isolated local HTTPS Worker. It injects a synthetic Wallet Standard DevNet provider and intercepts every Solana DevNet RPC request with local fixtures. It verifies that Mainnet remains the default, DevNet selection alone does not issue a request, identity verification requires an explicit click, public-address connection and transaction-signing setup are separate approvals, and preparation displays the exact fee/rent/balance review without invoking wallet signing or transaction submission. It then exercises two failure paths after the final Create action: a balance reduction after review must be caught before the wallet-signature prompt, and an explicitly rejected synthetic wallet-signature request must produce no signed transaction, recovery record or `sendTransaction` RPC. The test never produces a valid wallet signature or broadcasts a transaction; it uses no real wallet, live DevNet endpoint, funded account or blockchain write.

## Deterministic local tests

From the repository root:

```sh
node --check development/token-generator/chain-capabilities.mjs
node --check development/token-generator/pricing.mjs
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
