import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const HOLD_TOKEN_BYTES = 32;
const HEX_64_REGEX = /^[a-f0-9]{64}$/;
const ZERO_DIGEST = Buffer.alloc(32);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const MANAGE_TOKEN_TTL_DAYS = 30;

/**
 * Computes the management-token expiry timestamp (`endsAt + 30 days`).
 * Reuse whenever issuing a management token or rescheduling an appointment.
 */
export function computeManageTokenExpiresAt(endsAt: Date): Date {
  return new Date(endsAt.getTime() + MANAGE_TOKEN_TTL_DAYS * MS_PER_DAY);
}

export function generateHoldToken(): string {
  return randomBytes(HOLD_TOKEN_BYTES).toString('hex');
}

export function hashHoldToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Compares the SHA-256 digest of a supplied hold token against a stored hex digest
 * in constant time. Always executes timingSafeEqual even when storedHash is missing.
 */
export function verifyHoldTokenHash(suppliedToken: string, storedHash: string | null): boolean {
  const suppliedDigest = createHash('sha256').update(suppliedToken).digest();
  const hasValidStoredHash = storedHash !== null && HEX_64_REGEX.test(storedHash);
  const expectedDigest = hasValidStoredHash ? Buffer.from(storedHash, 'hex') : ZERO_DIGEST;
  const matches = timingSafeEqual(suppliedDigest, expectedDigest);
  return hasValidStoredHash && matches;
}
