-- Separate the right to enter the Admin dashboard from the administrator
-- role itself. A newly appointed administrator receives no dashboard entry
-- unless an authorized grantor explicitly delegates this permission.
--
-- Existing administrator roles already had an explicit dashboard entry under
-- the previous model. Preserve that established access during migration.
-- Where an existing administrator could delegate admin.roles.grant, preserve
-- that same narrowly established delegation capability for the new entry
-- permission; all other migrated entry permissions are non-delegable.

CREATE TABLE auth_admin_permissions_rebuilt (
  account_id TEXT NOT NULL REFERENCES auth_admin_roles(account_id) ON DELETE CASCADE,
  permission TEXT NOT NULL CHECK (
    permission IN ('admin.roles.grant','admin.roles.revoke','admin.dashboard.access')
  ),
  can_delegate INTEGER NOT NULL DEFAULT 0 CHECK (can_delegate IN (0,1)),
  granted_by_account_id TEXT REFERENCES auth_accounts(account_id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, permission)
);

INSERT INTO auth_admin_permissions_rebuilt (
  account_id, permission, can_delegate, granted_by_account_id, reason, created_at
)
SELECT account_id, permission, can_delegate, granted_by_account_id, reason, created_at
FROM auth_admin_permissions;

INSERT INTO auth_admin_permissions_rebuilt (
  account_id, permission, can_delegate, granted_by_account_id, reason, created_at
)
SELECT
  r.account_id,
  'admin.dashboard.access',
  CASE WHEN EXISTS (
    SELECT 1
    FROM auth_admin_permissions legacy
    WHERE legacy.account_id = r.account_id
      AND legacy.permission = 'admin.roles.grant'
      AND legacy.can_delegate = 1
  ) THEN 1 ELSE 0 END,
  r.granted_by_account_id,
  'Preserved existing administrator dashboard entry during explicit-permission migration.',
  r.created_at
FROM auth_admin_roles r
WHERE NOT EXISTS (
  SELECT 1
  FROM auth_admin_permissions existing
  WHERE existing.account_id = r.account_id
    AND existing.permission = 'admin.dashboard.access'
);

DROP TABLE auth_admin_permissions;
ALTER TABLE auth_admin_permissions_rebuilt RENAME TO auth_admin_permissions;

CREATE INDEX auth_admin_permissions_lookup_idx
  ON auth_admin_permissions(account_id, permission, can_delegate);
