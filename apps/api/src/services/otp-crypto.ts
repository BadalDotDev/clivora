import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { OTP_LENGTH, type EmailOtpPurpose } from '@clivora/shared';

const HEX_64_REGEX = /^[a-f0-9]{64}$/;
const ZERO_DIGEST = Buffer.alloc(32);

export class OtpConfigurationError extends Error {
  constructor() {
    super('OTP verification is not configured.');
    this.name = 'OtpConfigurationError';
  }
}

export type OtpHashScope = {
  otpId: string;
  clinicId: string;
  appointmentId: string;
  purpose: EmailOtpPurpose;
  email: string;
};

export function assertOtpSecret(secret: string | undefined): string {
  if (!secret || secret.trim().length < 32) {
    throw new OtpConfigurationError();
  }
  return secret;
}

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(OTP_LENGTH, '0');
}

function buildOtpDigest(secret: string, scope: OtpHashScope, code: string): Buffer {
  const payload = `${scope.otpId}:${scope.clinicId}:${scope.appointmentId}:${scope.purpose}:${scope.email}:${code}`;
  return createHmac('sha256', secret).update(payload).digest();
}

export function hashOtpCode(secret: string, scope: OtpHashScope, code: string): string {
  return buildOtpDigest(assertOtpSecret(secret), scope, code).toString('hex');
}

export function verifyOtpCodeHash(
  secret: string,
  scope: OtpHashScope,
  suppliedCode: string,
  storedHash: string,
): boolean {
  const suppliedDigest = buildOtpDigest(assertOtpSecret(secret), scope, suppliedCode);
  const hasValidHash = HEX_64_REGEX.test(storedHash);
  const expectedDigest = hasValidHash ? Buffer.from(storedHash, 'hex') : ZERO_DIGEST;
  const matches = timingSafeEqual(suppliedDigest, expectedDigest);
  return hasValidHash && matches;
}
