export const ADMIN_DASHBOARD_ENTRY_PERMISSION = "admin.dashboard.access";

/**
 * Dashboard-entry capability is derived only from server-loaded role and
 * permission records. A client-provided role/flag is never an input.
 */
export function hasAdminDashboardEntryPermission(roleRecord, permissionRows) {
  if (!roleRecord || !Array.isArray(permissionRows)) return false;
  return permissionRows.some((row) =>
    row && row.permission === ADMIN_DASHBOARD_ENTRY_PERMISSION
  );
}
