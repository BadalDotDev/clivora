import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;
const BCRYPT_MAX_BYTES = 72;

/**
 * Hashes a plain-text password using bcrypt.
 *
 * The resulting hash includes the salt and cost factor,
 * so we don't need to store those separately.
 */
export async function hashPassword(password: string): Promise<string> {
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    throw new Error('Password must not exceed 72 bytes.');
  }

  return bcrypt.hash(password, SALT_ROUNDS);
}

/**
 * Verifies a plain-text password against a stored bcrypt hash.
 */
export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
}
