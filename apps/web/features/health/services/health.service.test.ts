import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHealthStatus } from './health.service';

describe('getHealthStatus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns validated health data for a successful response', async () => {
    const healthData = {
      status: 'ok',
      service: 'clivora-api',
      version: '0.1.0',
      time: '2026-12-20T00:00:00.000Z',
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(healthData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    await expect(getHealthStatus()).resolves.toEqual(healthData);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects an invalid health response', async () => {
    const invalidData = {
      status: 'healthy',
      service: 'clivora-api',
      version: '0.1.0',
      time: 'invalid-date',
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(invalidData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    await expect(getHealthStatus()).rejects.toThrow();
  });
});
