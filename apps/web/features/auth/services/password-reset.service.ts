import {
  forgotPasswordResponseSchema,
  resetPasswordResponseSchema,
  type ForgotPasswordInput,
  type ForgotPasswordResponse,
  type ResetPasswordResponse,
} from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest } from '../../../lib/api/client';

/**
 * Requests a password-reset email via the public POST /auth/forgot-password endpoint.
 * Intentionally omits cookies, Authorization headers, and refresh/retry handling.
 */
export async function requestPasswordReset(
  input: ForgotPasswordInput,
  signal?: AbortSignal,
): Promise<ForgotPasswordResponse> {
  const response = await apiRequest<unknown>('/auth/forgot-password', {
    method: 'POST',
    body: input,
    credentials: 'omit',
    signal,
  });

  return forgotPasswordResponseSchema.parse(response);
}

/**
 * Completes a password reset via the public POST /auth/reset-password endpoint.
 * Intentionally omits cookies, Authorization headers, and refresh/retry handling.
 */
export async function resetPassword(
  token: string,
  password: string,
  signal?: AbortSignal,
): Promise<ResetPasswordResponse> {
  const response = await apiRequest<unknown>('/auth/reset-password', {
    method: 'POST',
    body: { token, password },
    credentials: 'omit',
    signal,
  });

  return resetPasswordResponseSchema.parse(response);
}

export function getForgotPasswordErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'too_many_requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'validation_error':
        return 'Please enter a valid email address and try again.';
      case 'invalid_origin':
        return 'This request was blocked for security reasons. Please reload the page and try again.';
      default:
        if (error.status >= 500) {
          return 'The server is temporarily unavailable. Please try again in a moment.';
        }

        return 'Unable to complete the request. Please try again.';
    }
  }

  if (
    error instanceof Error &&
    error.message === 'Unable to connect to the server. Please try again.'
  ) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}

export function getResetPasswordErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'invalid_or_expired_reset_token':
        return 'This password reset link is invalid or has expired. Please request a new one.';
      case 'too_many_requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'validation_error':
        return 'Please enter a valid password and try again.';
      case 'invalid_origin':
        return 'This request was blocked for security reasons. Please reload the page and try again.';
      default:
        if (error.status >= 500) {
          return 'The server is temporarily unavailable. Please try again in a moment.';
        }

        return 'Unable to complete the request. Please try again.';
    }
  }

  if (
    error instanceof Error &&
    error.message === 'Unable to connect to the server. Please try again.'
  ) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}
