# AstroCrown account staging Worker

This Worker implements the wallet-first account model for the AstroCrown public staging environment. It is a staging qualification build, not the production commercial service.

## Identity model

- Each ordinary AstroCrown account has exactly one permanent, immutable primary wallet identity, represented by its chain namespace, chain reference and canonical public address. It is the sole account owner and sign-in authority; no owner-wallet replacement, ownership transfer, alternate recovery or administrator override exists.
- Primary sign-in is implemented for four families: EVM EOA / EIP-191; Solana mainnet / Wallet Standard Ed25519 or OCMS v1 message proof; Bitcoin mainnet browser wallets (UniSat, Xverse and Leather) / BIP-322 Simple restricted to P2WPKH and single-key P2TR; and TRON mainnet / TronLink TIP-191.
- All four families use the same AstroCrown account, server-side one-use challenge and session lifecycle. A wallet connection alone does not authenticate the user. The browser and Worker verify the exact selected address and supported network/proof method.
- Losing access to the designated owner wallet permanently loses access to the AstroCrown account. AstroCrown provides no account-recovery process or alternate route back into the account. If the user independently regains control of the exact same wallet through that wallet's own software or backups, they may sign in normally; AstroCrown does not restore or recover the account.
- AstroCrown never requests or stores a wallet private key, seed phrase, mnemonic or recovery words.
- The signed challenge proves control for account authentication only. It does not authorize a blockchain transaction, token approval, transfer, payment or spending permission.
- The browser presents actually detected compatible providers and requires explicit provider/address selection. A logo or catalogue entry is not proof that a wallet brand/device is supported.
- New account creation requires two independent server-verified acknowledgements: acceptance of the current Terms of Use and Privacy Policy, and acknowledgement of the owner-wallet-loss notice. Their versions and timestamps are stored with the account.
- The ordinary account-level additional-wallet link feature is currently qualified only for EVM-primary accounts. Both the immutable owner wallet and additional EVM wallet must independently sign fresh EIP-191 challenges and the user must explicitly authorize the wallet-capabilities-only scope. Solana-, Bitcoin- and TRON-primary accounts cannot currently use this account-level link lifecycle.

## Immutable owner-wallet lifecycle

There is no AstroCrown account-recovery, owner-wallet replacement or ownership-transfer process. If the designated owner wallet is lost, account access is permanently lost. Additional wallets cannot sign in, recover access, become owners or replace the owner wallet. Disconnecting the owner wallet is a session logout only: the server deletes the current session and clears its cookie while preserving the immutable owner-wallet record.

Additional linked EVM wallets can be unlinked at any time. Unlinking sets the wallet inactive and clears its AstroCrown permission authorization. The same wallet may be linked again later, but only after fresh owner-wallet and additional-wallet signatures over a new one-use challenge and fresh explicit wallet-capabilities authorization. Previous permissions do not reactivate. An unlink does not revoke external on-chain token approvals or smart-contract permissions; those require their own on-chain revocation transactions.

The wallet-only schema migration adds versioned wallet-loss acknowledgement fields, expires sessions for obsolete non-wallet accounts, deletes disposable passkey-only test accounts that are not tied to immutable governance audit records, and removes the obsolete passkey/recovery-key authentication tables and routes. Immutable governance audit references are retained rather than silently deleted.

## Genesis Programme relationship

Genesis is a programme profile and entitlement set attached to the signed-in AstroCrown account. It is not a second user account and does not have its own login, recovery key, session cookie or authentication route.

The Worker passes the already-authenticated AstroCrown account ID and its primary wallet to the Genesis API. Genesis currently supports Ethereum/EVM, TRON and Solana programme identities; those supported primary wallets can resolve or create a Genesis profile under the same AstroCrown account ID. Bitcoin-primary accounts can sign in to AstroCrown but are not currently mapped to a Genesis profile or programme payment network. Genesis-specific additional programme addresses use a separate fresh off-chain proof and are not AstroCrown account-login wallets.

The programme database remains separate from the ordinary account database because it stores programme profile, allowance, payment-evidence and public-ledger records. This is data separation, not account separation. The legacy supporter login endpoints return HTTP 410 and no longer create a separate member session. Legacy financial-reference tables are retained as historical data structures; they are not an active account or sign-in system.

## Payment and automation safety

Payment intake, qualifying payment acceptance, floor-price purchases and automatic token issuance remain disabled. A normal account login or secondary-address signature never authorizes spending.

Before any future payment feature can be enabled, it must present the asset, exact amount, network, destination and fee information and require a separate wallet confirmation for that payment. No unlimited allowance or standing spending permission is enabled by sign-in.

Any future bot or automated payment integration must be separately and explicitly authorized with narrowly scoped assets, networks, destinations and actions; per-transaction and cumulative limits; a clear expiry; straightforward revocation; and an audit trail. No such authorization is implemented or active in this staging release.

## Main account API

- `POST /api/account/primary-wallet/options` and `/verify`: EVM EOA EIP-191 challenge and signature verification.
- `POST /api/account/primary-wallet/solana/options` and `/verify`: Solana mainnet Wallet Standard message challenge and server-side Ed25519 / OCMS v1 proof verification.
- `POST /api/account/primary-wallet/bitcoin/options` and `/verify`: Bitcoin mainnet BIP-322 Simple challenge and verification for supported P2WPKH / single-key P2TR browser-wallet providers.
- `POST /api/account/primary-wallet/tron/options` and `/verify`: TRON mainnet TronLink TIP-191 challenge and server-side signer recovery.
- `GET /api/account/status`: return the authenticated account state, immutable owner-wallet identity and currently active linked wallets.
- `POST /api/account/wallet-links/options` and `/verify`: link or unlink an additional EVM wallet for an EVM-primary account using a one-use challenge, owner signature, and (for linking) the additional-wallet signature plus fresh explicit capability authorization. This account-level link lifecycle is not enabled for Solana-, Bitcoin- or TRON-primary accounts. Unlinking revokes AstroCrown permission; later relinking requires fresh proofs and authorization.
- `POST /api/account/logout`: revoke the current account session without changing or deleting the immutable owner-wallet association.
- `GET /api/genesis/me`: resolve the Genesis profile using the current AstroCrown account session. It does not authenticate a separate Genesis identity.
- `POST /api/genesis/wallet-link/challenge` and `/verify`: link an additional programme address using a separate off-chain ownership proof.
- `GET /api/supporters/status`: return the public read-only programme status. It never enables a payment or transfer.

The old passkey registration, login, recovery and security-management routes are not part of the wallet-only Worker. Requests to unknown routes fail closed.

## Database layout

- `acrown-account-staging` D1: ordinary AstroCrown accounts, primary-wallet challenges, sessions and governance data.
- `acrown-supporters-mainnet` D1: Genesis programme profile, linked public addresses, entitlements, programme controls, payment evidence and public-ledger data. It is not a second sign-in database.

Programme migration files live under `migrations/supporters/`. They retain immutable contribution, purchase, entitlement and public-ledger evidence while removing obsolete standalone member authentication challenges and sessions.

## Staging and qualification

The staging workflow is manual, restricted to `main`, and requires the explicit free/no-card confirmation and isolated-staging authorization. It applies the account and programme migrations, deploys only the staging Worker, installs the staging HMAC secret and runs remote HTTP smoke checks.

The deployed staging Worker has passed initial remote HTTP smoke checks, but this is not full browser qualification. A real browser test must still verify each of the four primary sign-in families, exact provider/address selection, fresh signup and returning-user sign-in, sign-out, wrong-wallet rejection, cancellation, wrong-network/account-change and replay/invalid-signature paths. It must also verify Genesis access for EVM, TRON and Solana accounts, the expected lack of Genesis mapping for Bitcoin-primary accounts, and the EVM-primary-only account-level additional-wallet lifecycle. Confirm that no transaction or token approval is requested.

The existing detailed checklist includes:
1. Account creation only after both checkboxes are selected.
2. Wallet-provider and account selection.
3. Repeat sign-in with the same wallet.
4. Sign-out and rejection of a different wallet.
5. Genesis profile access within the same AstroCrown account.
6. Link an optional additional EVM browser wallet only after the immutable owner and additional wallet both sign a fresh capability-scoped challenge.
7. Unlink an additional wallet with owner authorization, confirm its capability permission is revoked, and relink it only after fresh proofs and explicit authorization.
8. Reject attempts to use an actively linked additional wallet as a second AstroCrown account owner.
9. Confirm owner-wallet logout ends the session while preserving the owner association.
10. No transaction or token approval is requested during sign-in, linking or unlinking.

Use synthetic account details and a disposable wallet with no valuable assets. Do not enable real payment features or production access from this staging environment.
