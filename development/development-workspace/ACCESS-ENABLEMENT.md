# Private Development Workspace — staging access and rollback

**Status:** Procedure only. No staging Worker secret has been set and no deployment is authorized by this document.  
**Purpose:** Enable or revoke one narrowly scoped staging capability without changing AstroCrown Account authentication or access.

## Non-negotiable lockout boundary

The private Development Workspace is a separate capability layered after a successful, existing AstroCrown Account session. It is not a login method and is not a replacement for Account authentication.

Never change any of the following to grant or revoke Development Workspace access:

- the immutable primary owner wallet or its wallet family/proof method;
- Account sign-in, challenge issuance/verification, session cookies, workspace routing, session continuation or logout;
- linked-wallet permissions, administrator role assignment or administrator-wallet enrollment;
- account recovery behavior, D1 identity/binding/UUID or any migration;
- existing staging gate credentials, rate-limit secrets, Cloudflare account settings or production resources.

The development allowlist is checked only after the Worker has verified the existing Account session. If the allowlist is absent, malformed, over limit, or the runtime is not staging, private development is denied. The ordinary Account status/dashboard/sign-in/session paths must continue to work.

## Capability configuration

The Worker reads one optional secret:

`DEVELOPMENT_WORKSPACE_ACCOUNT_IDS`

Its value is a comma- or newline-separated list of exact AstroCrown account identifiers, such as `AC-0123456789`. Do not put a value in Git, Wrangler source configuration, browser storage, HTML, URLs, CI logs or screenshots.

The server validates every entry. If any entry is malformed, or the value is empty/oversized/overpopulated, the entire allowlist fails closed.

The current `DEVELOPMENT_WORKSPACE_ACCOUNT_IDS` list is only a coarse workspace-entry allowlist. It does not distinguish administrator responsibilities or permission levels. Every identifier in the list would receive the same entry capability; it does not grant separate module, approval, deployment, Account-management or other administrative permissions. Do not expand the list to onboard different administrators as a substitute for role-based assignments. The future model is documented in [`development/ADMINISTRATIVE-AUTHORIZATION-MODEL.md`](../ADMINISTRATIVE-AUTHORIZATION-MODEL.md). A primary-wallet address, linked wallet, administrator wallet, public handle, display name or workspace ID is not an accepted substitute for the Account identifier. CI uses a separate `DEVELOPMENT_WORKSPACE_LOCAL_TEST_MODE=true` switch only on an isolated local Worker bound to loopback. It can serve the stand-alone Token Studio UI test without an Account session so that UI/DevNet qualification remains independent. The Worker accepts it only when the request host is exactly `127.0.0.1`, `localhost` or `::1`; the switch never grants staging or production access and is not part of the Cloudflare staging secret.

## Initial HSIAN administrator access

The Human Imperial HSIAN staging Account is identified by the exact Account identifier `AC-7FAEA9C549`. The stacked PR adds migration `development/account-continuity/worker/migrations/0009_hsian-staging-principal-bootstrap.sql` to grant this existing account the three administrator permissions currently implemented by the Worker: `admin.dashboard.access`, `admin.roles.grant`, and `admin.roles.revoke`. It also records the bootstrap in the append-only administrator governance audit. It is data-only: no table/schema change, Account creation, primary-wallet change, session mutation, or administrator-wallet enrollment.

The migration must be applied only by the existing owner-authorized staging deployment process, which verifies the exact pinned UUID of the pre-existing `acrown-account-staging` D1 database before applying checked-in migrations. Do not run it against another database or production. After the authorized staging deployment, sign in to the same Account and refresh its status; the Environment choices should appear between the two divider lines. Selecting **Administration** still requires the existing explicit administrator-wallet enrollment and a fresh MetaMask message signature. That signature is an off-chain administrative proof, not a blockchain transaction, and does not replace or change the primary-wallet Account sign-in.

This bootstrap does not itself open the Development Workspace. The separate `DEVELOPMENT_WORKSPACE_ACCOUNT_IDS` staging secret must still be deliberately configured for the same exact Account identifier through the documented staging-only process before the private workspace entry and Token Studio preview are available.

## Enablement checklist — only after separate owner approval

1. Sign in to the existing staging AstroCrown Account normally with the immutable primary owner wallet. Confirm the Account dashboard and ordinary wallet/account controls are working first.
2. Read the Account identifier shown for that same signed-in account. Do not use a wallet address or browser workspace identifier.
3. In the Cloudflare dashboard, select only the existing staging Worker `astrocrown-account-staging-staging` and its staging environment. Do not select the non-staging/default Worker or any production Worker.
4. Add the secret `DEVELOPMENT_WORKSPACE_ACCOUNT_IDS` with only the exact authorized staging Account identifier. Do not change any other secret or variable.
5. Complete the separately required staging deployment authorization using the existing reviewed deployment workflow. Do not apply or invent any D1 migration for this capability.
6. Re-open the same staging Account tab. Confirm the ordinary dashboard is still authenticated and that the Development Workspace card appears.
7. Open the workspace. Confirm the UI Workshop loads the actual Token Studio bundle under the same `/w/{workspace-id}/...` route scope. Check the preview, then return to Account and verify the session remains active.
8. Separately verify with an ordinary, non-allowlisted test account that the card is absent and that direct requests for the workspace shell, Token Studio HTML/assets, Token Studio project APIs and development metadata return 404 while that account remains signed in.
9. Keep any real wallet connection, DevNet transaction, Mainnet access or provider change behind its existing separate explicit authorization and product acceptance criteria.

If any enablement step is uncertain, stop before setting the secret or deploying. Ordinary Account access remains the fallback; no development feature is worth risking primary Account continuity.

## Disablement and rollback

To revoke private development access, remove the secret from the staging Worker (or set it to an empty value) and apply the change through the separately authorized staging deployment process.

Expected result after revocation:

- the Development Workspace card disappears after the next Account status refresh;
- direct private workspace, Token Studio preview, Token Studio project API and development API requests return 404;
- any open development page fails its next server authorization recheck and hides the preview;
- ordinary Account sign-in, owner wallet, existing Account session, session continuation, dashboard, profile, wallet links and logout remain unchanged.

Do not revoke or rotate the primary owner wallet, Account session secrets, account database, administrator wallets or unrelated Cloudflare secrets as a rollback measure.

## Current state

The code and tests implement the private route guard, same-tab session routing, private workspace shell and the staged HSIAN administrator bootstrap. The new bootstrap migration is present in the review branch but has not been applied. The allowlist is intentionally unset in source and Wrangler configuration. Until the staging migration and the separate workspace allowlist are applied through their explicitly authorized staging steps, the HSIAN Environment menu and Development Workspace access are not active. No access change is made by reviewing source alone.
