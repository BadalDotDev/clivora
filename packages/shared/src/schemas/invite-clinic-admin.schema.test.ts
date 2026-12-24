import { describe, expect, it } from 'vitest';
import {
  acceptClinicAdminInviteSchema,
  createClinicAdminInviteSchema,
  inviteAcceptedResponseSchema,
  inviteRoleSchema,
  inviteSentResponseSchema,
  inviteTokenSchema,
} from './invite.schema';

describe('createClinicAdminInviteSchema', () => {
  const clinicId = '660e8400-e29b-41d4-a716-446655440000';

  it('accepts a valid clinic ID and normalizes email', () => {
    const result = createClinicAdminInviteSchema.safeParse({
      clinicId,
      email: '  ADMIN@CLIVORA.TEST  ',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data).toEqual({
        clinicId,
        email: 'admin@clivora.test',
      });
    }
  });

  it('rejects missing or invalid clinic IDs and invalid emails', () => {
    expect(createClinicAdminInviteSchema.safeParse({ email: 'admin@clivora.test' }).success).toBe(
      false,
    );
    expect(
      createClinicAdminInviteSchema.safeParse({
        clinicId: 'not-a-uuid',
        email: 'admin@clivora.test',
      }).success,
    ).toBe(false);
    expect(
      createClinicAdminInviteSchema.safeParse({
        clinicId,
        email: 'invalid-email',
      }).success,
    ).toBe(false);
  });

  it('rejects role and unexpected fields', () => {
    expect(
      createClinicAdminInviteSchema.safeParse({
        clinicId,
        email: 'admin@clivora.test',
        role: 'platform_admin',
      }).success,
    ).toBe(false);
  });
});

describe('acceptClinicAdminInviteSchema', () => {
  const validToken = '0123456789abcdef'.repeat(4);
  const validInput = {
    token: validToken,
    name: 'Clinic Admin',
    password: 'secure-password-123',
  };

  it('accepts valid clinic-admin invitation details and trims the name', () => {
    const result = acceptClinicAdminInviteSchema.safeParse({
      ...validInput,
      name: '  Clinic Admin  ',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.name).toBe('Clinic Admin');
    }
  });

  it('rejects doctor-specific and unexpected fields', () => {
    expect(
      acceptClinicAdminInviteSchema.safeParse({
        ...validInput,
        specialty: 'Cardiology',
      }).success,
    ).toBe(false);

    expect(
      acceptClinicAdminInviteSchema.safeParse({
        ...validInput,
        clinicId: '660e8400-e29b-41d4-a716-446655440000',
        role: 'platform_admin',
      }).success,
    ).toBe(false);
  });

  it('rejects malformed tokens, weak passwords, and empty names', () => {
    expect(acceptClinicAdminInviteSchema.safeParse({ ...validInput, name: ' ' }).success).toBe(
      false,
    );
    expect(
      acceptClinicAdminInviteSchema.safeParse({ ...validInput, token: ` ${validToken}` }).success,
    ).toBe(false);
    expect(
      acceptClinicAdminInviteSchema.safeParse({ ...validInput, password: 'a'.repeat(7) }).success,
    ).toBe(false);
  });
});

describe('invite role and response schemas', () => {
  it('allows only clinic_admin and doctor invite roles', () => {
    expect(inviteRoleSchema.safeParse('clinic_admin').success).toBe(true);
    expect(inviteRoleSchema.safeParse('doctor').success).toBe(true);
    expect(inviteRoleSchema.safeParse('platform_admin').success).toBe(false);
  });

  it('exports inviteTokenSchema validating exact 64-character lowercase hex tokens', () => {
    expect(inviteTokenSchema.safeParse('0123456789abcdef'.repeat(4)).success).toBe(true);
    expect(inviteTokenSchema.safeParse('0123456789ABCDEF'.repeat(4)).success).toBe(false);
    expect(inviteTokenSchema.safeParse('a'.repeat(63)).success).toBe(false);
    expect(inviteTokenSchema.safeParse(` ${'a'.repeat(64)}`).success).toBe(false);
  });

  it('validates invite response schemas strictly', () => {
    expect(inviteSentResponseSchema.safeParse({ message: 'invitation_sent' }).success).toBe(true);
    expect(
      inviteSentResponseSchema.safeParse({ message: 'invitation_sent', extra: true }).success,
    ).toBe(false);
    expect(inviteAcceptedResponseSchema.safeParse({ message: 'invitation_accepted' }).success).toBe(
      true,
    );
    expect(inviteAcceptedResponseSchema.safeParse({ message: 'other' }).success).toBe(false);
  });
});
