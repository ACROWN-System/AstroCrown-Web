# Wallet-Only Multi-Chain Account Staging Qualification

**Audit ID:** AUDIT-2026.12.01-001  
**Date:** 1 December 2026  
**Repository:** ACROWN-System/AstroCrown-Web  
**Source candidate commit:** 8e76a634890c0e72aee45fb5e8c22df9068cf37c  
**Merged implementation:** [PR #230 — Complete wallet-only multi-chain AstroCrown account sign-in](https://github.com/ACROWN-System/AstroCrown-Web/pull/230)  
**Staging repair:** [PR #237](https://github.com/ACROWN-System/AstroCrown-Web/pull/237)  
**Staging deployment:** [Workflow run #21](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46522388765)  
**Work state:** ACTIVE — automated and initial remote checks passed; real-browser wallet qualification remains BLOCKED  
**Scope:** Ordinary AstroCrown wallet-only account authentication, the shared immutable-primary identity lifecycle, Genesis account attachment boundaries and the public Cloudflare staging Worker.

> This is a scoped development qualification record, not an independent security audit, penetration test, ASVS conformance assessment, certification or production-release approval.

## 1. Intended outcome and preservation constraints

The account uses one permanent primary wallet identity. The selected wallet is the sole account owner and sign-in authority. Losing that wallet permanently loses account access unless the user independently restores the same original wallet. No alternate wallet, administrator, Genesis profile, email, passkey, password or support process can replace or recover the primary identity.

Authentication is a fresh, origin-bound, short-lived, single-use off-chain message proof. It must never request or submit a blockchain transaction, transfer, token approval, payment or spending authorization. AstroCrown must never request or store private keys, seed phrases, mnemonics or recovery words.

Genesis remains a programme profile under the same AstroCrown account, not a separate identity/login. Payment acceptance and automatic issuance remain disabled.

## 2. Implemented primary-wallet families and explicit limits

The merged implementation in PR #230 and the deployed Worker expose four primary-wallet families:

| Family | Current direct connection / proof path | Scope and limits |
|---|---|---|
| EVM | EIP-6963 / EIP-1193 provider; EIP-191 personal_sign | EOA only; EIP-1271 contract-wallet authentication is not qualified |
| Solana | Solana Wallet Standard; raw Ed25519 message or OCMS v1 off-chain message proof | Solana mainnet; one immutable primary identity |
| Bitcoin | UniSat, Xverse or Leather browser provider; BIP-322 Simple | Bitcoin mainnet; P2WPKH and single-key P2TR key-path only |
| TRON | TronLink TIP-6963; TIP-191 message signing and server-side recovery | TRON mainnet; other TRON wallets are not thereby qualified |

Desktop Bitcoin RPC, Bitcoin Core/Electrum/Sparrow desktop integration, non-TronLink TRON providers, hardware-wallet-specific adapters and air-gapped QR/UR adapters remain unqualified. A wallet brand/logo in a catalogue does not establish a usable or security-qualified provider integration.

The ordinary AstroCrown account-level additional-wallet link/unlink lifecycle is currently enabled only for EVM-primary accounts. It requires fresh proof from the immutable owner and the additional EVM wallet, plus explicit wallet-capability authorization. This account-level capability is not enabled for Solana-, Bitcoin- or TRON-primary accounts.

Genesis currently supports Ethereum/EVM, TRON and Solana programme identities. A Bitcoin-primary AstroCrown account is not currently mapped to a Genesis profile or Genesis programme payment network. Genesis-specific address linking is a separate programme proof flow; it does not create an alternate AstroCrown login.

## 3. Verification evidence

| ID | Criterion | Result | Evidence and boundary |
|---|---|---|---|
| V-001 | Multi-family Worker source and family-specific proof adapters exist in the deployed source candidate | **PASS** | Merged PR #230; source at 8e76a634890c0e72aee45fb5e8c22df9068cf37c |
| V-002 | Account Worker invariant tests, Genesis schema tests, restricted asset build and local Worker/API checks | **PASS** | [Account Staging Worker Qualification #1350](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46521363613), on the deployed source commit |
| V-003 | Wallet-only account UI syntax/boundary checks and independent case-module tests | **PASS** | [Wallet-Only Account UI and Independent Case Module Tests #2303](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46521363546), on the deployed source commit |
| V-004 | Exact staging configuration dry-run, remote D1 identity preservation, Worker upload and initial remote HTTP smoke checks | **PASS** | [Staging deployment run #21](https://github.com/ACROWN-System/AstroCrown-Web/actions/runs/46522388765); Worker version 8d184ecb-93f5-44ad-8a26-21425fee078a |
| V-005 | Account and Genesis D1 database identities preserved; no replacement databases created | **PASS** | Account D1 7c86d920-f370-4f7b-bbd7-0fceaee5f9e5; Genesis D1 dd0ccbe8-9b54-4470-a352-07d5bc3ef398 |
| V-006 | Live interactive signup/login, wallet cancellation, wrong-network/account changes, wrong-wallet rejection and replay tests for each supported family | **BLOCKED** | No real-browser wallet-provider test was completed in this review. The connected browser execution service refused to start because its own execution balance was insufficient. No interactive wallet test is claimed. |
| V-007 | Independent penetration test / external security assessment | **BLOCKED / NOT PERFORMED** | No independent assessment evidence was supplied or performed in this work. Automated CI is not a substitute. |
| V-008 | Production deployment, production wallet use or payment acceptance | **N/A — NOT AUTHORIZED** | This work is staging-only. No production deployment or billing change was performed. Genesis payment acceptance remains disabled. |

The successful remote smoke check proves the tested HTTP/status/configuration behavior only. It does not prove that all four provider integrations complete interactive browser ceremonies on every supported browser, operating system, wallet version or hardware combination.

## 4. Findings and remediation

| Finding | Condition | Required action | State |
|---|---|---|---|
| F-001 | Several current requirements/readme/readiness documents still described EVM-only sign-in, or referred to superseded draft PRs #227/#228, despite the merged and deployed four-family implementation | Synchronize current implementation, account, Genesis and wallet-readiness documentation while preserving historical audit snapshots | **Remediated in this documentation change; re-review with PR** |
| F-002 | Real-browser provider/account lifecycle qualification is not yet evidenced | Run the documented family-specific browser cases with newly created disposable wallets containing no valuable assets; capture browser, wallet, chain, expected/actual outcomes and commit/deployment identifiers | **Open / BLOCKED** |
| F-003 | Desktop, hardware and air-gapped adapter support is not independently implemented and tested | Keep these choices withheld from the ready-to-sign-in set until each direct provider/device path passes the same adapter and browser acceptance requirements | **Open / correctly withheld** |
| F-004 | Bitcoin-primary account is not currently a supported Genesis identity/payment network | Keep the UI and API clear that Bitcoin account sign-in does not confer Genesis registration, entitlement or payment eligibility | **Open product boundary / documented** |

## 5. Real-browser acceptance plan

Use newly generated disposable wallets with no valuable assets. Do not use treasury, operational or production wallets. Never share a seed phrase or private key with AstroCrown staff or a tester.

For each of EVM, Solana mainnet, Bitcoin mainnet (UniSat/Xverse/Leather) and TRON mainnet (TronLink), verify provider discovery, explicit provider/address selection, new account creation with both required consent acknowledgements, readable off-chain signing prompt, successful session, logout, repeat sign-in and wrong-wallet rejection. Exercise cancellation, denied permission, wrong network, changed account/network, malformed proof, wrong signer, stale challenge and replay rejection.

For Genesis, verify same-account access only for the currently supported Ethereum/EVM, TRON and Solana identities; confirm a Bitcoin-primary account is not represented as Genesis-eligible. Test account-level extra-wallet link/unlink/relink only with an EVM-primary test account. In every family, verify no transaction, transfer, token approval, payment or gas-spending prompt occurs.

Record browser/OS, wallet brand/version, chain/network, exact test case, expected and observed result, screenshot/log evidence, deployment version and any failure. Redact public account identifiers from screenshots where appropriate; never capture secret wallet material.

## 6. References and assurance limits

- NIST SP 800-218 SSDF 1.1 — secure development process reference.
- OWASP ASVS 5.0.0 — application-security verification reference. No ASVS level or conformance is claimed by this record.
- ISO/IEC 25010:2023 — software product quality reference model, not certification.
- Repository convention: development/DEVELOPMENT-AND-AUDIT-CONVENTION.md.

The older 4 November 2026 ASVS account mapping is a passkey-era snapshot and is not evidence of current wallet-only or multi-chain ASVS conformance.

## 7. Closure condition

This audit record remains **ACTIVE**. Automated and initial remote deployment checks are passed for their stated scope. Do not close the real-browser account-qualification finding or represent the complete account feature as fully qualified until the required interactive wallet/provider cases are executed, evidence is recorded against the current deployment, failures are remediated and the relevant tests are repeated. Production remains separately gated.
