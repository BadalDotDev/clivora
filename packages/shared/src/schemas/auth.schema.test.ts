import { describe, expect, it } from 'vitest';
import { loginSchema, newPasswordSchema, passwordSchema } from './auth.schema';

describe('loginSchema', () => {
  it('accepts valid login credentials', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: 'my-secret-password',
    });

    expect(result.success).toBe(true);
  });

  it('normalizes email casing and whitespace', () => {
    const result = loginSchema.safeParse({
      email: '  BADAL@EXAMPLE.COM  ',
      password: 'my-secret-password',
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.email).toBe('badal@example.com');
    }
  });

  it('rejects an invalid email', () => {
    const result = loginSchema.safeParse({
      email: 'not-an-email',
      password: 'my-secret-password',
    });

    expect(result.success).toBe(false);
  });

  it('rejects an empty password', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: '',
    });

    expect(result.success).toBe(false);
  });

  it('rejects passwords longer than 128 characters', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: 'a'.repeat(129),
    });

    expect(result.success).toBe(false);
  });

  it('rejects unexpected fields', () => {
    const result = loginSchema.safeParse({
      email: 'badal@example.com',
      password: 'my-secret-password',
      role: 'platform_admin',
    });

    expect(result.success).toBe(false);
  });

  it('rejects passwords exceeding 72 bytes', () => {
    const result = passwordSchema.safeParse('a'.repeat(73));

    expect(result.success).toBe(false);
  });

  it('rejects Unicode passwords exceeding 72 bytes', () => {
    // Each emoji uses 4 UTF-8 bytes.
    const result = passwordSchema.safeParse('😀'.repeat(19));

    expect(result.success).toBe(false);
  });

  it('accepts passwords within the 72-byte limit', () => {
    const result = passwordSchema.safeParse('😀'.repeat(18));

    expect(result.success).toBe(true);
  });

  it('still accepts a one-character password for login compatibility', () => {
    const result = passwordSchema.safeParse('a');

    expect(result.success).toBe(true);
  });
});

describe('newPasswordSchema', () => {
  it('accepts a password at the 8-character minimum', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(8)).success).toBe(true);
  });

  it('rejects passwords shorter than 8 characters', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(7)).success).toBe(false);
  });

  it('accepts passwords up to the 72-byte limit', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(72)).success).toBe(true);
    // Each emoji uses 4 UTF-8 bytes (18 * 4 = 72 bytes).
    expect(newPasswordSchema.safeParse('😀'.repeat(18)).success).toBe(true);
  });

  it('rejects passwords exceeding 128 characters', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });

  it('rejects passwords exceeding 72 UTF-8 bytes', () => {
    expect(newPasswordSchema.safeParse('a'.repeat(73)).success).toBe(false);
    // Each emoji uses 4 UTF-8 bytes (19 * 4 = 76 bytes).
    expect(newPasswordSchema.safeParse('😀'.repeat(19)).success).toBe(false);
  });
});
