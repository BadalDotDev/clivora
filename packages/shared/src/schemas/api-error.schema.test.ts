import { describe, expect, it } from 'vitest';
import { apiErrorSchema } from './api-error.schema';

describe('apiErrorSchema', () => {
  it('accepts a basic API error', () => {
    expect(apiErrorSchema.safeParse({ error: 'unauthorized' }).success).toBe(true);
  });

  it('accepts validation errors with field details', () => {
    expect(
      apiErrorSchema.safeParse({
        error: 'validation_error',
        details: {
          email: ['Please enter a valid email address.'],
          password: ['Password is required.'],
        },
      }).success,
    ).toBe(true);
  });

  it('rejects an empty error code', () => {
    expect(apiErrorSchema.safeParse({ error: '' }).success).toBe(false);
  });

  it('rejects invalid validation details', () => {
    expect(
      apiErrorSchema.safeParse({
        error: 'validation_error',
        details: {
          email: 'Invalid email',
        },
      }).success,
    ).toBe(false);
  });
});
