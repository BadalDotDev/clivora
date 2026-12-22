import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import {
  fetchCurrentUser,
  getAuthErrorMessage,
  loginStaff,
  logoutStaff,
  refreshSession,
} from './auth.service';

const validUser = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'admin@clivora.test',
  role: 'clinic_admin' as const,
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('auth.service', () => {
  it('logs in staff with credentials included and validates the response', async () => {
    const responseBody = {
      accessToken: 'access-token-123',
      user: validUser,
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responseBody), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await loginStaff({
      email: 'admin@clivora.test',
      password: 'Password123!',
    });

    expect(result).toEqual(responseBody);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/auth/login');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(init.body).toBe(
      JSON.stringify({ email: 'admin@clivora.test', password: 'Password123!' }),
    );
  });

  it('rejects malformed login responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            accessToken: 'access-token-123',
            user: { ...validUser, clinicId: null },
          }),
          { status: 200 },
        ),
      ),
    );

    await expect(
      loginStaff({ email: 'admin@clivora.test', password: 'Password123!' }),
    ).rejects.toThrow();
  });

  it('refreshes the session with credentials included and validates the response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ accessToken: 'new-access-token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await refreshSession();

    expect(result).toEqual({ accessToken: 'new-access-token' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/auth/refresh');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
  });

  it('fetches the current user with a Bearer token and validates the response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ user: validUser }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchCurrentUser('access-token-123');

    expect(result).toEqual({ user: validUser });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/auth/me');
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer access-token-123');
  });

  it('logs out staff with credentials included and validates the response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'logged_out' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await logoutStaff();

    expect(result).toEqual({ message: 'logged_out' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/auth/logout');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
  });

  it('rejects unexpected logout responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'ok' }), { status: 200 })),
    );

    await expect(logoutStaff()).rejects.toThrow();
  });
});

describe('getAuthErrorMessage', () => {
  it('maps known API error codes to calm user-facing messages', () => {
    expect(getAuthErrorMessage(new ApiError(401, 'invalid_credentials'))).toBe(
      'Invalid email or password.',
    );
    expect(getAuthErrorMessage(new ApiError(429, 'too_many_requests'))).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(getAuthErrorMessage(new ApiError(400, 'validation_error'))).toBe(
      'Please check your email and password and try again.',
    );
    expect(getAuthErrorMessage(new ApiError(403, 'invalid_origin'))).toBe(
      'This request was blocked for security reasons. Please reload the page and try again.',
    );
    expect(getAuthErrorMessage(new ApiError(401, 'unauthorized'))).toBe(
      'Your session is no longer valid. Please sign in again.',
    );
    expect(getAuthErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );
  });

  it('preserves connection errors and falls back safely for unknown errors', () => {
    expect(
      getAuthErrorMessage(new Error('Unable to connect to the server. Please try again.')),
    ).toBe('Unable to connect to the server. Please try again.');
    expect(getAuthErrorMessage(new Error('secret internal stack'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
