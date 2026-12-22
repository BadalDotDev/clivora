import { describe, expect, it } from 'vitest';
import {
  acceptClinicAdminInviteSchema,
  acceptDoctorInviteSchema,
  createClinicAdminInviteSchema,
  createDoctorInviteSchema,
  inviteAcceptedResponseSchema,
  inviteRoleSchema,
  inviteSentResponseSchema,
} from './invite.schema';

describe('createDoctorInviteSchema', () => {
  it('accepts a valid email and normalizes it', () => {
    const result = createDoctorInviteSchema.safeParse({
      email: '  DOCTOR@CLIVORA.TEST  ',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.email).toBe('doctor@clivora.test');
    }
  });

  it('rejects an invalid email', () => {
    const result = createDoctorInviteSchema.safeParse({
      email: 'invalid-email',
    });

    expect(result.success).toBe(false);
  });

  it('rejects clinicId and role fields', () => {
    const result = createDoctorInviteSchema.safeParse({
      email: 'doctor@clivora.test',
      clinicId: '660e8400-e29b-41d4-a716-446655440000',
      role: 'platform_admin',
    });

    expect(result.success).toBe(false);
  });
});

describe('acceptDoctorInviteSchema', () => {
  const validToken = '0123456789abcdef'.repeat(4);
  const validInput = {
    token: validToken,
    name: 'Dr. Jane Smith',
    password: 'secure-password-123',
    specialty: 'Cardiology',
  };

  it('accepts valid invitation details', () => {
    expect(acceptDoctorInviteSchema.safeParse(validInput).success).toBe(true);
  });

  it('trims the name and specialty', () => {
    const result = acceptDoctorInviteSchema.safeParse({
      ...validInput,
      name: '  Dr. Jane Smith  ',
      specialty: '  Cardiology  ',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.name).toBe('Dr. Jane Smith');
      expect(result.data.specialty).toBe('Cardiology');
    }
  });

  it('rejects missing required fields', () => {
    expect(
      acceptDoctorInviteSchema.safeParse({
        token: validInput.token,
        password: validInput.password,
        specialty: validInput.specialty,
      }).success,
    ).toBe(false);
  });

  it('rejects empty names and specialties', () => {
    expect(
      acceptDoctorInviteSchema.safeParse({
        ...validInput,
        name: ' ',
      }).success,
    ).toBe(false);

    expect(
      acceptDoctorInviteSchema.safeParse({
        ...validInput,
        specialty: ' ',
      }).success,
    ).toBe(false);
  });

  it('rejects malformed invitation tokens and surrounding whitespace', () => {
    const invalidTokens = [
      '',
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64),
      `g${'a'.repeat(63)}`,
      ` ${validToken}`,
      `${validToken} `,
      ` ${validToken} `,
      `${validToken}\n`,
      `${validToken}\r\n`,
    ];

    for (const token of invalidTokens) {
      expect(acceptDoctorInviteSchema.safeParse({ ...validInput, token }).success).toBe(false);
    }
  });

  it('rejects passwords shorter than 8 characters', () => {
    expect(
      acceptDoctorInviteSchema.safeParse({
        ...validInput,
        password: 'a'.repeat(7),
      }).success,
    ).toBe(false);
  });

  it('rejects passwords exceeding bcrypt byte limits', () => {
    expect(
      acceptDoctorInviteSchema.safeParse({
        ...validInput,
        password: 'a'.repeat(73),
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected fields', () => {
    expect(
      acceptDoctorInviteSchema.safeParse({
        ...validInput,
        clinicId: '660e8400-e29b-41d4-a716-446655440000',
        role: 'clinic_admin',
      }).success,
    ).toBe(false);
  });
});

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
