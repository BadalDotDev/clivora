import { describe, expect, it } from 'vitest';
import {
  assertOtpSecret,
  generateOtpCode,
  hashOtpCode,
  OtpConfigurationError,
  verifyOtpCodeHash,
} from './otp-crypto';

const secret = 'otp-secret-value-that-is-at-least-32-characters';
const scope = {
  otpId: '110e8400-e29b-41d4-a716-446655440000',
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
  appointmentId: '880e8400-e29b-41d4-a716-446655440000',
  purpose: 'booking_verify' as const,
  email: 'asha@clivora.test',
};

describe('otp-crypto', () => {
  it('generates 6-digit numeric codes and fails closed when OTP_SECRET is missing or weak', () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);

    expect(() => assertOtpSecret(undefined)).toThrow(OtpConfigurationError);
    expect(() => assertOtpSecret(' '.repeat(32))).toThrow(OtpConfigurationError);
    expect(() => assertOtpSecret('short')).toThrow(OtpConfigurationError);
  });

  it('binds HMAC-SHA256 OTP hashes to otpId, clinicId, appointmentId, purpose, and email', () => {
    const hash = hashOtpCode(secret, scope, '042918');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyOtpCodeHash(secret, scope, '042918', hash)).toBe(true);
    expect(verifyOtpCodeHash(secret, scope, '042919', hash)).toBe(false);
    expect(
      verifyOtpCodeHash(secret, { ...scope, email: 'other@clivora.test' }, '042918', hash),
    ).toBe(false);
    expect(
      verifyOtpCodeHash(
        secret,
        { ...scope, appointmentId: '990e8400-e29b-41d4-a716-446655440000' },
        '042918',
        hash,
      ),
    ).toBe(false);
    expect(verifyOtpCodeHash(secret, scope, '042918', 'not-hex')).toBe(false);
  });
});
