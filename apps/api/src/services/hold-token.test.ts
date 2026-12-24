import { describe, expect, it } from 'vitest';
import { generateHoldToken, hashHoldToken, verifyHoldTokenHash } from './hold-token';

describe('hold-token helpers', () => {
  it('generates unique 64-character lowercase hex tokens and deterministic SHA-256 hashes', () => {
    const tokenA = generateHoldToken();
    const tokenB = generateHoldToken();

    expect(tokenA).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenB).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenA).not.toBe(tokenB);

    const hashA = hashHoldToken(tokenA);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(hashA).not.toBe(tokenA);
    expect(hashHoldToken(tokenA)).toBe(hashA);
  });

  it('verifies tokens against stored hashes safely and rejects mismatches or invalid hashes', () => {
    const token = generateHoldToken();
    const storedHash = hashHoldToken(token);

    expect(verifyHoldTokenHash(token, storedHash)).toBe(true);
    expect(verifyHoldTokenHash(generateHoldToken(), storedHash)).toBe(false);
    expect(verifyHoldTokenHash(token.toUpperCase(), storedHash)).toBe(false);
    expect(verifyHoldTokenHash(token, null)).toBe(false);
    expect(verifyHoldTokenHash(token, 'not-a-valid-hex-hash')).toBe(false);
    expect(verifyHoldTokenHash(token, storedHash.toUpperCase())).toBe(false);
  });
});
