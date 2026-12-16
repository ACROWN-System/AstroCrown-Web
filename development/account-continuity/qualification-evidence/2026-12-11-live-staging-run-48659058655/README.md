# Live staging wallet/account browser qualification evidence

**Recorded:** 11 December 2026 (Asia/Kolkata)  
**Result:** PASSED  
**Workflow:** [AstroCrown live staging multi-window qualification #2](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/48659058655)  
**Source commit:** `e72666cc91d537fc03e660e7b224d50dc54aa7f1`  
**Staging origin:** https://astrocrown-account-staging-staging.sylvainbradford3.workers.dev/

## What this evidence proves

The run reached the deployed AstroCrown staging Worker and its isolated staging D1. It passed the Chromium three-window account qualification and created two synthetic, unfunded staging accounts. The report records three independent workspaces: two authenticated accounts with distinct account identifiers and one signed-out workspace.

The run passed these checks:

- The staging-specific page notice was shown and acknowledged independently in each workspace.
- Wallet-only connections recorded the wallet Terms and Privacy versions, without account creation, account linking or authentication signatures. The second wallet required a fresh agreement.
- Account terms and the separate permanent-owner warning were enforced before creating a new account.
- Two distinct synthetic owner wallets authenticated in two simultaneous workspaces; the third workspace remained signed out.
- Signing out of one workspace did not sign out the other.
- A secondary wallet was linked only after both the immutable owner and candidate wallet supplied off-chain signatures. The secondary wallet could not authenticate as, replace or recover the owner.
- Genesis remained separate; no automatic enrolment occurred.
- The original owner wallet authenticated back into the same account.
- Eight off-chain EIP-191 signatures were exercised; the test reported no uncaught JavaScript errors.
- The observed EVM RPC methods were limited to `eth_accounts`, `eth_chainId`, `eth_requestAccounts` and `personal_sign`. No transaction-capable method was called.

## Critical qualification boundary

This run used Playwright headless Chromium and a synthetic `window.ethereum` provider injected by the test script. The provider fixtures were labelled MetaMask and Rabby, but **the actual MetaMask or Rabby extension was not installed or driven by this test**. The run did not test TronLink, Solana Wallet Standard, Bitcoin browser wallets, hardware wallets, wallet popup UX, real extension account switching, or extension cancellation behaviour.

Therefore, this PASSED result qualifies the deployed account/session behaviour against controlled synthetic EVM providers. It is not a real-extension or all-chain qualification. Real MetaMask and TronLink hands-on checks are the next stage; Solana and Bitcoin provider families require their own real-provider checks.

## Environment and safety

The report explicitly records:

- Production database access: `false`
- Funded wallets: `false`
- Blockchain transactions: `false`
- Shared staging database access: `true`
- Synthetic staging accounts created: `2`
- Wrong-wallet verification response: HTTP `409`
- Browser page errors: empty array

The two synthetic, unfunded test accounts were intentionally retained in the isolated staging D1. They were not automatically deleted. Do not treat this run as proof of production readiness, payment readiness, Genesis enrolment, asset custody or spending authority.

No Cloudflare billing or production resource was changed by this browser qualification.

## Artifact custody and integrity

GitHub Actions artifact: [download the seven-day evidence archive](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/48659058655/artifacts/16460083357)

- Artifact name: `account-live-staging-browser-qualification-48659058655-1`
- Artifact ID: `16460083357`
- Size: 847,702 bytes
- SHA-256: `133ac4034bf91cc9103c607b4ca2c64cfb04435aafda66f7c3b7585f0d89d20d`
- Created: 10 December 2026 22:08:59 UTC
- GitHub expiry: 17 December 2026 22:08:58 UTC
- Archive contents: `report.json`, captured staging homepage HTML and the full-page browser screenshot.

The sanitized machine-readable report is committed alongside this record as `report.json`. The original ZIP was downloaded and independently SHA-256 checked against GitHub's digest. Keep that original ZIP as the immutable companion copy; the Git report and this record preserve the findings beyond the Actions retention window.

## Next qualification stage

Follow [Real wallet-extension and multi-chain qualification](./REAL-WALLET-EXTENSION-MULTICHAIN-QUALIFICATION.md). Start with the installed Edge MetaMask and TronLink extensions. First exercise wallet-only connect, then (only where appropriate) an off-chain challenge that stops at the HTTP 409 permanent-owner acknowledgement gate. Do not complete owner acknowledgement or create another real-wallet account during this first pass.

No transaction, token approval, transfer, swap, staking, payment, seed phrase, private key or WalletConnect/relay flow is part of this qualification.
