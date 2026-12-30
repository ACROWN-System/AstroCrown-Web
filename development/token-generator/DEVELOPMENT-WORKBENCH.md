# Token Studio Development Workbench

**Status:** Product decision recorded; implementation and access qualification pending  
**Purpose:** Internal development and qualification surface for Token Studio UI work and browser-wallet testing  
**Boundary:** Not a public Token Studio feature, customer dashboard, wallet or Account service.

## Product decision

Create a separate **Token Studio Development Workbench** so the operator can inspect the current Token Studio UI, exercise controlled wallet scenarios, and provide focused interface feedback without exposing unfinished Token Studio entry points in AstroCrown's public experience. It is an engineering aid, not a second token-creation product or a general-purpose administration console.

## Public navigation and release gate

- Reuse the canonical AstroCrown shared header presentation and interaction behavior used by the Market Discovery homepage.
- Until Token Studio passes its applicable operational public-release gates and public deployment is explicitly authorized, do not expose a Token Studio menu, dropdown item or direct CTA in the Market Discovery public header/navigation. The homepage may retain a non-interactive informational tile labelled Under development.
- Keep the Token Studio card in the authenticated Account User dashboard as a development entry point. Before release it must link only to the temporary signed-in Account status page, never directly to the unfinished Token Studio workspace. After release, the same card may point to the operational workspace.
- Do not use an unlisted URL as a security boundary. A direct staging route is acceptable only after a server-enforced development-access check is qualified.
- Exclude the workbench from production publication. Never add it to a broad static-site copy rule or public build allowlist.

## Workbench layout

1. **Wallet Lab:** detect supported browser wallet providers; on explicit user action, connect an existing extension, inspect provider-exposed public accounts, select an account, and show observed network and public asset-account information.
2. **UI Workshop:** preview the actual Token Studio page at desktop, tablet and mobile sizes. Provide a component/section outline and controlled preview states (empty, configured, connected, disconnected, pending, error and success) so layout and copy can be evaluated before code changes are proposed.
3. **Scenario Runner:** distinguish deterministic mocked tests, local-validator tests using temporary signers, and manually approved real DevNet tests. Label the environment that produced every result.
4. **Evidence & feedback:** show sanitized test outcomes, public transaction references when relevant, build/commit identity and concise UI observations. Never capture wallet secrets or browser credentials.

Prioritize a responsive operator layout rather than introducing another elaborate AstroCrown navigation system.

## Wallet interaction contract

- Reuse wallet/provider discovery and live-session mechanisms already used by Token Studio and Account. Do not create a parallel wallet-permission registry.
- Passive detection must not request permission. Connection prompts occur only after the operator selects a provider and presses Connect.
- Show only provider-exposed public information: provider name, public address, account selection, supported chain/network evidence and explicitly requested public balance/token-account reads.
- Test both multiple token accounts owned by one Solana address and multiple exposed wallet accounts with different addresses. Do not describe each token account as a separate wallet.
- A connection is not transaction authorization. A real DevNet write requires exact transaction review and the operator's approval in the wallet extension.
- Mainnet signing/writes remain unavailable. No test requires a real-value asset.
- Never request, accept, store, log or transmit a seed phrase, private key, wallet password, recovery file or signing secret.

## UI authoring and preview contract

- Preview the actual product implementation, not a disconnected mockup presented as the finished UI.
- Allow safe, reversible preview controls for viewport, workflow state, sample configuration and component visibility. Clearly distinguish preview-only state from saved product data.
- UI feedback may be recorded locally; source changes still go through repository commits, pull requests, tests and established GitHub Actions.
- Do not add arbitrary browser-side code execution, a generic production code editor, or direct commits to a protected branch.
- Existing Token Studio acceptance criteria remain authoritative for whether a feature is implemented, simulated, provider-gated or unavailable.

## Access, hosting and data boundaries

- Development/staging-only; fail closed outside the isolated staging environment.
- Before staging exposure, verify access server-side through a narrowly scoped development capability. Reuse existing authorization only if it grants the necessary scope; do not silently grant broader administrator powers. A client-side flag, search-engine exclusion directive or unlisted URL alone is not access control.
- Do not introduce a new database, migration, paid provider, subscription, storage service or production resource.
- Prefer ephemeral in-page state and existing local browser facilities. Do not sync detailed wallet inventories, development traces or Token Studio project internals into the Account dashboard.
- Keep RPC calls bounded and explicit. Read-only inspection does not run automatically on page load. Real DevNet writes remain subject to existing review, signing, recovery and finalized-readback protections.

## Initial acceptance checks

- The workbench is unavailable without the staging-only server authorization check and is absent from production output.
- Desktop and mobile Market Discovery header navigation contain no Token Studio product link while the release gate is closed.
- The authenticated Account dashboard retains a Token Studio card that links to the temporary Account status page, not the unfinished creation workspace.
- The temporary Account destination requires the existing authenticated Account route and contains no wallet or transaction action.
- Shared header presentation and navigation behavior remain consistent with Market Discovery.
- Opening the workbench causes no wallet prompt, signature, transaction, payment or external provider charge.
- The operator can explicitly connect an existing wallet, inspect multiple exposed accounts and distinguish wallet addresses from token accounts.
- Mocked, local-validator and real DevNet results are labelled separately; mocks are never described as live-chain evidence.
- Every real DevNet write requires fresh review and wallet approval. Network mismatch, changed account, low balance, rejected signature and uncertain submission fail safely.
- Wallet secrets never appear in UI, local persistence, logs, screenshots, CI artifacts or issue reports.
- Preview-only changes cannot modify a saved token project or silently alter committed product source.
- No production deployment, database mutation, migration, paid dependency or provider secret is introduced.

## Delivery sequence

1. Remove unfinished Token Studio public navigation and record the visibility gate.
2. Implement the development-only shell and qualify its server-side access boundary.
3. Add UI Workshop preview and responsive state inspection.
4. Add Wallet Lab using existing wallet infrastructure.
5. Add scenario orchestration and evidence reporting, starting with mocked and local-validator qualification.

The workbench must not delay acceptance-critical Token Studio product work.
