# Permanent AstroCrown Account and Genesis Data Continuity Requirements

**Owner amendment date:** 1 December 2026  
**Status:** OWNER-ACCEPTED PRODUCT REQUIREMENT / DATA-PROMOTION AND DISASTER-RECOVERY IMPLEMENTATION REQUIRED  
**Scope:** Wallet-only AstroCrown accounts, attached Genesis Programme identities, qualifying-payment records, programme-wide purchase allowance, ACS floor-price purchases and ACROWN delivery history.

**Authority:** This document supplements and takes precedence over earlier staging-only wording in the [Wallet-Only Account Identity and Transaction Safety Requirements](WALLET-ONLY-ACCOUNT-AND-TRANSACTION-SAFETY-REQUIREMENTS.md) and the [Production-Parity Staging and Three-Pass Cleanup Requirements](PRODUCTION-PARITY-STAGING-AND-THREE-PASS-CLEANUP-REQUIREMENTS.md) wherever those documents describe wallet-owned user accounts or Genesis participant records as temporary or disposable.

## 1. Permanent account identity

An AstroCrown account is a permanent, wallet-owned platform identity. It is not a temporary staging login, disposable test account, temporary Genesis membership or one-release profile.

- The first explicitly selected and successfully verified primary wallet is the immutable account owner and authentication/recovery authority.
- The internal AstroCrown account ID is stable for the life of that account.
- A code deployment, hostname change, database migration, platform upgrade, Genesis launch or production cutover must not require the user to create a replacement account, choose a new owner wallet or repeat registration.
- The same stable AstroCrown account ID and exact primary wallet remain associated after environment promotion.
- The existing no-recovery rule remains in force: if the original primary wallet and all provider-side restoration methods are irretrievably lost, the user loses access to that identity. This is not permission to transfer the identity to another wallet.

## 2. Genesis belongs to the same permanent account

Genesis is a programme attached to the ordinary AstroCrown account, not a second login or independent account.

The Genesis profile is bound by its unique `astro_account_id` to exactly one AstroCrown account. Preserve, under that same stable account identity:

- the Genesis identity/profile ID, primary wallet and verified network-address links;
- the unique public display name and avatar;
- Genesis Member qualification, badge status and award evidence;
- qualifying-payment intents, verified/finalized payment records and original chain evidence;
- the programme-wide USDT allowance state and append-only allowance event ledger;
- floor-price purchase intents, approved ACS quote/snapshot evidence, settlement records and reservations;
- ACROWN delivery address proof, delivery transactions, receipts and reconciliation/correction events;
- wallet-loss acknowledgement and accepted Terms/Privacy policy versions and timestamps;
- relevant account/security audit records.

Do not convert the global programme-wide allowance into a personal per-wallet balance. The payment actor remains attributable in the event ledger; the allowance remains shared according to the approved Genesis rules.

The Genesis 180-days-of-inactivity clock applies only to the unused remainder of the shared programme-wide purchase allowance. It does not delete the AstroCrown account, Genesis profile, Genesis Member status, gold DNA badge, verified payment history, completed purchases or delivery records.

## 3. Permanent records versus disposable test material

The current Cloudflare staging deployment uses separate account and Genesis D1 databases. Their separation is a security and domain boundary; it does not mean that real account identities or Genesis financial history are temporary.

**Permanent records must not be removed by staging cleanup**, including account IDs, primary-wallet ownership, consent records, Genesis profile/address links, verified payment evidence, allowance state/events, badges, purchases, deliveries or audit history.

Only explicitly identified synthetic qualification fixtures may be reset or deleted. These include disposable test accounts and wallets created solely for automated/manual test cases, synthetic transactions, test sessions, one-time challenges, mock evidence, caches and test-only secrets. A user creating an account intended for AstroCrown and Genesis must use the wallet they intend to retain as the account's permanent owner, not a disposable test wallet.

The staging account and Genesis D1 database identities must remain pinned. Routine application deployments and migration runs must preserve those database UUIDs and existing rows. Never recreate a database by name, replace it with an empty database, reset it as a cleanup shortcut or delete it because the Worker or a code branch is being replaced.

## 4. Staging-to-production data promotion

Staging and production must continue to use separate databases, secrets, origins, cookies, session signing keys and runtime bindings. Permanent account records are promoted through a reviewed, explicit data migration; staging and production databases are never shared at runtime.

Before the first production cutover, implement and qualify an idempotent, evidence-recorded migration that:

1. Takes a recoverable, integrity-checked snapshot of both the account and Genesis databases and records schema/migration versions, source database UUIDs, row counts and cryptographic export digests.
2. Places account creation and all Genesis payment, allowance, purchase and delivery mutations into a controlled maintenance/read-only state for the cutover snapshot. There must be exactly one active writer for the shared programme allowance and financial event ledger.
3. Exports and imports records in foreign-key/dependency order while preserving the original AstroCrown account IDs, Genesis identity IDs, primary wallet addresses, `astro_account_id` bindings, exact public wallet addresses and immutable event/transaction identifiers.
4. Preserves all verified financial evidence, programme-wide earned/reserved/consumed allowance state, multiplier/rules version and append-only events. Recalculate and compare derived totals from the immutable source events; never invent replacement entitlements or credit the same on-chain transfer twice.
5. Migrates account consent and policy-version evidence. Do not migrate active sessions, raw tokens, challenges, nonces, rate-limit counters or browser state; invalidate sessions and require users to sign in again with the same original owner wallet.
6. Verifies unique constraints, one-to-one account/Genesis binding, foreign keys, address ownership links, payment uniqueness, allowance arithmetic, event digests, badge state, purchase/delivery evidence and row-count/digest reconciliation.
7. Performs a real-browser sign-in and read-only Genesis profile/ledger check against the production candidate using the same owner wallet, without submitting a payment or transaction.
8. Records independent approval, switches the public route to the production service, and retains the source staging snapshot read-only and recoverable until the approved rollback/retention period has elapsed.

A failed or incomplete promotion must leave the staging source intact and authoritative. It must not lead to a new account registration, a different owner wallet, an empty Genesis profile or a second payment credit. Rollback must not roll back or corrupt financial history.

## 5. Backup, retention and restore

Permanence requires a recoverable record, not merely a database that happens to survive an ordinary code deployment.

- Establish a scheduled, independently recoverable backup/export process for both the account database and Genesis programme database.
- Backups must be encrypted, access-controlled, versioned and integrity-checked. Keep signing keys and backup-encryption keys outside the exported data.
- Define an approved retention period appropriate to permanent account records and financial/audit evidence. Do not apply disposable-test-data deletion schedules to these records.
- Qualify restoration into isolated databases and verify account/Genesis bindings, append-only evidence, global allowance state and purchase/delivery reconciliation before relying on a backup.
- Record last successful backup, restore test, schema version and recovery point. A provider's short point-in-time recovery window alone is not a permanent archive or disaster-recovery plan.
- A backup or restore must never create two simultaneously writable copies of the Genesis programme-wide allowance or payment ledger.

## 6. Genesis real-value payment requirement and activation boundary

AstroCrown account registration and Genesis Programme enrolment are separate processes. Creating the permanent AstroCrown account has no registration fee, and the wallet-owner proof is an off-chain message rather than an on-chain payment. Account creation does not create a Genesis profile, enrol the user in the programme or confer Genesis Member status. An account owner who chooses to participate must deliberately start the separate Genesis enrolment process. Within that programme flow, Genesis Member qualification requires at least the published minimum qualifying USDT acquisition to be independently verified and finalized. The qualifying principal is not a fee for the AstroCrown account or for the badge; it is an acquisition processed under the approved multiplier rules, adding USDT-denominated purchase capacity to the shared programme-wide allowance for eligible identities to use in later, separate ACROWN purchases at the approved ACS pure floor. The exact minimum, multiplier allocation, resulting allowance, destination and separate network fee must be displayed before payment confirmation.

Real Genesis payment acceptance is a required programme capability, not a feature that is intended to remain permanently disabled. When the Genesis Programme officially opens its qualifying-payment and later ACROWN floor-purchase stages, it must accept the approved real mainnet USD₮ payments on the explicitly enabled networks and process the associated programme rights.

The two participant stages remain distinct:

1. **Genesis qualifying payment:** the registered and independently verified source address sends the exact USDT principal to the verified Genesis treasury. The backend independently verifies canonical asset, chain, source, destination, exact amount, transaction/event identity, success and finality. Only final verified evidence may credit the programme-wide USDT purchase allowance using the approved multiplier/rules version.
2. **Later ACROWN floor-price purchase:** an eligible pre-freeze Genesis identity uses the remaining shared programme-wide USDT allowance to request a separate purchase. A fresh, approved ACS floor quote determines the exact USDT principal and corresponding ACROWN quantity. The full purchase principal goes to the separately verified ACS reserve destination counted in V. Delivery to the independently verified Solana destination is a separate, reconciled operation.

Participant network fees are paid separately by the user and must not be deducted from either USDT principal or the ACS reserve value V. A wallet connection or off-chain account-ownership signature never submits, approves or pays either transaction.

**Current release boundary:** the staging Genesis API currently reports payment acceptance disabled. The three network routes, receiving-address custody proofs, independent RPC/finality and settlement service, final multiplier/rules publication, qualified ACS floor snapshots, ACROWN mint/inventory/signer and operational/legal gates are not all complete. Therefore no Genesis payment may be accepted or represented as active today. This is a current activation gate, not a change to the product requirement that Genesis will accept real value when officially opened.

## 7. Multiplier and floor-price rule integrity

The qualifying-payment multiplier does not promise a fixed token quantity by itself. Under the documented Genesis architecture, verified qualifying payments add to one shared USDT-denominated purchase-allowance pool. A later, separate ACROWN floor-price purchase uses the contemporaneous approved ACS pure-floor quote and exact integer/rational arithmetic to determine the corresponding ACROWN quantity.

The currently tracked Genesis implementation specification describes a proposed declining multiplier schedule of 30×, 25×, 20×, 15× and 10× across successive USDT 10,000 qualifying-payment tranches, while also marking the schedule and its 25:1 illustration as pending owner approval/publication. Do not silently treat that proposal as activated economic policy. The authoritative rules file must be reconciled to the final owner-approved multiplier schedule, qualifying-payment target/cap, tranche-boundary semantics, rounding mode, minimum/maximum payment, allowance cap, expiry and ACS compatibility before any payment intent can be accepted or any numeric entitlement can be promised publicly.

After approval, every qualifying payment must store the immutable rules version and exact tranche allocation used. Later purchases must cite the approved ACS snapshot/version and the exact quote evidence. Historical rights are not repriced when later programme totals or multiplier tiers change.

## 8. Release acceptance criteria

The permanent-account and Genesis continuity requirement is not complete until all of the following are evidenced:

- Account creation stores a stable account ID, exact primary-wallet authority and both consent receipts.
- A Genesis profile is attached to the same account ID through the unique `astro_account_id` binding.
- Application deployments do not recreate, empty, replace or delete either D1 store.
- Disposable fixture cleanup leaves all permanent account and Genesis records unchanged.
- Automated backup and isolated restore tests preserve wallet ownership, Genesis profile, payment evidence and programme allowance state.
- A staging-to-production migration preserves exact IDs and financial history, invalidates old sessions safely, and allows the original owner wallet to sign into the promoted account without re-registration.
- A duplicate-import/retry test cannot duplicate qualifying-payment credits, allowance events, purchases or ACROWN deliveries.
- Genesis mainnet payment activation remains fail-closed until every applicable treasury, token, RPC/finality, programme-rule, ACS, inventory, custody, legal and operational gate passes.
- After activation, end-to-end tests prove exact USDT receipt, approved multiplier credit, shared-pool reservation, separate ACS floor-price purchase, full reserve principal, separate fee disclosure and verified Solana delivery.

Until these gates are completed, the account must still be described as a permanent wallet-owned identity by product design, while cross-environment promotion and disaster-recovery completion must be reported honestly as outstanding engineering work. Never describe the account as disposable or imply that Genesis payment acceptance is already open.
