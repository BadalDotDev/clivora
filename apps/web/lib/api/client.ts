import { apiErrorSchema } from '@clivora/shared';
import { apiBaseUrl } from '../config/env';
import { ApiError } from './api-error';

const NO_AUTH_RETRY_PATHS = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

/**
 * Discriminated result returned by refresh coordination so callers can
 * distinguish a genuinely expired session from a stale refresh discarded
 * after a logout or newer login.
 */
export type RefreshResult =
  | { status: 'refreshed'; accessToken: string; sessionVersion: number }
  | { status: 'expired'; sessionVersion: number }
  | { status: 'stale' };

export type RequestAuth = {
  getAccessToken: () => string | null;
  getSessionVersion?: () => number;
  refreshAccessToken: () => Promise<RefreshResult>;
  onUnauthorized?: () => void;
};

export type ApiRequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  auth?: RequestAuth;
};

function isNoAuthRetryPath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? path;
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return NO_AUTH_RETRY_PATHS.has(normalized);
}

async function executeRequest<T>(
  path: string,
  options: Omit<ApiRequestOptions, 'auth'>,
  accessToken: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  if (accessToken !== null) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers,
      credentials: options.credentials ?? 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error;
    }

    throw new Error('Unable to connect to the server. Please try again.');
  }

  const responseBody: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(responseBody);

    if (parsedError.success) {
      throw new ApiError(
        response.status,
        parsedError.data.error,
        parsedError.data.details,
        responseBody,
      );
    }

    throw new ApiError(response.status, 'request_failed');
  }

  return responseBody as T;
}

function isVersionCurrent(auth: RequestAuth, expectedVersion: number | undefined): boolean {
  if (expectedVersion === undefined || !auth.getSessionVersion) {
    return true;
  }

  return auth.getSessionVersion() === expectedVersion;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { auth, ...requestOptions } = options;

  if (!auth) {
    return executeRequest<T>(path, requestOptions, null);
  }

  const startVersion = auth.getSessionVersion?.();
  const initialToken = auth.getAccessToken();

  try {
    return await executeRequest<T>(path, requestOptions, initialToken);
  } catch (error) {
    const isUnauthorized = error instanceof ApiError && error.status === 401;

    if (!isUnauthorized || isNoAuthRetryPath(path)) {
      throw error;
    }

    // Ignore 401s belonging to a session that was already replaced or cleared.
    if (!isVersionCurrent(auth, startVersion)) {
      throw error;
    }

    const refreshResult = await auth.refreshAccessToken();

    if (refreshResult.status === 'stale') {
      throw error;
    }

    if (refreshResult.status === 'expired') {
      if (isVersionCurrent(auth, refreshResult.sessionVersion)) {
        auth.onUnauthorized?.();
      }

      throw error;
    }

    if (!isVersionCurrent(auth, refreshResult.sessionVersion)) {
      throw error;
    }

    try {
      return await executeRequest<T>(path, requestOptions, refreshResult.accessToken);
    } catch (retryError) {
      if (
        retryError instanceof ApiError &&
        retryError.status === 401 &&
        isVersionCurrent(auth, refreshResult.sessionVersion)
      ) {
        auth.onUnauthorized?.();
      }

      throw retryError;
    }
  }
}
