import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const HOLD_TOKEN_BYTES = 32;
const HEX_64_REGEX = /^[a-f0-9]{64}$/;
const ZERO_DIGEST = Buffer.alloc(32);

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
