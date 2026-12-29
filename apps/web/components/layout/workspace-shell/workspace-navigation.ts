import type { UserRole } from '@clivora/shared';
import { ROLE_HOME_PATHS } from '@/features/auth/utils/role-routes';

export type NavItem = {
  label: string;
  href: string;
  exact?: boolean;
};

export type WorkspaceMeta = {
  workspaceLabel: string;
  navItems: readonly NavItem[];
};

export const WORKSPACE_CONFIG: Record<UserRole, WorkspaceMeta> = {
  platform_admin: {
    workspaceLabel: 'Platform',
    navItems: [
      { label: 'Overview', href: ROLE_HOME_PATHS.platform_admin, exact: true },
      { label: 'Clinics', href: `${ROLE_HOME_PATHS.platform_admin}/clinics` },
    ],
  },
  clinic_admin: {
    workspaceLabel: 'Clinic',
    navItems: [
      { label: 'Overview', href: ROLE_HOME_PATHS.clinic_admin, exact: true },
      { label: 'Appointments', href: `${ROLE_HOME_PATHS.clinic_admin}/appointments` },
      { label: 'Branches', href: `${ROLE_HOME_PATHS.clinic_admin}/branches` },
      { label: 'Services', href: `${ROLE_HOME_PATHS.clinic_admin}/services` },
      { label: 'Doctors', href: `${ROLE_HOME_PATHS.clinic_admin}/doctors` },
      { label: 'Closures', href: `${ROLE_HOME_PATHS.clinic_admin}/closures` },
      { label: 'Settings', href: `${ROLE_HOME_PATHS.clinic_admin}/settings` },
    ],
  },
  doctor: {
    workspaceLabel: 'Doctor',
    navItems: [
      { label: 'Overview', href: ROLE_HOME_PATHS.doctor, exact: true },
      { label: 'Appointments', href: `${ROLE_HOME_PATHS.doctor}/appointments` },
      { label: 'Availability', href: `${ROLE_HOME_PATHS.doctor}/availability` },
      { label: 'Time off', href: `${ROLE_HOME_PATHS.doctor}/time-off` },
    ],
  },
};

export function isNavItemActive(pathname: string, href: string, exact = false): boolean {
  if (exact) {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}
