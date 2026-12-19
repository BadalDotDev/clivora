import { apiErrorSchema } from '@clivora/shared';
import { apiBaseUrl } from '../config/env';
import { ApiError } from './api-error';

type ApiRequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
};

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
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
      throw new ApiError(response.status, parsedError.data.error, parsedError.data.details);
    }

    throw new ApiError(response.status, 'request_failed');
  }

  return responseBody as T;
}
