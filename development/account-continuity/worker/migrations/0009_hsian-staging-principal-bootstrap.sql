-- Initial staging-only bootstrap for the confirmed Human Imperial HSIAN Account.
-- Apply this migration only to the existing acrown-account-staging D1 database.
-- It creates no tables and changes no Account identity, owner-wallet or session data.
-- The NULL grantor and explicit audit event identify this as an owner-approved
-- migration bootstrap rather than an administrator granting authority to itself.

INSERT INTO auth_admin_roles (
  account_id, granted_by_account_id, reason, created_at
)
SELECT
  account_id,
  NULL,
  'Initial staging bootstrap of the Human Imperial HSIAN principal.',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM auth_accounts
WHERE account_identifier = 'AC-7FAEA9C549'
ON CONFLICT(account_id) DO NOTHING;

INSERT INTO auth_admin_permissions (
  account_id, permission, can_delegate, granted_by_account_id, reason, created_at
)
SELECT
  account_id,
  'admin.dashboard.access',
  1,
  NULL,
  'Initial staging HSIAN principal bootstrap; may delegate this existing permission.',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM auth_accounts
WHERE account_identifier = 'AC-7FAEA9C549'
  AND EXISTS (
    SELECT 1 FROM auth_admin_roles
    WHERE auth_admin_roles.account_id = auth_accounts.account_id
  )
ON CONFLICT(account_id, permission) DO NOTHING;

INSERT INTO auth_admin_permissions (
  account_id, permission, can_delegate, granted_by_account_id, reason, created_at
)
SELECT
  account_id,
  'admin.roles.grant',
  1,
  NULL,
  'Initial staging HSIAN principal bootstrap; may delegate this existing permission.',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM auth_accounts
WHERE account_identifier = 'AC-7FAEA9C549'
  AND EXISTS (
    SELECT 1 FROM auth_admin_roles
    WHERE auth_admin_roles.account_id = auth_accounts.account_id
  )
ON CONFLICT(account_id, permission) DO NOTHING;

INSERT INTO auth_admin_permissions (
  account_id, permission, can_delegate, granted_by_account_id, reason, created_at
)
SELECT
  account_id,
  'admin.roles.revoke',
  1,
  NULL,
  'Initial staging HSIAN principal bootstrap; may delegate this existing permission.',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM auth_accounts
WHERE account_identifier = 'AC-7FAEA9C549'
  AND EXISTS (
    SELECT 1 FROM auth_admin_roles
    WHERE auth_admin_roles.account_id = auth_accounts.account_id
  )
ON CONFLICT(account_id, permission) DO NOTHING;

INSERT INTO auth_admin_governance_audit (
  audit_id, event_type, actor_account_id, target_account_id, reason, created_at, detail_json
)
SELECT
  lower(hex(randomblob(16))),
  'admin_role_granted',
  NULL,
  account_id,
  'Initial staging bootstrap of the Human Imperial HSIAN principal.',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  '{"bootstrap":"human-imperial-hsian-principal","permissionsAssigned":["admin.dashboard.access","admin.roles.grant","admin.roles.revoke"],"delegablePermissions":["admin.dashboard.access","admin.roles.grant","admin.roles.revoke"]}'
FROM auth_accounts
WHERE account_identifier = 'AC-7FAEA9C549'
  AND EXISTS (
    SELECT 1 FROM auth_admin_roles
    WHERE auth_admin_roles.account_id = auth_accounts.account_id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM auth_admin_governance_audit
    WHERE auth_admin_governance_audit.target_account_id = auth_accounts.account_id
      AND auth_admin_governance_audit.detail_json LIKE '%"bootstrap":"human-imperial-hsian-principal"%'
  );
