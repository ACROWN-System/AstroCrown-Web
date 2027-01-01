# AstroCrown Administrative Authorization Model

**Status:** Architecture policy for future implementation; no new administrator roles or permission store are activated by this document.  
**Initial application:** Private Development Workspace, then other AstroCrown products only through separately qualified module and service policies.

## 1. Identity is not authority

An AstroCrown Account identifies an authenticated principal. An Account does not become an administrator merely because it exists, owns a wallet, has a linked wallet, can sign in, or can open one private workspace.

Administrative authority is a separate, explicit assignment made to an Account for defined work. Different administrator Accounts may have different responsibilities, scopes, permission levels, approval requirements and expiry dates. One Account may hold more than one assignment, but each assignment remains independently inspectable and revocable.

The immutable primary owner identity and its existing sign-in, session and recovery behavior remain separate from delegated administrator assignments. Granting, changing or revoking an administrator assignment must never replace, transfer, weaken or recover the primary owner identity.

Do not introduce a generic `isAdmin` flag, a universal administrator role, or an assumption that one administrator can perform every administrative task.

## 2. Authorization is assignment-based

An authorization decision must consider all of the following on the server for the requested action:

- **Principal:** the Account identity established by the existing authenticated Account session.
- **Assignment:** an active, explicit permission assignment to that Account.
- **Purpose:** the administrative work the assignment exists to perform.
- **Scope:** the product, module, resource, account group or specific object the assignment covers.
- **Environment:** local, staging or production, with environment-specific restrictions.
- **Action:** the exact read, create, edit, execute, approve, manage or revoke operation requested.
- **Risk conditions:** any required second-person approval, time window, step-up verification, transaction review or other control defined for that action.

An assignment should carry, at minimum, a stable assignment identifier, subject Account identifier, permission-set or role-template identifier, scope, purpose, allowed actions, environment, validity window, issuer/delegator, approval reference where required, status, and revocation metadata. This is a future logical contract, not an instruction to add a D1 table or migration now.

The server must derive the principal from the authenticated session. A caller-supplied Account ID, wallet address, workspace ID, role name, client flag, hidden URL or request-body claim is never proof of authority.

## 3. Permission levels describe risk, not rank

Permission levels should be assigned to individual capabilities and their risk, not treated as a single ladder where every higher-level administrator automatically inherits every lower-level privilege.

Use these distinctions when designing a module's permission catalogue:

| Capability class | Typical authority | Default boundary |
|---|---|---|
| Read / observe | View approved information and sanitized evidence | No state changes |
| Contribute / maintain | Edit bounded product or preview configuration | No account security, secrets, deployment or production authority |
| Test / operate | Run approved scenarios against isolated fixtures or designated test environments | No real signing, customer-data access or environment escalation |
| Approve | Approve a specified operation after reviewing its context | Approval is limited to that operation and does not itself execute it |
| Administer assignments | Grant, change or revoke permissions within a specifically delegated scope | Cannot self-elevate or grant authority beyond the delegator's own grant ceiling |
| Sensitive operation | Perform a narrowly identified high-impact staging or production action | Requires its own qualification, safeguards and explicit approval policy |

These are capability classes, not ready-made global roles. A reviewer may have read access to evidence but no ability to edit a module. A developer may edit Token Studio previews without seeing other administrators' records. A release operator may deploy one approved staging build without being allowed to manage Account security. An assignment administrator may manage access but have no product-operation or deployment powers.

## 4. Example Development Workspace roles

The first workspace may later use narrowly scoped permission sets such as the following. These examples do not create permissions today and should be refined against actual tasks before implementation.

| Example permission set | Could allow | Must not imply |
|---|---|---|
| Workspace Observer | Open the workspace and inspect approved previews and sanitized status | Editing projects, changing assignments or running operations |
| Product Contributor | Work on an assigned product/module preview and its disposable development configuration | Access to unrelated modules, customer data, secrets or deployment |
| Scenario Operator | Run approved deterministic/local scenarios and inspect their results | Live-wallet signing, production writes or unrestricted test execution |
| Security Reviewer | Inspect sanitized security evidence and submit findings | Editing authorization policy, secrets or the reviewed code |
| Module Maintainer | Maintain a specifically assigned module's preview metadata and permitted fixtures | Managing other modules, Account authentication or global workspace access |
| Workspace Access Steward | Assign or revoke specified workspace permissions within a delegated scope | Self-granting, crossing scope boundaries or acquiring deployment/owner authority |
| Staging Release Operator | Perform a specifically approved staging release through the established deployment workflow | Production release, database migration or unrelated Cloudflare changes |

A role name is only a human-readable template. The actual authorization must be the explicit set of permitted actions and limits. In particular, **workspace entry is not workspace administration**, and workspace administration is not Account administration.

## 5. Delegation and separation of duties

- Default deny: no assignment means no administrative action.
- Least privilege: grant only the minimum permissions needed for the stated task and scope.
- No implicit inheritance: one module, environment or permission set does not confer another.
- Delegation ceiling: an issuer may grant only permissions and scopes that the issuer is expressly allowed to delegate.
- No self-elevation: an administrator cannot grant themselves new authority, approve their own elevation or bypass a required independent approver.
- Separation of duties: for sensitive changes, separate requester, approver and executor where practicable.
- Time bounds: temporary access should expire automatically; sensitive elevation should be just-in-time and limited to the required task window.
- Revocation: revoke an assignment independently and have subsequent server authorization checks reject it. Do not require deletion or alteration of the person's Account.
- Auditability: record grants, changes, approvals, use of sensitive permissions and revocations with actor, subject, scope, purpose, action, time and outcome. Do not log session cookies, private keys, wallet secrets or unnecessary personal data.
- Explicit conflicts: where two assignments conflict, the policy must state which actions are denied or require separate approval; do not rely on vague role ordering.

For high-impact operations, require a specific approval policy before implementation. Possible controls include independent approval, time-limited elevation, a fresh review of the exact operation and a recorded reason. Do not introduce a new authentication flow or alter existing Account sign-in to implement these controls without separate design and authorization.

## 6. Keep security domains separate

The following permissions are separate domains and must not be bundled into one generic administrator role:

- Development Workspace entry and module administration.
- Product project access and product lifecycle operations.
- Account profile, linked-wallet and account-management operations.
- Owner identity, authentication, session and recovery controls.
- Administrator assignment and delegation.
- Secrets, provider configuration and Cloudflare environment settings.
- D1 schema, migrations and data access.
- Source repository, protected-branch changes and CI/CD deployment.
- Payments, token issuance, wallet signing and blockchain transactions.
- Production operations and emergency access.

Authority in one domain never implies authority in another. For example, a Development Workspace administrator cannot thereby change Account sessions, rotate the owner's wallet, read arbitrary account records, set Cloudflare secrets, apply migrations, deploy production or authorize a blockchain transaction.

## 7. Current implementation boundary

The private Development Workspace uses a single coarse **workspace-entry capability** after the existing Account session has authenticated. The optional staging secret \`DEVELOPMENT_WORKSPACE_ACCOUNT_IDS\` is an initial allowlist for that one capability; it is not a role catalogue, administrator registry, permission hierarchy or delegation system.

Although the secret parser can validate more than one identifier, adding more identifiers would grant each listed Account the same workspace-entry capability. It would not express differentiated tasks, scopes, modules, approval levels or administrative responsibilities. Do not use that list as a substitute for the multi-administrator model or expand it to onboard other administrators without separately approving the access design.

The Account Worker already has server-owned `auth_admin_roles` and `auth_admin_permissions` records for the separate Admin dashboard and privileged wallet step-up. This change extends that existing permission catalogue with `admin.dashboard.access`; it does not create a second administrator store or a generic client-side `isAdmin` flag. The Worker derives `adminDashboardEntryAllowed` from both an assigned administrator role and the exact permission row. For the current staging UI rollout, only the designated staging Account `AC-7FAEA9C549` sees the **Environment** menu choices. That account-specific menu gate is derived from the authenticated Account status and is navigation-only; it does not grant a role, permission, wallet session or access to any administrative API. All other Accounts, including any other Account that may separately hold an administrator role, keep the ordinary menu without Environment choices during this rollout. If the designated Account opens **Environment → Administration** before the server has assigned the role and explicit dashboard-entry permission, it receives a restricted landing page explaining that access is not yet enabled. Once both server-side assignments exist, selecting Administration starts the existing fresh administrator-wallet step-up. The Admin status API, wallet-enrolment paths and permissioned administrative operations continue to enforce their server-side boundaries independently. Selecting Standard returns to the ordinary Account Dashboard and ends an active temporary administrator-wallet session when the server confirms logout. The User dashboard no longer contains a separate Admin button/card.

For newly appointed administrators, the grantor must explicitly select \`admin.dashboard.access\` for the target Account, and the grantor must already be allowed to delegate that permission. Newly granted access is non-delegable by default. The additive migration \`0008_explicit-admin-dashboard-entry-permission.sql\` preserves the prior dashboard-entry behavior of already-appointed administrators; it does not grant the permission to ordinary users. Existing delegation is retained only where the existing \`admin.roles.grant\` permission was already marked delegable.

The Development Workspace allowlist and Admin dashboard permission are different capabilities. Workspace entry does not authorize every module action, and Admin dashboard entry does not imply workspace access, deployment, production, D1, secrets, Account authentication or wallet transaction authority. The existing Account authentication, owner-wallet identity, session/cookie behavior and recovery semantics remain unchanged. No staging secret is configured and no remote migration or deployment is performed by this policy.

### Initial Human Imperial HSIAN staging principal

The first staging Development Workspace has one explicit, pre-existing principal: Account identifier `AC-7FAEA9C549`. Migration `0009_hsian-staging-principal-bootstrap.sql` is a one-time, account-scoped bootstrap for the existing staging Account database. It does not create an Account, change Account identity, replace a primary wallet, modify sessions, enroll an administrator wallet, or create a new permission store.

The bootstrap assigns the existing administrator role and the complete current administrator permission catalogue: `admin.dashboard.access`, `admin.roles.grant`, and `admin.roles.revoke`. Those three permissions are marked delegable only on this principal so the HSIAN principal can appoint other administrators and revoke their administrator authority. Permission assignments subsequently made to other administrators remain non-delegable by default. The bootstrap records an append-only `admin_role_granted` audit event with a NULL actor to identify the system/migration bootstrap accurately; it does not fabricate a human grantor.

This is not a wildcard `isAdmin` flag and does not grant future permissions automatically. It grants only the three administrator capabilities implemented in the current Worker. It does not authorize secrets, D1 operations, deployments, production access, wallet transactions, payments, or any future product-specific actions. The existing Administration environment still requires the separate, fresh administrator-wallet enrollment/verification flow. The current role-revocation endpoint prevents an administrator from revoking their own role through that workflow, protecting the principal from accidental self-lockout.

Apply this migration only through the owner-authorized staging deployment process to the exact existing `acrown-account-staging` D1 database after its pinned UUID is verified. It is not a production bootstrap and must not be manually applied to any other database. If the exact Account identifier is absent from staging, the SQL deliberately makes no account or permission changes.

## 8. Required implementation gates

Before implementing differentiated administrator assignments:

1. Inventory real administrative tasks and identify which service, module, resource and environment each task affects.
2. Define an explicit permission catalogue with precise read/write/execute/approve/manage boundaries; remove duplicate or unnecessarily broad capabilities.
3. Threat-model privilege escalation, confused-deputy paths, cross-account access, stale sessions, delegation abuse, self-approval and revoked assignments.
4. Choose the smallest suitable authoritative storage and audit mechanism only after the permission contract is reviewed. Any D1 schema, binding, migration or remote-state change requires its own explicit authorization.
5. Enforce authorization server-side at every API/action and test both allowed and denied combinations, including attempts using another Account ID, linked wallet, changed workspace ID, direct API calls and stale/revoked assignments.
6. Verify that missing, malformed or unavailable authorization data denies only the administrative operation; ordinary Account sign-in, session continuation, dashboard, wallet linking and logout continue to work.
7. Preserve separate staging and production policies. Production permissions must never follow automatically from staging assignments.
8. Add independent review/approval and time limits for sensitive actions before making those actions available.
9. Qualify revocation, audit events, delegation boundaries and lockout-resistant rollback before enabling additional administrators.

The implementation remains additive to Account identity. It must fail closed for the specific privileged operation, never by disabling or mutating the underlying Account session.
