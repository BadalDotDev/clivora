import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.service';

describe('hashPassword', () => {
  it('returns a hash different from the original password', async () => {
    const password = 'Clivora@2026';

    const hash = await hashPassword(password);

    expect(hash).not.toBe(password);
    expect(hash).toMatch(/^\$2[aby]\$/);
  });

  it('generates different hashes for the same password', async () => {
    const password = 'Clivora@2026';

    const firstHash = await hashPassword(password);
    const secondHash = await hashPassword(password);

    expect(firstHash).not.toBe(secondHash);
  });

  it('rejects passwords exceeding 72 bytes', async () => {
    const password = 'a'.repeat(73);

    await expect(hashPassword(password)).rejects.toThrow('Password must not exceed 72 bytes.');
  });
});

describe('verifyPassword', () => {
  it('returns true for the correct password', async () => {
    const password = 'Clivora@2026';
    const hash = await hashPassword(password);

    await expect(verifyPassword(password, hash)).resolves.toBe(true);
  });

  it('returns false for an incorrect password', async () => {
    const hash = await hashPassword('Clivora@2026');

    await expect(verifyPassword('WrongPassword', hash)).resolves.toBe(false);
  });

  it('returns false for a password exceeding 72 bytes', async () => {
    const hash = await hashPassword('Clivora@2026');

    await expect(verifyPassword('a'.repeat(73), hash)).resolves.toBe(false);
  });
});
