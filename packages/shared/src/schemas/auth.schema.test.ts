import { describe, expect, it } from 'vitest';
import { loginSchema, passwordSchema } from './auth.schema';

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
});
