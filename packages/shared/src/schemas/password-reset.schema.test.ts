import { describe, expect, it } from 'vitest';
import { forgotPasswordSchema, resetPasswordSchema } from './password-reset.schema';

const validToken = '0123456789abcdef'.repeat(4);

describe('forgotPasswordSchema', () => {
  it('accepts a valid email and normalizes casing and whitespace', () => {
    const result = forgotPasswordSchema.safeParse({
      email: '  DOCTOR@CLIVORA.TEST  ',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.email).toBe('doctor@clivora.test');
    }
  });

  it('rejects an invalid email', () => {
    expect(
      forgotPasswordSchema.safeParse({
        email: 'not-an-email',
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected fields', () => {
    expect(
      forgotPasswordSchema.safeParse({
        email: 'doctor@clivora.test',
        clinicId: '660e8400-e29b-41d4-a716-446655440000',
        role: 'platform_admin',
      }).success,
    ).toBe(false);
  });
});

describe('resetPasswordSchema', () => {
  const validInput = {
    token: validToken,
    password: 'NewPassword123!',
  };

  it('accepts a 64-character lowercase hex token and valid password', () => {
    expect(resetPasswordSchema.safeParse(validInput).success).toBe(true);
  });

  it('rejects missing required fields', () => {
    expect(resetPasswordSchema.safeParse({ token: validToken }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: validInput.password }).success).toBe(false);
  });

  it('rejects malformed tokens', () => {
    expect(resetPasswordSchema.safeParse({ ...validInput, token: '' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ ...validInput, token: 'a'.repeat(63) }).success).toBe(
      false,
    );
    expect(resetPasswordSchema.safeParse({ ...validInput, token: 'a'.repeat(65) }).success).toBe(
      false,
    );
    expect(resetPasswordSchema.safeParse({ ...validInput, token: 'A'.repeat(64) }).success).toBe(
      false,
    );
    expect(
      resetPasswordSchema.safeParse({ ...validInput, token: `g${'a'.repeat(63)}` }).success,
    ).toBe(false);
  });

  it('rejects tokens with surrounding whitespace', () => {
    expect(resetPasswordSchema.safeParse({ ...validInput, token: ` ${validToken}` }).success).toBe(
      false,
    );
    expect(resetPasswordSchema.safeParse({ ...validInput, token: `${validToken} ` }).success).toBe(
      false,
    );
    expect(resetPasswordSchema.safeParse({ ...validInput, token: ` ${validToken} ` }).success).toBe(
      false,
    );
    expect(resetPasswordSchema.safeParse({ ...validInput, token: `${validToken}\n` }).success).toBe(
      false,
    );
    expect(
      resetPasswordSchema.safeParse({ ...validInput, token: `${validToken}\r\n` }).success,
    ).toBe(false);
  });

  it('rejects passwords shorter than 8 characters or exceeding 72 UTF-8 bytes', () => {
    expect(resetPasswordSchema.safeParse({ ...validInput, password: 'a'.repeat(7) }).success).toBe(
      false,
    );
    expect(resetPasswordSchema.safeParse({ ...validInput, password: 'a'.repeat(73) }).success).toBe(
      false,
    );
  });

  it('rejects unexpected fields', () => {
    expect(
      resetPasswordSchema.safeParse({
        ...validInput,
        email: 'doctor@clivora.test',
        clinicId: '660e8400-e29b-41d4-a716-446655440000',
        role: 'clinic_admin',
      }).success,
    ).toBe(false);
  });
});
