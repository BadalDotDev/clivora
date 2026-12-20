import { describe, expect, it } from 'vitest';
import { acceptDoctorInviteSchema, createDoctorInviteSchema } from './invite.schema';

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
  const validInput = {
    token: 'a-valid-invitation-token',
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
