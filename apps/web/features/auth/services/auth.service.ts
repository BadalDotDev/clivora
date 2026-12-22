import {
  loginResponseSchema,
  logoutResponseSchema,
  meResponseSchema,
  refreshResponseSchema,
  type LoginInput,
  type LoginResponse,
  type LogoutResponse,
  type MeResponse,
  type RefreshResponse,
} from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest } from '../../../lib/api/client';

export async function loginStaff(input: LoginInput, signal?: AbortSignal): Promise<LoginResponse> {
  const response = await apiRequest<unknown>('/auth/login', {
    method: 'POST',
    body: input,
    credentials: 'include',
    signal,
  });

  return loginResponseSchema.parse(response);
}

export async function refreshSession(signal?: AbortSignal): Promise<RefreshResponse> {
  const response = await apiRequest<unknown>('/auth/refresh', {
    method: 'POST',
    credentials: 'include',
    signal,
  });

  return refreshResponseSchema.parse(response);
}

export async function fetchCurrentUser(
  accessToken: string,
  signal?: AbortSignal,
): Promise<MeResponse> {
  const response = await apiRequest<unknown>('/auth/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    credentials: 'include',
    signal,
  });

  return meResponseSchema.parse(response);
}

export async function logoutStaff(signal?: AbortSignal): Promise<LogoutResponse> {
  const response = await apiRequest<unknown>('/auth/logout', {
    method: 'POST',
    credentials: 'include',
    signal,
  });

  return logoutResponseSchema.parse(response);
}

export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'invalid_credentials':
        return 'Invalid email or password.';
      case 'too_many_requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'validation_error':
        return 'Please check your email and password and try again.';
      case 'invalid_origin':
        return 'This request was blocked for security reasons. Please reload the page and try again.';
      case 'unauthorized':
        return 'Your session is no longer valid. Please sign in again.';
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
