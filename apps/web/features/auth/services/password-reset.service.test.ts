import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import {
  getForgotPasswordErrorMessage,
  getResetPasswordErrorMessage,
  requestPasswordReset,
  resetPassword,
} from './password-reset.service';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('password-reset.service', () => {
  it('posts forgot-password publicly without an Authorization header and parses the 202 response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'password_reset_requested' }), {
        status: 202,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await requestPasswordReset({ email: 'doctor@clivora.test' });

    expect(result).toEqual({ message: 'password_reset_requested' });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/auth/forgot-password');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(init.body).toBe(JSON.stringify({ email: 'doctor@clivora.test' }));
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
  });

  it('rejects unexpected response payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'ok' }), {
          status: 202,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(requestPasswordReset({ email: 'doctor@clivora.test' })).rejects.toThrow();
  });

  it('does not trigger refresh or retry when the endpoint unexpectedly returns 401', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    await expect(requestPasswordReset({ email: 'doctor@clivora.test' })).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('getForgotPasswordErrorMessage', () => {
  it('maps expected API errors to safe, forgot-password-specific messages', () => {
    expect(getForgotPasswordErrorMessage(new ApiError(400, 'validation_error'))).toBe(
      'Please enter a valid email address and try again.',
    );
    expect(getForgotPasswordErrorMessage(new ApiError(429, 'too_many_requests'))).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(getForgotPasswordErrorMessage(new ApiError(403, 'invalid_origin'))).toBe(
      'This request was blocked for security reasons. Please reload the page and try again.',
    );
    expect(getForgotPasswordErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );
    expect(getForgotPasswordErrorMessage(new ApiError(400, 'other_error'))).toBe(
      'Unable to complete the request. Please try again.',
    );
  });

  it('preserves connection errors and falls back safely for unknown errors', () => {
    expect(
      getForgotPasswordErrorMessage(
        new Error('Unable to connect to the server. Please try again.'),
      ),
    ).toBe('Unable to connect to the server. Please try again.');
    expect(getForgotPasswordErrorMessage(new Error('internal stack detail'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('resetPassword', () => {
  const validToken = 'a'.repeat(64);

  it('posts reset-password publicly with credentials omitted and parses the 200 response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'password_reset_complete' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await resetPassword(validToken, 'NewPassword123!');

    expect(result).toEqual({ message: 'password_reset_complete' });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/auth/reset-password');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(init.body).toBe(JSON.stringify({ token: validToken, password: 'NewPassword123!' }));
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
  });

  it('rejects unexpected response payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'done' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(resetPassword(validToken, 'NewPassword123!')).rejects.toThrow();
  });

  it('does not trigger refresh or retry when the endpoint unexpectedly returns 401', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    await expect(resetPassword(validToken, 'NewPassword123!')).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('getResetPasswordErrorMessage', () => {
  it('maps expected API errors to safe reset-password-specific messages', () => {
    expect(getResetPasswordErrorMessage(new ApiError(400, 'invalid_or_expired_reset_token'))).toBe(
      'This password reset link is invalid or has expired. Please request a new one.',
    );
    expect(getResetPasswordErrorMessage(new ApiError(400, 'validation_error'))).toBe(
      'Please enter a valid password and try again.',
    );
    expect(getResetPasswordErrorMessage(new ApiError(429, 'too_many_requests'))).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(getResetPasswordErrorMessage(new ApiError(403, 'invalid_origin'))).toBe(
      'This request was blocked for security reasons. Please reload the page and try again.',
    );
    expect(getResetPasswordErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );
    expect(getResetPasswordErrorMessage(new ApiError(400, 'other_error'))).toBe(
      'Unable to complete the request. Please try again.',
    );
  });

  it('preserves connection errors and falls back safely for unknown errors', () => {
    expect(
      getResetPasswordErrorMessage(new Error('Unable to connect to the server. Please try again.')),
    ).toBe('Unable to connect to the server. Please try again.');
    expect(getResetPasswordErrorMessage(new Error('internal stack detail'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
