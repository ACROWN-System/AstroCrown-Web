# AstroCrown Private Development Environment

**Status:** Initial staging-only implementation is in source; qualification and explicit staging-secret configuration pending  
**Purpose:** Give the authorized AstroCrown operator access, through AstroCrown Account, to the real product interfaces under development and to reusable development/testing tools for future AstroCrown features.  
**Security boundary:** Private, staging-only and separately authorized. It is not part of the ordinary customer dashboard and is never a public product route.

## 1. Product intent

AstroCrown needs one reusable private development environment through which the authorized operator can work with the same interfaces that customers will eventually use. Token Studio is the first product module, not the whole purpose of the environment. The same development system should later support other AstroCrown products and features without creating a new, Token-Studio-specific workbench for each one.

The goal is not to build a second copy of Token Studio, a static mock-up, or a generic administration console. It is to let the operator open and exercise the actual user-facing product experience while separate development tools make it possible to preview states, test workflows, inspect evidence and provide focused feedback.

The design therefore has three parts:

1. **Customer surface:** the ordinary AstroCrown Account dashboard and released product experiences. Customers see only capabilities that have passed their release gates and are available to their account.
2. **Private Development Environment:** an owner-authorized environment reachable through AstroCrown Account only when the server grants a narrow development capability. It hosts product previews and developer-only tools.
3. **Shared product implementation:** the same product UI components, workflows, validation and presentation code are used by the customer surface and the development preview. The development environment adds a separate shell and tools around the product; it does not maintain a forked imitation of the product UI.

## 2. Account entry and separation of access

AstroCrown Account authentication establishes the signed-in account. It does not by itself grant development privileges, administrator powers, wallet authorization or permission to perform blockchain operations.

Administrative authority is distinct from Account identity. Multiple administrator Accounts may be assigned different, narrowly scoped responsibilities and permission levels according to their purpose; workspace entry is not a blanket administrator role. The platform-wide model, including delegation limits, separation of duties and the implementation gates for differentiated administrators, is defined in [`development/ADMINISTRATIVE-AUTHORIZATION-MODEL.md`](../ADMINISTRATIVE-AUTHORIZATION-MODEL.md). The current staging allowlist is only an initial workspace-entry gate and must not be expanded into a substitute role system.

The intended Account integration is:

- Show one **Development Workspace** entry in the Account dashboard only when the Account Worker has independently verified the account's staging-only development capability.
- Opening it leads to the private Development Environment. The Token Studio preview is the first module inside that environment; future product modules are added to the same workspace.
- Do not expose the Development Workspace entry, its module names, internal navigation or tool routes to ordinary customer accounts.
- An ordinary account that manually requests a development route or calls a development API must be denied by the server before private content, module data or tools are returned.
- The initial implementation grants the capability through the staging Worker secret `DEVELOPMENT_WORKSPACE_ACCOUNT_IDS`, containing one or more exact AstroCrown account identifiers (comma- or newline-separated). The server compares these identifiers with `account_identifier` from the already-authenticated Account session. The secret is optional: absent, empty, malformed, oversized or non-staging configuration denies only the Development Workspace and Token Studio preview routes. Do not put a non-empty allowlist in source control or the Wrangler config. The enablement and rollback procedure is in `development/development-workspace/ACCESS-ENABLEMENT.md`; it requires separate owner approval and staging deployment authorization.
- Production must fail closed: no production account receives the staging development capability and all private development routes and APIs remain unavailable there.

The current pre-release Token Studio status card/page is an interim, non-operational placeholder. It is not the final Development Environment and must not be mistaken for access to the product UI or its development tools. The target is the capability-gated **Development Workspace** entry described above.

When Token Studio is publicly released, eligible ordinary users receive a separate customer-facing Token Studio entry in their own dashboard. That entry opens the released product experience without exposing the Development Environment, developer controls, staging data, test scenarios or internal evidence. The private Development Environment remains available only to authorized developers.

## 3. Shared product UI and preview model

The development environment must preview the real Token Studio application code that is intended to ship to customers.

- Reuse the same product components, route implementation, validation, accessibility behavior, responsive styles, copy and workflow orchestration.
- Use a development shell around the real product route or a direct mount of the same product module. Do not build a parallel mock UI and describe it as the real product.
- Keep environment-specific service adapters and test fixtures separate from the customer product presentation. A preview must make it obvious whether data is mocked, local, staging-backed or read from a real test network.
- Allow the operator to inspect desktop, tablet and mobile layouts and to switch controlled preview states such as empty, configured, disconnected, connected, pending, error and success.
- Provide a **Preview as customer** path that runs the ordinary customer-facing experience under a clearly identified test persona and entitlement set. Use isolated synthetic/test accounts or fixtures; do not impersonate another real user, borrow customer data or bypass the actual authorization rules.
- Preview-only state must not silently mutate saved Token Studio projects, customer Account data, source code or production settings.
- The same module can be exercised in a customer-like mode and in a developer-inspection mode. Developer controls must remain outside the customer-facing UI and must not leak into its routes or assets.

## 4. Reusable workspace structure

The workspace is organized around product modules rather than being hard-coded as a Token Studio control panel.

### Product modules

Each module declares a stable module identifier, display name, preview entry point, product release status, supported test environments, required development capabilities, available fixtures/scenarios and evidence produced. Token Studio is the first module. Future AstroCrown products can register their preview and qualification tools without changing the access model or creating another workspace.

The module catalogue is private. It is not a public feature-discovery list and must not reveal unfinished capabilities to customer accounts.

### UI Workshop

- Opens the actual product module and provides responsive viewport controls.
- Exposes a structured component/section outline and safe preview-state controls.
- Supports empty, configured, connected, disconnected, pending, error and success states where relevant.
- Allows feedback and observations to be attached to a module, build and route.
- Does not execute arbitrary user-entered JavaScript, edit production source in-browser or commit directly to protected branches.

### Scenario Runner

Distinguishes and labels the source of each result:

1. Deterministic mocked tests.
2. Local-validator or local-service tests using temporary, disposable test identities and signers.
3. Real DevNet tests requiring explicit operator action and the existing transaction-review and wallet-approval path.

A mock result must never be represented as live-chain evidence. Mainnet signing and writes remain unavailable until their separate operational release gates are met; the development workspace must not weaken those gates.

### Wallet Lab

- Reuses the existing Account and Token Studio wallet-provider discovery and connection mechanisms. It must not create a second wallet-permission registry.
- Passive provider detection does not request permissions. A connection prompt appears only after an explicit operator action.
- Shows only provider-exposed public information such as provider, public address, selected account, verified network and explicitly requested public balance or token-account reads.
- Distinguishes multiple wallet addresses from multiple token accounts owned by one address.
- A connected wallet is not transaction authorization. Every real DevNet write requires an exact transaction review followed by approval in the selected wallet extension.
- Never request, accept, store, log, screenshot or transmit a seed phrase, private key, wallet password, recovery file or signing secret.

### Evidence and feedback

- Show sanitized test outcomes, module/build identity, commit reference, environment label and relevant public transaction references.
- Keep wallet secrets, browser credentials, session cookies, private customer information and unnecessary personal data out of screenshots, logs, CI artifacts and feedback.
- Prefer local or short-lived evidence for early development. Do not add a permanent data-collection system merely to support the first version.
- Changes to product source still flow through the established GitHub branch, pull-request, review, test and Actions workflow. The workspace is not a direct code-deployment console.

## 5. Authorization, hosting and API boundaries

The security boundary is server-side authorization, not obscurity.

- The Development Environment is available only in the isolated staging environment and only to an account with an explicit, server-verified development capability.
- The Account Worker must check that capability before returning the workspace shell, each module route, module metadata, fixtures, diagnostics, evidence, every development-only API/action and all pre-release Token Studio project APIs.
- Fail closed when the environment, account identity or capability cannot be verified. Production always denies access. For isolated automated UI qualification only, `DEVELOPMENT_WORKSPACE_LOCAL_TEST_MODE=true` may grant access on the local Worker when the request host is exactly `127.0.0.1`, `localhost` or `::1`. This may serve a stand-alone local product preview without an Account session so the product UI/DevNet test remains independently useful. It is never recognized in staging or production and cannot work on a public hostname.
- A hidden link, unlisted route, random-looking URL, search-engine exclusion directive, client-side condition or JavaScript feature flag is not authorization.
- Do not publish private development HTML, scripts, source maps, module manifests or test fixtures in the general public static asset set. Route requests through the staging Worker authorization boundary before private content is served.
- Reuse the existing Account identity and session mechanisms. The new capability is evaluated only after `activeAccount` has established the existing signed-in account; it does not create or alter Account sessions, primary-wallet sign-in, owner-wallet identity, wallet linking, administrator enrollment, recovery or logout. A missing or incorrect allowlist can make the private workspace unavailable, but must never block ordinary Account sign-in or dashboard access.
- The per-tab workspace identifier remains non-secret routing metadata. Private pages and their assets use the existing `/w/{workspace-id}/...` route prefix so the browser sends only the matching workspace-scoped HttpOnly session cookie. Do not create a root-scoped fallback session or copy the session token into page storage or URLs.
- Keep developer capabilities granular. Access to a preview does not automatically grant access to remote D1 changes, production settings, secrets, deployments, payments, arbitrary account data or blockchain signing.
- Development APIs must enforce their own authorization and environment restrictions; protecting only the initial page is insufficient. The dashboard receives only a boolean capability flag from the existing Account status response; the server independently authorizes every private page, Token Studio file/asset and development API. The Token Studio preview is frameable only by same-origin pages after the same server-side check.
- Do not create a new database, migration, paid provider, subscription, storage service, production resource or secret for the first iteration. Prefer ephemeral state, deterministic fixtures and existing staging facilities.
- Keep the existing staging-only boundary intact. No production/shared D1 access, database identity changes, remote migration, deployment, provider-secret change or live transaction is implied by this design.

## 6. Product data and customer isolation

- Token Studio remains authoritative for its own projects, creation history, token settings, source previews, deployment records and product lifecycle.
- The ordinary Account dashboard receives only the minimum entry point and selected aggregate capability/status information needed for navigation.
- Do not copy private Token Studio project internals, developer traces, detailed wallet inventories or scenario data into the general Account dashboard.
- Use synthetic or disposable test accounts and fixtures for user-journey tests. Never use ordinary customer records as development fixtures.
- Keep developer preview configuration separate from a user's saved product project. Explicitly label when a preview uses sample data or a disposable test project.
- Preserve the existing separation between Account sign-in and operation-specific wallet authorization. Development access is not permission to sign, deploy, transfer, pay or change authorities.

## 7. Initial acceptance criteria

- The authorized operator can reach the Development Environment through AstroCrown Account in staging after the staging-only `DEVELOPMENT_WORKSPACE_ACCOUNT_IDS` secret is deliberately configured for the exact account identifier.
- An ordinary authenticated account cannot see the entry or access the shell, module routes, metadata, fixtures, Token Studio HTML/assets, Token Studio project APIs or development APIs, even by direct URL, encoded path or crafted request.
- Production always denies the Development Environment and does not publish its private shell, routes, scripts or test fixtures.
- The workspace supports Token Studio as its first module and can register a future AstroCrown module without creating a separate development application.
- The Token Studio preview uses the same product UI implementation intended for customer release; it is not a disconnected demonstration copy.
- The operator can inspect responsive layouts and controlled workflow states without changing customer data, saved project configuration or committed source.
- A customer-preview journey uses an isolated synthetic/test identity and follows the same authorization and UI behavior intended for an ordinary user.
- Mocked, local and real DevNet evidence is clearly distinguished.
- Wallet prompts require an explicit action; real DevNet writes require fresh review and wallet approval.
- No wallet secret, browser credential or private customer data enters persistent development state, logs, screenshots or CI artifacts.
- No new paid service, provider secret, database, migration or production resource is introduced by the initial implementation.
- Product code changes remain in the established GitHub review and CI workflow.
- With the development allowlist absent or invalid, the ordinary owner-wallet Account sign-in, session continuation, logout and Account dashboard flows continue to pass their existing qualification; private-route denial does not sign out or mutate an Account session.
- The private page route preserves the existing per-tab workspace path scope and never introduces a root-scoped cookie or exposes a session token.
- Ordinary customer dashboards expose only released and entitled product features, never the private Development Environment.

## 8. Delivery sequence

1. [x] Implement the narrow staging-only development capability and server-side authorization path using the existing Account session; keep the allowlist unset by default.
2. [x] Add the Account dashboard **Development Workspace** entry only when the server returns the dedicated capability; add direct-route/API and browser denial tests for ordinary accounts while preserving their Account session.
3. [x] Build the initial private workspace shell and reusable product-module navigation, with the UI Workshop as the first active development tool.
4. [x] Mount the actual Token Studio product UI as the first preview module, retaining the existing per-tab Account session route.
5. Qualify all new Worker, staging build, Account browser and security checks before considering the staging secret or a deployment.
5. Add customer-preview mode with isolated test personas, fixtures and controlled responsive states.
6. Add the Scenario Runner, then Wallet Lab using existing wallet infrastructure and current signing protections.
7. Add sanitized evidence and feedback.
8. Register future AstroCrown product modules through the same workspace contract.
9. Independently qualify the customer-facing Token Studio dashboard entry and public release gates; keep it separate from the private Development Environment.

The Development Environment is a development-enabler, not a reason to postpone acceptance-critical Token Studio work or to claim unfinished features are operational. The current Account status page is only an interim placeholder until the capability-gated workspace is implemented.
