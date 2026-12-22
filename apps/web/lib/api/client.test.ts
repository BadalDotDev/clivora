import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error';
import { apiRequest } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('returns parsed JSON for a successful response', async () => {
    const responseBody = {
      status: 'ok',
      service: 'clivora-api',
      version: '0.1.0',
      time: new Date().toISOString(),
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responseBody), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await apiRequest<typeof responseBody>('/health');

    expect(result).toEqual(responseBody);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/health',
      expect.objectContaining({
        credentials: 'include',
      }),
    );
  });

  it('serializes request bodies and sets the JSON content type', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'logged_out' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/auth/logout', {
      method: 'POST',
      body: { reason: 'user_action' },
    });

    const requestOptions = fetchMock.mock.calls[0]?.[1] as RequestInit;

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:4000/auth/logout', expect.any(Object));

    expect(requestOptions.method).toBe('POST');
    expect(requestOptions.body).toBe(JSON.stringify({ reason: 'user_action' }));
    expect(requestOptions.credentials).toBe('include');
    expect(new Headers(requestOptions.headers).get('Content-Type')).toBe('application/json');
  });

  it('throws ApiError with structured details for a valid API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: 'validation_error',
            details: {
              email: ['Please enter a valid email address.'],
            },
          }),
          { status: 400 },
        ),
      ),
    );

    try {
      await apiRequest('/auth/login', { method: 'POST' });
      throw new Error('Expected request to fail.');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 400,
        code: 'validation_error',
        details: {
          email: ['Please enter a valid email address.'],
        },
      });
    }
  });

  it('uses a fallback error code for an invalid error response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Unexpected failure' }), {
          status: 500,
        }),
      ),
    );

    await expect(apiRequest('/health')).rejects.toMatchObject({
      status: 500,
      code: 'request_failed',
    });
  });

  it('throws a readable error when the network request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/health')).rejects.toThrow(
      'Unable to connect to the server. Please try again.',
    );
  });

  it('preserves abort errors', async () => {
    const abortError = new DOMException('The operation was aborted.', 'AbortError');

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abortError));

    await expect(apiRequest('/health')).rejects.toBe(abortError);
  });

  it('attaches the Bearer access token when auth is provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const auth = {
      getAccessToken: () => 'access-token-123',
      refreshAccessToken: vi.fn(),
      onUnauthorized: vi.fn(),
    };

    const result = await apiRequest<{ ok: boolean }>('/protected', { auth });

    expect(result).toEqual({ ok: true });
    const requestOptions = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(requestOptions.headers).get('Authorization')).toBe(
      'Bearer access-token-123',
    );
    expect(requestOptions.credentials).toBe('include');
    expect(auth.refreshAccessToken).not.toHaveBeenCalled();
    expect(auth.onUnauthorized).not.toHaveBeenCalled();
  });

  it('refreshes once and retries a 401 authenticated request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const auth = {
      getAccessToken: () => 'expired-token',
      getSessionVersion: () => 1,
      refreshAccessToken: vi.fn().mockResolvedValue({
        status: 'refreshed' as const,
        accessToken: 'fresh-token',
        sessionVersion: 1,
      }),
      onUnauthorized: vi.fn(),
    };

    const result = await apiRequest<{ ok: boolean }>('/protected', { auth });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(auth.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(auth.onUnauthorized).not.toHaveBeenCalled();

    const firstHeaders = new Headers((fetchMock.mock.calls[0]?.[1] as RequestInit).headers);
    const secondHeaders = new Headers((fetchMock.mock.calls[1]?.[1] as RequestInit).headers);
    expect(firstHeaders.get('Authorization')).toBe('Bearer expired-token');
    expect(secondHeaders.get('Authorization')).toBe('Bearer fresh-token');
  });

  it('calls onUnauthorized and stops after a single retry returns 401', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const auth = {
      getAccessToken: () => 'expired-token',
      getSessionVersion: () => 1,
      refreshAccessToken: vi.fn().mockResolvedValue({
        status: 'refreshed' as const,
        accessToken: 'still-bad-token',
        sessionVersion: 1,
      }),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(auth.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(auth.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('calls onUnauthorized without retrying when the current session expires', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    const auth = {
      getAccessToken: () => 'expired-token',
      getSessionVersion: () => 2,
      refreshAccessToken: vi.fn().mockResolvedValue({
        status: 'expired' as const,
        sessionVersion: 2,
      }),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(auth.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not call onUnauthorized when user logs out while refresh is pending', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    let version = 1;
    let token: string | null = 'old-token';

    const auth = {
      getAccessToken: () => token,
      getSessionVersion: () => version,
      refreshAccessToken: vi.fn().mockImplementation(async () => {
        // User manually logs out while refresh is in flight.
        version = 2;
        token = null;
        return { status: 'stale' as const };
      }),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.onUnauthorized).not.toHaveBeenCalled();
    expect(token).toBeNull();
  });

  it('does not invalidate a newer login when an older request receives 401 and refresh becomes stale', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    let version = 1;
    let token: string | null = 'user-a-token';

    const auth = {
      getAccessToken: () => token,
      getSessionVersion: () => version,
      refreshAccessToken: vi.fn().mockImplementation(async () => {
        // User B signs in while User A's refresh is in flight.
        version = 2;
        token = 'user-b-token';
        return { status: 'stale' as const };
      }),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.onUnauthorized).not.toHaveBeenCalled();
    expect(token).toBe('user-b-token');
    expect(version).toBe(2);
  });

  it('does not call onUnauthorized if a newer login occurs before an expired refresh result settles', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    let version = 1;
    const auth = {
      getAccessToken: () => 'user-a-token',
      getSessionVersion: () => version,
      refreshAccessToken: vi.fn().mockImplementation(async () => {
        // Simulate session expiring at version 2, then User B immediately signing in at version 3.
        version = 3;
        return { status: 'expired' as const, sessionVersion: 2 };
      }),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(auth.onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not refresh or call onUnauthorized when a request started under an old session returns 401 after login switch', async () => {
    let version = 1;
    let token: string | null = 'user-a-token';

    const fetchMock = vi.fn().mockImplementation(async () => {
      // User B logs in before User A's request responds with 401.
      version = 2;
      token = 'user-b-token';
      return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const auth = {
      getAccessToken: () => token,
      getSessionVersion: () => version,
      refreshAccessToken: vi.fn(),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(auth.refreshAccessToken).not.toHaveBeenCalled();
    expect(auth.onUnauthorized).not.toHaveBeenCalled();
    expect(token).toBe('user-b-token');
  });

  it('does not call onUnauthorized when refresh fails with a temporary error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    const auth = {
      getAccessToken: () => 'expired-token',
      getSessionVersion: () => 1,
      refreshAccessToken: vi.fn().mockRejectedValue(new ApiError(429, 'too_many_requests')),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 429,
      code: 'too_many_requests',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not call onUnauthorized or refresh on non-401 failures', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: 'too_many_requests' }), { status: 429 }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const auth = {
      getAccessToken: () => 'valid-token',
      getSessionVersion: () => 1,
      refreshAccessToken: vi.fn(),
      onUnauthorized: vi.fn(),
    };

    await expect(apiRequest('/protected', { auth })).rejects.toMatchObject({
      status: 429,
      code: 'too_many_requests',
    });

    expect(auth.refreshAccessToken).not.toHaveBeenCalled();
    expect(auth.onUnauthorized).not.toHaveBeenCalled();
  });

  it('never automatically retries login, refresh, or logout on 401 including uppercase and mixed-case paths', async () => {
    const authPaths = [
      '/auth/login',
      '/auth/refresh',
      '/auth/logout',
      '/auth/refresh?check=1',
      '/AUTH/LOGIN',
      '/Auth/Refresh/',
      '/Auth/Logout#done',
    ];

    for (const path of authPaths) {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
        );

      vi.stubGlobal('fetch', fetchMock);

      const auth = {
        getAccessToken: () => 'some-token',
        getSessionVersion: () => 1,
        refreshAccessToken: vi.fn().mockResolvedValue({
          status: 'refreshed' as const,
          accessToken: 'new-token',
          sessionVersion: 1,
        }),
        onUnauthorized: vi.fn(),
      };

      await expect(apiRequest(path, { method: 'POST', auth })).rejects.toMatchObject({
        status: 401,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(auth.refreshAccessToken).not.toHaveBeenCalled();
      expect(auth.onUnauthorized).not.toHaveBeenCalled();
    }
  });
});
