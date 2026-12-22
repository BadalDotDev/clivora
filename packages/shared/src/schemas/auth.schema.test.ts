import { describe, expect, it } from 'vitest';
import {
  authUserSchema,
  loginResponseSchema,
  loginSchema,
  logoutResponseSchema,
  meResponseSchema,
  newPasswordSchema,
  passwordSchema,
  refreshResponseSchema,
  userRoleSchema,
} from './auth.schema';

describe('loginSchema', () => {
  it('accepts valid login credentials', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: 'my-secret-password',
    });

    expect(result.success).toBe(true);
  });

  it('normalizes email casing and whitespace', () => {
    const result = loginSchema.safeParse({
      email: '  BADAL@EXAMPLE.COM  ',
      password: 'my-secret-password',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.email).toBe('badal@example.com');
    }
  });

  it('rejects an invalid email', () => {
    const result = loginSchema.safeParse({
      email: 'not-an-email',
      password: 'my-secret-password',
    });

    expect(result.success).toBe(false);
  });

  it('rejects an empty password', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: '',
    });

    expect(result.success).toBe(false);
  });

  it('rejects passwords longer than 128 characters', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: 'a'.repeat(129),
    });

    expect(result.success).toBe(false);
  });

  it('rejects unexpected fields', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: 'my-secret-password',
      role: 'platform_admin',
    });

    expect(result.success).toBe(false);
  });

  it('rejects passwords exceeding 72 bytes', () => {
    const result = passwordSchema.safeParse('a'.repeat(73));

    expect(result.success).toBe(false);
  });

  it('rejects Unicode passwords exceeding 72 bytes', () => {
    // Each emoji uses 4 UTF-8 bytes.
    const result = passwordSchema.safeParse('😀'.repeat(19));

    expect(result.success).toBe(false);
  });

  it('accepts passwords within the 72-byte limit', () => {
    const result = passwordSchema.safeParse('😀'.repeat(18));

    expect(result.success).toBe(true);
  });

  it('still accepts a one-character password for login compatibility', () => {
    const result = passwordSchema.safeParse('a');

    expect(result.success).toBe(true);
  });
});

describe('newPasswordSchema', () => {
  it('accepts a password at the 8-character minimum', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(8)).success).toBe(true);
  });

  it('rejects passwords shorter than 8 characters', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(7)).success).toBe(false);
  });

  it('accepts passwords up to the 72-byte limit', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(72)).success).toBe(true);
    // Each emoji uses 4 UTF-8 bytes (18 * 4 = 72 bytes).
    expect(newPasswordSchema.safeParse('😀'.repeat(18)).success).toBe(true);
  });

  it('rejects passwords exceeding 128 characters', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });

  it('rejects passwords exceeding 72 UTF-8 bytes', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(73)).success).toBe(false);
    // Each emoji uses 4 UTF-8 bytes (19 * 4 = 76 bytes).
    expect(newPasswordSchema.safeParse('😀'.repeat(19)).success).toBe(false);
  });
});

const validUserId = '550e8400-e29b-41d4-a716-446655440000';
const validClinicId = '660e8400-e29b-41d4-a716-446655440000';

const platformAdminUser = {
  id: validUserId,
  email: 'platform@clivora.test',
  role: 'platform_admin' as const,
  clinicId: null,
};

const clinicAdminUser = {
  id: validUserId,
  email: 'admin@clivora.test',
  role: 'clinic_admin' as const,
  clinicId: validClinicId,
};

const doctorUser = {
  id: validUserId,
  email: 'doctor@clivora.test',
  role: 'doctor' as const,
  clinicId: validClinicId,
};

describe('userRoleSchema', () => {
  it('accepts all three staff roles', () => {
    expect(userRoleSchema.safeParse('platform_admin').success).toBe(true);
    expect(userRoleSchema.safeParse('clinic_admin').success).toBe(true);
    expect(userRoleSchema.safeParse('doctor').success).toBe(true);
  });

  it('rejects invalid or unknown roles', () => {
    expect(userRoleSchema.safeParse('patient').success).toBe(false);
    expect(userRoleSchema.safeParse('super_admin').success).toBe(false);
    expect(userRoleSchema.safeParse('').success).toBe(false);
  });
});

describe('authUserSchema', () => {
  it('accepts valid users for all three staff roles', () => {
    expect(authUserSchema.safeParse(platformAdminUser).success).toBe(true);
    expect(authUserSchema.safeParse(clinicAdminUser).success).toBe(true);
    expect(authUserSchema.safeParse(doctorUser).success).toBe(true);
  });

  it('rejects a platform_admin with a non-null clinicId', () => {
    expect(
      authUserSchema.safeParse({
        ...platformAdminUser,
        clinicId: validClinicId,
      }).success,
    ).toBe(false);
  });

  it('rejects a clinic_admin or doctor with a null clinicId', () => {
    expect(
      authUserSchema.safeParse({
        ...clinicAdminUser,
        clinicId: null,
      }).success,
    ).toBe(false);

    expect(
      authUserSchema.safeParse({
        ...doctorUser,
        clinicId: null,
      }).success,
    ).toBe(false);
  });

  it('rejects invalid UUIDs, invalid emails, and unexpected sensitive fields', () => {
    expect(authUserSchema.safeParse({ ...doctorUser, id: 'not-a-uuid' }).success).toBe(false);
    expect(authUserSchema.safeParse({ ...doctorUser, clinicId: 'not-a-uuid' }).success).toBe(false);
    expect(authUserSchema.safeParse({ ...doctorUser, email: 'not-an-email' }).success).toBe(false);
    expect(authUserSchema.safeParse({ ...doctorUser, passwordHash: 'leaked-hash' }).success).toBe(
      false,
    );
    expect(authUserSchema.safeParse({ ...doctorUser, tokenVersion: 0 }).success).toBe(false);
  });
});

describe('auth response schemas', () => {
  it('accepts valid login, refresh, me, and logout responses', () => {
    expect(
      loginResponseSchema.safeParse({
        accessToken: 'jwt-access-token',
        user: clinicAdminUser,
      }).success,
    ).toBe(true);

    expect(
      refreshResponseSchema.safeParse({
        accessToken: 'new-jwt-access-token',
      }).success,
    ).toBe(true);

    expect(
      meResponseSchema.safeParse({
        user: doctorUser,
      }).success,
    ).toBe(true);

    expect(
      logoutResponseSchema.safeParse({
        message: 'logged_out',
      }).success,
    ).toBe(true);
  });

  it('rejects empty access tokens, wrong logout messages, and unexpected fields', () => {
    expect(
      loginResponseSchema.safeParse({
        accessToken: '',
        user: clinicAdminUser,
      }).success,
    ).toBe(false);

    expect(
      loginResponseSchema.safeParse({
        accessToken: 'jwt-access-token',
        user: clinicAdminUser,
        refreshToken: 'should-not-be-here',
      }).success,
    ).toBe(false);

    expect(
      refreshResponseSchema.safeParse({
        accessToken: '',
      }).success,
    ).toBe(false);

    expect(
      refreshResponseSchema.safeParse({
        accessToken: 'new-jwt-access-token',
        user: clinicAdminUser,
      }).success,
    ).toBe(false);

    expect(
      meResponseSchema.safeParse({
        user: { ...doctorUser, role: 'patient' },
      }).success,
    ).toBe(false);

    expect(
      meResponseSchema.safeParse({
        user: doctorUser,
        accessToken: 'unexpected',
      }).success,
    ).toBe(false);

    expect(
      logoutResponseSchema.safeParse({
        message: 'ok',
      }).success,
    ).toBe(false);

    expect(
      logoutResponseSchema.safeParse({
        message: 'logged_out',
        extra: true,
      }).success,
    ).toBe(false);
  });
});
