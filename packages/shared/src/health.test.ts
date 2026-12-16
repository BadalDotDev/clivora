import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health';

describe('healthResponseSchema', () => {
  it('accepts a valid response', () => {
    const result = healthResponseSchema.safeParse({
      status: 'ok',
      service: 'clivora-api',
      version: '0.1.0',
      time: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('rejects an unknown status', () => {
    const result = healthResponseSchema.safeParse({
      status: 'down',
      service: 'clivora-api',
      version: '0.1.0',
      time: new Date().toISOString(),
    });
    expect(result.success).toBe(false);
  });

  it('rejects a time that is not an ISO timestamp', () => {
    const result = healthResponseSchema.safeParse({
      status: 'ok',
      service: 'clivora-api',
      version: '0.1.0',
      time: 'yesterday',
    });
    expect(result.success).toBe(false);
  });
});
