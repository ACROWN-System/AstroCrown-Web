# AstroCrown Send — Browser Extension and Low-Friction Session Design

**Status:** Product/technical direction approved for future planning; not implemented.  
**Priority:** After ACROWN and the existing ACROWN Paymaster are ready for public operation.  
**Initial network:** Solana Mainnet, with Solana Devnet used for development and qualification.  
**Scope:** Design record only. This document does not authorize deployment, paid services, mainnet transactions, a new smart contract, or a wallet-spending authorization.

## 1. Product objective

AstroCrown Send should provide a very low-friction way to view and transfer supported stablecoins from a browser sidebar/extension, using the user's existing wallet as the asset owner and initial authorization authority.

The intended user experience is:

1. Install the AstroCrown Send browser extension (initially target Chromium-based browsers, including Chrome and Microsoft Edge).
2. Open AstroCrown Send from the browser toolbar or sidebar.
3. Press one clear **Activate Send** button.
4. AstroCrown invokes the selected wallet's normal connection/unlock flow. If the wallet is locked, the wallet itself—not AstroCrown—asks the user for its password or unlock method.
5. The user grants one clearly explained initial authorization for the AstroCrown Send session and its narrowly scoped capabilities.
6. The external wallet popup can close. The user continues using AstroCrown Send in its sidebar without opening the wallet and approving every ordinary transfer individually.
7. The user chooses USDT or USDC, enters the recipient and amount, reviews the exact transfer and AstroCrown fee, then confirms inside AstroCrown Send.
8. The AstroCrown-authorized session mechanism signs only the permitted operation; the ACROWN Paymaster sponsors the Solana network fee.
9. When the session is locked, expires, is revoked, or cannot be verified safely, sending stops. The user activates it again through the wallet.

The goal is **one initial wallet authorization per active Send session, not a recurring external-wallet approval for every transfer**.

## 2. Core product decisions

### 2.1 Browser extension and sidebar first

- Prefer a small browser extension with a sidebar/side-panel experience over a separate desktop application.
- Keep the extension primarily as a user interface and secure session client; reuse AstroCrown's existing backend and wallet-adapter conventions wherever practical.
- Start with Chromium-based desktop browsers. Qualify Chrome and Edge separately; do not assume every browser has identical side-panel APIs or wallet-provider behaviour.
- Do not build a second full wallet, custody layer, or independent blockchain stack inside the extension.
- A lightweight hosted Send interface may be used where it materially reduces extension complexity, but session credentials and privileged operations must remain within a carefully designed extension security boundary.

### 2.2 Supported transfer experience

Initial public scope should be deliberately narrow:

- Solana Mainnet only.
- Genuine, explicitly allowlisted Solana USDT and USDC mint addresses only.
- USDT transfer: recipient receives the requested USDT amount; the disclosed AstroCrown service fee is collected in USDT.
- USDC transfer: recipient receives the requested USDC amount; the disclosed AstroCrown service fee is collected in USDC.
- The existing ACROWN Paymaster pays the underlying SOL network fee.
- The sender does not need to hold SOL or ACROWN for an eligible sponsored transfer.
- The recipient does not need an AstroCrown account or the AstroCrown Send extension.
- The recipient's token account may need to be created. Any rent-exempt account funding/deposit is distinct from a network transaction fee and must be identified and disclosed before confirmation. It must not be silently represented as an ordinary Paymaster fee.
- No cross-chain transfer, bridge, swap, arbitrary token, token deployment, or general-purpose transaction signing in the first Send release.

### 2.3 No arbitrary cumulative allowance as the default UX

The user should not repeatedly return to the external wallet merely because a fixed cumulative spending allowance has been exhausted.

The intended policy is:

- No mandatory fixed daily/monthly cumulative spending cap solely to force reauthorization.
- No fixed transaction-count quota.
- The authorization is scoped to the permitted stablecoin transfer operation and remains usable during the valid AstroCrown Send session.
- The user sees and confirms each recipient, transfer amount, and fee in AstroCrown Send.
- AstroCrown may apply transparent anti-abuse, service-availability, compliance, operational or risk controls where necessary, but they must not be disguised as wallet allowance resets. Any exceptional hold or limit must be explained.
- The session has a defined maximum lifetime and can be locked or revoked. A time/session boundary is not a promise that a browser extension can always observe the external wallet's exact lock state.

## 3. Wallet unlock, popup closure and session lifecycle

These are separate states and must not be conflated:

| State/event | Required AstroCrown behaviour |
|---|---|
| User opens AstroCrown Send | Passively inspect the previously selected provider/session; do not trigger an unsolicited permission request. |
| User presses **Activate Send** | Invoke the selected wallet's documented connection/unlock flow. |
| Wallet is locked | Let the wallet itself display its password/unlock UI. AstroCrown must never request, receive, store or relay the wallet password, seed phrase or private key. |
| Wallet unlocks and user grants initial authorization | Establish the scoped Send session after verifying the exact wallet address, network and authorization. |
| Wallet popup closes while the wallet remains unlocked | Keep AstroCrown Send active. Closing a wallet popup is not equivalent to locking the wallet. |
| Wallet reports a reliable lock/disconnect/revocation event | Immediately stop new Send operations and lock/destroy the local session credentials. |
| Wallet does not expose a reliable lock signal | Do not claim that AstroCrown can detect every external lock. Apply an independent AstroCrown session lock, explicit user lock, inactivity timeout and absolute expiry; revalidate the provider before session activation or renewal. |
| Browser/extension restarts | Default to locked unless the session can be securely resumed and revalidated under the approved threat model. Never infer active authorization from a remembered public address alone. |
| User presses **Lock Send** | Immediately disable signing and erase/lock session secrets in the extension. |
| User revokes on-chain authorization | Stop immediately when detected; invalidate local session. Explain that an on-chain revocation is distinct from merely disconnecting the website or closing the extension popup. |
| Session expires or authorization becomes unverifiable | Fail closed; require explicit reactivation through the wallet. |

**Important platform limitation:** many browser wallets distinguish closing their popup from locking the wallet, and provider APIs do not universally expose a reliable lock-state event. Therefore, the product must not promise perfect, instantaneous detection of every external wallet lock across every provider. The design should combine provider events where available with an AstroCrown-controlled session lock and expiry. This limitation must be tested and explained accurately for each supported wallet.

## 4. Authorization and signing architecture to investigate

The preferred direction is a narrowly scoped session-signing design, not collection or storage of the user's primary wallet key.

A candidate architecture for security research:

1. The user's primary wallet performs the initial connection and signs the initial authorization/on-chain setup.
2. The user authorizes an AstroCrown-controlled Solana program/PDA arrangement for the exact supported token accounts and permitted transfer behaviour.
3. A temporary session key is created and protected within the extension's security boundary.
4. The session key can request only the approved AstroCrown Send operation. It cannot sign arbitrary transactions or change the user's primary owner identity.
5. The on-chain program validates the session, approved token mint, source token account, destination, amount, fee calculation, session expiry and replay protection.
6. The program performs the permitted token movements atomically through the Token Program; the ACROWN Paymaster is the transaction fee payer.
7. The session can be locked, expired or revoked, and the owner has an understandable path to revoke any persistent on-chain authority.

This is a **design candidate, not an implementation specification**. In particular:

- Standard SPL Token delegation has a fixed token allowance and one active delegate per token account. It does not, by itself, provide a recurring time-based allowance, recipient policy, per-transfer policy, or session lock.
- A program-controlled PDA may be able to enforce policy around delegated token movement, but the exact authority model, token-program compatibility, revoke semantics, session-key security and account ownership constraints must be proven before code is written.
- A non-extractable browser key or extension-stored secret is not automatically safe from a compromised extension, malicious local software, browser-profile compromise or XSS. Threat-model and storage design are mandatory.
- Do not store the user's wallet password, seed phrase, private key or primary wallet signing key.
- Do not silently replace an existing token delegate. Detect existing authority and explain conflicts; preserve other wallet/application permissions.
- The user's primary wallet connection permission is not the same thing as permission to spend tokens. The initial spending authorization must be separately explained and explicitly approved.
- No unlimited general-purpose delegate or arbitrary transaction-signing capability.

Before implementation, produce a threat model and a minimal program specification, then obtain independent security review. If the desired low-friction model cannot be achieved without unsafe authority, prefer a clear session reactivation over weakening custody or authorization boundaries.

## 5. Transfer confirmation and transaction integrity

### 5.1 Mandatory network and asset compatibility gate

**Practical protection target:** prevent two common, detectable mistakes before funds are sent: (1) a recipient address that clearly belongs to a different network/address family than the selected sending network, and (2) an incomplete or malformed address. These checks reduce avoidable loss; they do not prove that a valid destination belongs to the intended person.

**AstroCrown must identify network, chain, asset and destination mismatches across every supported network and asset—but detection does not automatically mean blocking.** The system must distinguish (a) a technical/security boundary that cannot be overridden, from (b) a risky but technically valid, permitted action that belongs to the user's choice. For category (b), warn clearly and allow an informed user override.

Before authorization/signing and again immediately before submission, validate the complete transfer intent against the actual transaction:

- The selected sending network/chain and the recipient's intended receiving network/chain.
- The exact asset identity on that network, such as a verified token contract address or mint, not merely a ticker/name such as USDT, USDC or POL.
- The recipient address against the selected network's actual address format. Where the format defines a recognizable leading character sequence, prefix or version byte, use it as an early network/address-family check (for example, to detect an address that plainly has a different network family's format). Then validate the complete address using that format's required length/decoded byte length, permitted alphabet/encoding, checksum and structural rules. Reject truncated, incomplete, malformed or impossible addresses—including an address that is too short or is missing required characters/sections.
- Treat a recognizable prefix as a screening signal, not universal proof of the exact blockchain: some networks share address formats, and an address may be syntactically valid on more than one network. Where the format cannot distinguish networks, use the user's explicit network selection or trusted recipient/payment-request metadata; never guess.
- Any chain-specific destination requirements, including memo/tag/payment identifiers, token standard, network-specific asset representation and destination account requirements.
- The actual transaction instructions and destination encoded in the transaction, so the transaction cannot differ from what the user reviewed.

Examples include (but are not limited to) sending an asset on Solana to a recipient address/request intended for TRON; selecting the wrong EVM chain even where the same hexadecimal address is syntactically valid on both chains; choosing a different token contract or mint that shares the same ticker; or omitting/misplacing a required memo or destination tag.

Required behaviour:

- **Technical impossibility or non-overridable security boundary — block:** block before signing/broadcasting when the address cannot be parsed as a valid destination for the selected network/address type (for example, incomplete/truncated input, invalid encoding or checksum under that network's actual rules), the transaction cannot be constructed safely, the asset is unsupported by AstroCrown, the transaction attempts unauthorized instructions or spending authority, or it violates a documented non-overridable platform/security rule. Explain the concrete reason and how to correct it. An override must not bypass protocol validity, access control, authorization, fraud/security controls or protections for other users.
- **Risky but technically valid and permitted — warn, then allow an informed override:** where AstroCrown detects a conflict with a payment request, recipient-provided network/asset details, an unusual destination or another meaningful risk signal, but the transaction is valid on the selected network and does not cross a security/platform boundary, clearly explain the discrepancy and plausible consequence. Offer **Review / change details** and **Continue anyway**. Continuing requires a distinct, explicit user action after the warning; do not preselect it, hide it, or make the warning frightening or manipulative. The user may choose to proceed with the technically valid transaction.
- **Cannot reliably verify — explain uncertainty, do not falsely label an error:** identify what AstroCrown could not verify and tell the user what to check. If the underlying transaction remains technically valid and permitted, the user may continue after an informed confirmation. Do not infer intended network solely from an address format where that format is shared or ambiguous.
- **False-positive priority:** a hard block must be based on deterministic, authoritative evidence that the transaction is technically invalid or crosses a non-overridable security/platform boundary—not a heuristic, guess, unfamiliar-but-valid format, provider timeout, stale lookup or ambiguous prefix. Use a network's actual address rules and maintained parser/SDK where appropriate. A prefix may identify an address family, but must not be treated as identifying one unique blockchain when multiple networks share that format (for example, many EVM networks use the same account-address format).
- If an address is valid under the selected network's rules, and the user explicitly chooses that network/asset, do not prevent the user from proceeding merely because AstroCrown cannot independently prove who owns the address or because recipient metadata indicates another preference. Present the discrepancy as a warning where there is a concrete signal, and let the user make the decision if the action is technically valid and permitted.
- **Unusual but not proven wrong — warn, do not block:** where a concrete signal deserves attention but the address remains valid and no definite technical/security prohibition applies, show a calm, specific warning and ask the user to double-check. Explain what was observed, what mistake it could indicate, what the possible loss/consequence could be, and what the user should verify (for example, confirm the selected network with the recipient or compare the full address through a trusted channel). Let the user edit or continue after an explicit acknowledgement.
- A user's decision to continue after a warning may be recorded with the transaction review details and warning version for support/audit traceability, using data minimization. This record is not a liability waiver, does not transfer AstroCrown's own responsibilities to the user, and must not be used to refuse legitimate support.

### Post-override outcome verification and learning

When a user chooses **Continue anyway**, AstroCrown must not stop evaluating its own warning. Where technically and privacy-appropriately possible, verify the outcome using trustworthy evidence:

- Re-check the actual submitted transaction and its network, asset/mint or contract, destination, amount and final chain status.
- Distinguish **transaction execution** (for example, confirmed on-chain) from **goal achievement** (for example, the intended recipient actually received the intended asset and the user confirms this was the intended destination). A successful chain confirmation alone does not prove that the recipient was the person the user intended.
- Where the result cannot establish whether the user's intended outcome was achieved, mark it **INCONCLUSIVE** rather than assuming the warning was right or the user was wrong.
- Where appropriate, offer a small, optional, non-blocking question after the operation, such as **“Did this work as you intended?”** Do not repeatedly prompt, interrupt subsequent tasks or make feedback a condition of using the service.
- Classify the warning outcome separately from the transaction outcome: **signal accurate / warning useful**, **false positive / warning unnecessary or based on inaccurate evidence**, **user outcome successful but warning signal was still factually accurate**, or **inconclusive**. An override alone does not prove the warning was false; a successful transaction alone does not prove recipient identity.
- Keep the evidence minimal: warning rule/version, concrete trigger, selected action, relevant transaction reference/status and optional user feedback. Do not retain seed phrases, private keys, wallet passwords or unnecessary personal/recipient data.
- When reliable evidence shows the user was right and AstroCrown's warning was wrong or unnecessarily restrictive, record a quality finding, correct the rule or threshold, and add a reproducible positive-path regression test. Review whether similarly affected legitimate users may have encountered the same problem.
- Do not penalize, silently lower account trust, repeatedly warn, or restrict a user merely for overriding a warning. The purpose of post-action verification is to improve AstroCrown's judgement, not to punish users for choosing a permitted action.

The purpose is mutual correction: AstroCrown informs the user before a risky action, then remains willing to learn from what actually happened. The system must be as accountable for mistaken warnings as it is for missed risks.

Example warning for a technically valid but conflicting payment request:

> **One detail does not match — please double-check**
>
> This payment request specifies **USDT on TRON**, but you selected **USDT on Solana**. The address is valid for the network you selected, but we cannot confirm that the recipient can receive this payment there. Using a different network may mean the recipient cannot access the funds.
>
> **Review or change details** · **Continue anyway**
>
> If you have independently confirmed the network and destination with the recipient, you can choose to continue.

The wording must be adapted to the signal actually observed. Do not show the example as a definite mismatch if the system only has an ambiguous or weak signal.
- **Normal verified use — do not add needless friction:** when the address and transfer satisfy the selected network's rules and there is no meaningful risk signal, continue through the ordinary review without an unnecessary warning or extra confirmation.
- Warnings must be based on an identifiable signal and explain the relevant possible consequence in plain language. Avoid generic alarm messages, repeated warnings for the same unchanged condition, exaggerated language, or warning users merely because a valid case is uncommon. This prevents warning fatigue and preserves the importance of genuine warnings.
- Do not silently pad, truncate, autocorrect, normalize into a different destination, or otherwise guess missing address characters. A user must re-enter or paste the complete address and review it again.
- **Compatible and verified:** continue to the normal final review and explicit user confirmation.
- Never silently bridge, swap, wrap, convert, reroute or change the asset/network to make an incompatible transfer appear compatible.
- Perform the compatibility checks on trusted application/backend or on-chain validation boundaries as appropriate, not solely in the extension UI. Revalidate the exact transaction immediately before submission to prevent stale data or transaction substitution.

**Limit of recipient verification:** even when an address is complete, passes the selected network's format/checksum rules and is compatible with the selected asset/network, AstroCrown generally cannot infer whether it is the intended recipient's address. A valid address may still belong to the wrong person or wallet. Proving recipient identity/ownership requires trusted recipient information, such as a payment request or verified profile, or confirmation through another trusted channel. Do not claim that syntax, length, checksum or network-prefix checks prove ownership.

The first Send release remains Solana-only as stated in section 2.2. This universal rule nevertheless governs that release and every future network/asset integration; adding a network or asset must include its mismatch tests before it can be enabled.

Every transfer must be reviewed inside AstroCrown Send before it is submitted:

- Exact recipient address and Solana network.
- Exact token identity (verified mint), amount and decimals.
- Exact AstroCrown fee and fee asset.
- Any token-account creation/rent deposit, separately itemized.
- Total sender debit and recipient net receipt.
- Clear status: prepared, signed/submitted, confirmed, failed or unknown/pending verification.

For USDT transfers, the service fee is charged in USDT. For USDC transfers, the service fee is charged in USDC. The user should not need a second stablecoin balance for the fee.

The recipient transfer and AstroCrown fee collection should be atomic where technically possible. A failed transaction may still cost the Paymaster SOL if it reaches the network and fails; simulation, validation, sponsor budgets, replay protection, rate/abuse controls and reconciliation are required. Never promise that every failed transaction is cost-free to AstroCrown.

The extension must track transaction signatures and independently verify chain status. Closing a wallet or extension after submission must not be interpreted as proof of failure and must never cause an automatic duplicate transfer.

## 6. User interface requirements

The sidebar should include:

- Wallet/provider name, exact shortened address and verified connection/session state.
- Solana network clearly identified.
- USDT and USDC balances from verified on-chain reads.
- **Activate Send**, **Lock Send**, **Send**, and **Receive** actions.
- Send form with recipient address/QR, token, amount and fee preview.
- Transaction history with incoming/outgoing direction, asset, amount, timestamp, status and independent Solana explorer link.
- Session state and authorization details: active/locked, expiry, supported token accounts, and revocation guidance.
- Clear unavailable/locked/revoked states. Never show a stale wallet as connected or show stale balances as current.
- Privacy-preserving balance hiding and safe address copying.
- Unknown/spam tokens hidden from the default supported-asset view.

Transaction history should remain readable when the wallet is closed or disconnected. New transfers must be disabled until the session is safely active.

## 7. Security, abuse and cost controls

Low user friction must not become an unlimited public subsidy or an unrestricted spending authority.

Required controls include:

- Strict allowlist of verified asset identities (network/chain plus contract or mint) and exact network/asset compatibility enforcement; never rely on ticker/name or address shape alone.
- Non-bypassable pre-signing and pre-submission mismatch gate: any positively identified network, chain, asset or destination incompatibility blocks the transaction across all supported networks and assets. Unverifiable intent must be resolved before sending.
- Network/address-type-specific full-address validation: reject incomplete, truncated, too-short, malformed, invalid-checksum or otherwise impossible destination addresses before signing or submission. Never guess or silently repair missing characters.
- Server/program-side validation; never trust extension-only checks.
- Simulation and transaction-shape validation before sponsor approval.
- Sponsor budget monitoring, per-wallet and aggregate abuse detection, rate controls and emergency pause.
- Protection against replay, duplicate submission, address substitution, stale blockhashes and malicious transaction modification.
- No arbitrary transaction instructions passed through the session signer.
- Clear fee quote and explicit user confirmation for every transfer.
- Monitoring of token fees collected versus SOL sponsorship costs, including failed transaction costs.
- No paid infrastructure, API, RPC, hosting or provider dependency until its crypto-payment compatibility and economic viability are established and separately authorized.
- Preserve the project's $0/no-card, free-tier-first constraints during development. Do not enable paid Cloudflare services, paid RPC plans, production infrastructure or mainnet sponsorship without separate approval.

## 8. Development and release sequence

This is intentionally a later-stage feature. Do not let it delay completion of the core AstroCrown website, ACROWN readiness or the existing wallet/account work.

### Phase 0 — Preserve the design

- Keep this document as the discoverable product/technical decision.
- No Send extension, session program, token delegation or Paymaster changes are required now.

### Phase 1 — ACROWN and Paymaster readiness

- Complete ACROWN's launch requirements and the existing Paymaster/Oracle architecture.
- Establish public fee disclosure, settlement accounting, sponsor controls, monitoring, emergency pause and independently auditable records.
- Verify that the Paymaster can support the required Solana fee-payer flow without exposing private keys or requiring the user to hold SOL.
- Do not assume the Send feature is ready merely because the existing Paymaster works for AstroCrown's own platform operations.

### Phase 2 — Technical proof on Devnet

- Prove the transaction fee-payer flow with test USDT/USDC equivalents and qualified wallets.
- Prove the proposed session-key/program authority model, revocation, expiry, wallet-lock handling and extension restart behaviour.
- Test the exact wallet provider APIs; distinguish popup closure, provider disconnect, account change and wallet lock.
- Demonstrate that unauthorized instructions, token mints, recipients, amounts, replay attempts and expired sessions are rejected.
- Test account creation/rent funding and failed-transaction sponsor costs.
- Use synthetic balances and test tokens only; no real-value Mainnet transfers.

### Phase 3 — Minimal browser extension

- Build the smallest Chromium Manifest V3 extension and sidebar interface.
- Reuse existing qualified wallet adapters where appropriate; do not destabilize Account wallet connection.
- Keep session signing and secrets in the reviewed extension security boundary.
- Qualify Chrome and Edge, then each wallet individually. Do not infer provider support from another wallet brand or another browser.

### Phase 4 — Security and economic qualification

- Independent review/audit of the Solana program, session authorization, extension storage, Paymaster validation and revocation.
- Abuse/load testing, sponsor cost stress tests, failure/replay tests and operational runbooks.
- Confirm expected USDT/USDC fee revenue covers SOL sponsorship, provider/RPC costs, failed transactions, security operations and a sustainable margin.
- Publicly document fee policy and audit trail.

### Phase 5 — Mainnet release decision

- Only after ACROWN and Paymaster are publicly ready, all required audits and qualifications pass, and the user separately authorizes Mainnet activation.
- Start with a deliberately narrow Solana USDT/USDC transfer scope.
- No automatic expansion to other networks or arbitrary tokens.

## 9. Acceptance criteria

Do not call AstroCrown Send ready until all applicable criteria pass:

1. User connects and authorizes once through the external wallet; wallet password is entered only in that wallet.
2. Closing the wallet popup does not unnecessarily interrupt an otherwise valid Send session.
3. The supported session can execute repeated eligible transfers without an external-wallet approval popup for each transfer.
4. Every transfer still requires a clear user action and confirmation inside AstroCrown Send.
5. The session cannot sign arbitrary transactions or move unsupported assets.
6. Wallet lock/disconnect/revoke behaviour is accurately detected where exposed; otherwise AstroCrown's own lock/expiry safeguards fail closed.
7. Session credentials are protected, scoped, revocable and independently reviewed.
8. USDT transfer fees are collected in USDT; USDC transfer fees are collected in USDC.
9. The recipient receives the requested amount, with any sender-paid fees itemized separately.
10. The ACROWN Paymaster pays eligible Solana network fees; the sender does not need SOL or ACROWN.
11. Closing/reopening the browser or wallet cannot create duplicate transfers or falsely report a transaction result.
12. Balances and transaction history remain accurate and independently verifiable.
13. Cost, abuse, security and operational controls are qualified before public Mainnet use.
14. Network/chain/asset compatibility is checked against the exact reviewed transaction across all supported networks and assets. Technically invalid addresses, impossible transactions and non-overridable security/platform violations are blocked; a risky but technically valid and permitted mismatch is clearly explained and can be overridden through a distinct informed user action.
15. Automated tests cover wrong-network/wrong-chain signals, wrong-token-contract/mint signals, same-format cross-chain addresses, required memo/tag cases and transaction substitution. Tests must verify that non-overridable technical/security failures are blocked, while technically valid and permitted user-choice mismatches produce an accurate warning and can proceed only after explicit informed override.
16. Automated address-validation tests cover too-short and truncated addresses, missing required characters/sections, invalid characters/encoding, checksum failures and malformed network prefixes for every supported address type. Addresses that cannot be validly parsed/constructed for the selected network must be blocked; no override may bypass actual protocol validity. A valid address must not be blocked solely because recipient identity or intent cannot be proven.
17. Tests demonstrate that recognizable wrong address-family prefixes are blocked when they conflict with the selected network, while shared/ambiguous address formats are not falsely claimed to identify a unique network. Documentation and UI must distinguish format/network checks from recipient-identity verification.
18. Every hard-block rule has evidence that it is deterministic for the relevant network/address type. Ambiguous or shared formats, provider outages and inconclusive lookups must not be converted into a definite mismatch.
19. Maintain a known-good corpus of valid addresses and legitimate recipient-entry flows for every supported network/address type. Run it through the same validation path as invalid inputs and require all known-good cases to pass; any false block is a defect requiring remediation and a regression test.
20. Use property-based and fuzz testing to generate large numbers of valid and invalid inputs, including edge cases and common user actions. Run a bounded deterministic corpus on each change and larger seeded runs (including million-case runs where useful and practical) in scheduled or release qualification. Preserve seeds and convert every discovered defect into a reproducible regression test.
21. Test legitimate journeys from rare/edge cases through common/high-frequency flows, including typing, paste, QR/import and recipient/payment-request flows where supported. Report tested scope and observed false-positive results; never present a finite test corpus as proof that false positives are impossible in every untested case.
22. Warning tests distinguish a meaningful but inconclusive signal from a proven error. A warning must state the observed signal, the possible consequence and what the user should verify; it must offer a clear edit/cancel path and, where the action remains valid, explicit confirmation before continuing. Known-good ordinary cases without a meaningful risk signal must not receive unnecessary warnings, and the same unchanged condition must not repeatedly trigger avoidable warning fatigue.
24. After a user overrides a warning, verify the resulting operation wherever trustworthy evidence is available. Tests and audit records must distinguish chain/technical execution from whether the user's intended outcome was achieved, classify warning accuracy separately from transaction success, preserve inconclusive cases as inconclusive, and convert confirmed false warnings into positive-path regression tests. User feedback is optional and must not be required to complete a task.
23. Automated tests verify that an informed override allows a technically valid, permitted user-choice transaction to continue, while the same override cannot bypass invalid protocol data, authentication/authorization, unsupported transaction instructions, spending limits that are genuine security controls, or protections for other users. Warning acknowledgement is not treated as a liability waiver.

## 10. Related repository context

- [Wallet integration readiness](../account-continuity/WALLET-INTEGRATION-READINESS.md) — current account wallet adapter and qualification boundaries.
- [Wallet connection success confirmation](../account-continuity/WALLET-CONNECTION-SUCCESS-CONFIRMATION.md) — distinction between browser connection state and durable spending authorization.
- [Development and Audit Convention](DEVELOPMENT-AND-AUDIT-CONVENTION.md) — shared positive-path coverage, false-positive prevention, scalable testing and retained-trust principles.
- [AstroCrown Web README](../../README.md) — top-level entry point to this future Send design.

**Decision summary:** Build AstroCrown Send later as a lightweight browser extension/sidebar. Aim for one initial wallet unlock and scoped session authorization, followed by repeated in-extension USDT/USDC transfers without a wallet approval popup for each transaction. Do not impose an arbitrary cumulative allowance as the default user experience. Use an independently reviewed, narrowly scoped session/program architecture; do not claim perfect external-wallet lock detection where providers do not expose it. Keep the feature behind ACROWN and Paymaster public-launch readiness.
