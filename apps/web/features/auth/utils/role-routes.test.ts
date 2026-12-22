import { describe, expect, it } from 'vitest';
import { getRoleHomePath, isRoleAllowed } from './role-routes';

describe('role-routes', () => {
  it('maps each staff role to its workspace path', () => {
    expect(getRoleHomePath('platform_admin')).toBe('/platform');
    expect(getRoleHomePath('clinic_admin')).toBe('/clinic');
    expect(getRoleHomePath('doctor')).toBe('/doctor');
  });

  it('checks whether a role is allowed for a route group', () => {
    expect(isRoleAllowed('platform_admin', ['platform_admin'])).toBe(true);
    expect(isRoleAllowed('clinic_admin', ['platform_admin'])).toBe(false);
    expect(isRoleAllowed('doctor', ['clinic_admin', 'doctor'])).toBe(true);
    expect(isRoleAllowed('platform_admin', ['clinic_admin', 'doctor'])).toBe(false);
  });
});
