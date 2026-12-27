# Token Studio competitive benchmark — candidate cohort

**Research snapshot:** 2026-12-28  
**Purpose:** define a reproducible candidate set and benchmark method for AstroCrown Token Studio.  
**Important:** this is not a market-share ranking, a verified popularity ranking, or a claim that these are objectively the five largest token generators.

## Why these five candidates

This cohort was chosen to represent materially different product approaches rather than to imply a ranking:

| Candidate | Reason for inclusion | Initial evidence to examine |
|---|---|---|
| Smithii | A no-code multi-chain creator with a clear Solana creation flow, authority options, metadata handling and adjacent launch tools. | Creation steps, wallet-first entry, bundled metadata, authority choices, fees and separate launch utilities. |
| Bitbond Token Tool | A broad tokenization and lifecycle-management platform spanning EVM and non-EVM chains. | Token templates, testnet availability, token management, sales, distribution, vesting and supported chain differences. |
| PinkSale | A token creator integrated with presales, launchpads and liquidity workflows. | Wallet-first creation, token standards, irreversible settings, presale configuration and automatic/manual liquidity paths. |
| CoinFactory | A large chain-specific tool catalogue with creation, authority, distribution and liquidity operations. | Network-specific variation, tool discoverability, creation-to-management hand-offs and testnet coverage. |
| CreateMyToken | A fast template-oriented token generator with a separate wallet/network-based token manager. | Minimal creation flow, network coverage, template constraints, return-user token discovery and management. |

Selection is based on product-scope relevance, official public workflow documentation and the different friction patterns each candidate can expose. It does not rely on unverified traffic, customer counts, social followers, search rank or unsupported claims of “most popular”.

## Dated primary-source register

The following official pages were reviewed for the 2026-12-28 snapshot. Product pages can change; reviewers must re-check them before a comparative usability study and record the access date.

### Smithii
- [Official token creator](https://tools.smithii.io/token-creator): network selection, token fields, wallet signing and advertised creation flow.
- [Official Solana token creator](https://tools.smithii.io/token-creator/solana): Solana token fields, metadata, authority choices and stated fee information.
- [Official product site](https://smithii.io/en/): describes the wider create/manage/liquidity/airdrop/vesting toolkit.

### Bitbond Token Tool
- [Official Token Tool](https://tokentool.bitbond.com/): product scope including creation, sales, airdrops, lockers, vesting, streams and portfolio tools.
- [Supported chains and addresses](https://docs.bitbond.com/asset-tokenization-suite/token-tool/intro-token-tool/protocols-and-blockchains): chain, testnet and token-standard matrix.
- [Official pricing](https://tokentool.bitbond.com/pricing): published product pricing and package distinctions.

### PinkSale
- [Official token creation page](https://www.pinksale.finance/token/create): supported chain choices and wallet-first entry.
- [Standard token creation guide](https://docs.pinksale.finance/token/create-a-standard-token): required fields, fees and wallet confirmation for a standard token.
- [Solana token creation guide](https://docs.pinksale.finance/solana/create-a-token): Solana creation flow and authority explanations.
- [Presale creation guide](https://docs.pinksale.finance/launchpads/create-a-launchpad): token verification, launch configuration and listing choices.

### CoinFactory
- [Official token generator](https://coinfactory.app/en/generator): advertised network coverage and token generation workflow.
- [Official product catalogue](https://coinfactory.app/en): network-specific creation, management, distribution and liquidity tools.

### CreateMyToken
- [Official product site](https://www.createmytoken.com/): advertised chain selection, token generation and template features.
- [Official Token Manager](https://www.createmytoken.com/token-builder/tools/manage-tokens/): wallet- and network-based discovery and management of created tokens.

## Benchmark method required before claims

The current source review is product-documentation research, not a timed usability study. Before publishing a competitor comparison or claiming lower friction, the research owner must:

1. Re-verify each candidate's current supported networks, token standards, testnets, fees and documented management functions.
2. Select equivalent tasks that each candidate genuinely supports. Do not penalize a product for a task outside its stated scope.
3. Record exact task setup, date, browser/device, network, wallet type and starting conditions.
4. Measure completion time, number of steps, external context switches, repeated data entry, wallet prompts, unclear/irreversible decisions, disclosed versus unexpected cost, errors, recovery and post-task confidence.
5. Repeat tests with multiple participants and report sample size, medians/ranges and limitations. Do not generalize from one test or one Reddit complaint.
6. Keep first-use and return-use journeys separate. In particular, test whether a returning user can locate a project, resume it and understand its current state.
7. Record the source URL and capture/recheck date for every fact, and distinguish directly observed behaviour from vendor claims and secondary commentary.

## Initial comparable task set

- Configure a basic fixed-supply token without signing or connecting a wallet, where the candidate permits pre-connection exploration.
- Create a standard token on a common supported network and record the exact number and order of wallet prompts and transactions.
- Set or revoke the available token authorities and record which effects are reversible.
- Complete the metadata/artwork portion of creation and determine whether publication is included, external or separately charged.
- Find and inspect a previously created token on a later visit.
- Perform one supported post-creation operation, such as metadata update, distribution or liquidity setup.
- Recover from a rejected wallet signature or ambiguous transaction without creating a duplicate token.

## Limitations and guardrails

- Chain coverage varies by product and changes over time. Compare only a network/token-standard combination currently documented by the candidate.
- Fees quoted by a product may exclude chain gas, account rent, optional authority actions, storage, launchpad fees or liquidity capital. Record each separately.
- A vendor's “audited”, “verified”, “compatible” or “instant” claim is recorded as a vendor claim until independently evidenced.
- A platform's number of created tokens, users or tools is not independently validated by this document.
- A candidate may be removed or replaced only with a documented rationale and updated primary-source evidence.
- The goal is to identify and remove friction while preserving user control and portability. No benchmark outcome justifies hidden lock-in, coercive defaults, deceptive pricing or obstructing token export.
