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
});
