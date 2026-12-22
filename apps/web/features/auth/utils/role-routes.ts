import type { UserRole } from '@clivora/shared';

export const ROLE_HOME_PATHS: Record<UserRole, string> = {
  platform_admin: '/platform',
  clinic_admin: '/clinic',
  doctor: '/doctor',
};

/**
 * Returns the default workspace path for a verified staff role.
 * Frontend navigation helper only; the API enforces authorization.
 */
export function getRoleHomePath(role: UserRole): string {
  return ROLE_HOME_PATHS[role];
}

/**
 * Checks whether a staff role is included in an allowed role list.
 * Frontend UX helper only; never a security boundary.
 */
export function isRoleAllowed(role: UserRole, allowedRoles: readonly UserRole[]): boolean {
  return allowedRoles.includes(role);
}
