# Live Staging Account and Wallet Browser Qualification — 25 December 2026

**Result:** PASS for the scoped live-staging Chromium qualification.  
**Repository:** `ACROWN-System/AstroCrown-Web`  
**Qualified source commit:** `eb2c493318d0184402b7a8441eb7125e3e6b8dcf`  
**Deployment workflow run:** [51793667838](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/51793667838)  
**Browser qualification workflow:** [Account Live Staging Browser Qualification](https://github.com/ACROWN-System/AstroCrown-Web/actions/workflows/account-live-staging-browser-qualification.yml)  
**Qualification run:** [51798747622](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/51798747622)  
**Environment:** Deployed AstroCrown staging Worker with its isolated staging D1 database.  
**Staging origin:** `https://astrocrown-account-staging-staging.sylvainbradford3.workers.dev`

## 1. Scope

This run exercised the wallet-owned account experience and independent browser workspaces against the deployed staging Worker. It is a live-staging integration qualification for the account and wallet scope; it is not a production qualification and does not qualify the Token Generator.

## 2. Execution and result

The manually dispatched workflow ran on `main` at the exact qualified source commit above. Both jobs completed successfully:

1. `Verify live-staging qualification authorization` — SUCCESS.
2. `Chromium three-window qualification against deployed staging Worker` — SUCCESS, including exact staging-origin reachability, the three-window browser journey, and sanitized evidence upload.

The machine-readable report records `PASSED` across 28 test-step records and reports no uncaught page errors (`page_errors: []`).

## 3. Verified behaviours

The report records successful verification of:

- Session panel alignment below the sticky header and fixed viewport-frame behaviour during scrolling.
- Session panel placement at 768px tablet and 390px mobile widths, with the panel remaining within the viewport.
- Passive restoration of a previously connected wallet after refresh and in a new tab.
- Wallet connection failure handling, explicit re-addition, disconnection, reconnection and fresh passive verification before a wallet is shown as connected.
- Account creation only after the separate owner acknowledgement, followed by confirmation of the new account and permanent primary owner.
- Private profile settings persisting across reload without public publication.
- Three simultaneous top-level workspaces retaining two distinct authenticated accounts while a third workspace remains signed out.
- Signing out of one workspace leaving the other workspace authenticated.
- Rejection of a linked secondary wallet as a substitute for the immutable primary owner wallet.
- Genesis profile access remaining separate from automatic programme enrolment.

The browser used off-chain EIP-191 signatures only. The report records no funded wallets and no blockchain transactions. Its recorded RPC methods were `eth_accounts`, `eth_chainId`, `eth_requestAccounts` and `personal_sign`.

## 4. Isolation and retention boundary

The workflow accessed the isolated staging D1 environment and created two synthetic, unfunded staging accounts. The workflow explicitly states that any such accounts successfully created remain in staging and are not automatically deleted. They are therefore treated as retained staging test data.

The report records:

- Production database access: `false`.
- Funded wallets: `false`.
- Blockchain transactions: `false`.
- Synthetic staging accounts created: `2`.
- Owner wallet immutable: `true`.
- Linked secondary wallet can authenticate as owner: `false`.

No production deployment, production database operation, funded-wallet action or on-chain transaction was part of this qualification.

## 5. Evidence and provenance

The public-safe evidence derivatives are stored under `development/account-continuity/evidence/` (the audit record is stored in `development/audit/Completed/`):

- `account-live-staging-browser-qualification-51798747622.json` — machine-readable report with the synthetic staging account identifier redacted for public repository retention.

The original Actions archive also contains the browser screenshot and the captured staging homepage HTML. Those binary/page-snapshot files are not duplicated into the public repository; the archive link below retains the original files during its availability period.

The original Actions artifact was 852,790 bytes and had SHA-256:

`ed926c71545b8488f10b70f647570ad5d089622aca9733dfe59eb057ab9ea934`

The original unredacted report inside that archive had SHA-256:

`9ce183834d2bd5ca3ba8888c7bc429d5d4a5f74ab0020d0f262c0ba6aa2e79ff`

The public-safe derivative report has SHA-256:

`a46b28571b7aaff7c5a733b408eff9dae164579a49f63cf057a6a0025d33a409`

The original Actions archive remains available from [workflow run 51798747622](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/51798747622) until its stated expiry on 1 January 2027. Its full HTML page snapshot is intentionally not duplicated in the public repository because it is a complete copy of a page already represented by the repository's source; the original archive retains that file during its availability period.

## 6. Limitations and next qualification boundary

This was automated Chromium testing using synthetic wallet-provider fixtures and off-chain signatures. It does not establish interoperability with every installed real wallet extension, hardware wallet, browser or operating system. It is not a production security certification, and it does not qualify token creation, RPC deployment, DEX integration, token payments, liquidity or any Token Generator transaction path.

The result should be described only as a successful live-staging Account and Wallet browser qualification for the exact source commit and test scope above.
