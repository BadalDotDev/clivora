import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';

export const QUERY_STALE_TIME_MS = 30_000;
export const QUERY_GC_TIME_MS = 5 * 60_000;
export const MAX_TRANSIENT_QUERY_RETRIES = 1;

/**
 * Retries transient network errors and 5xx server failures at most once.
 * Never retries 4xx responses (including 401, since the API client already
 * performs its own single-flight refresh retry) or aborted requests.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_TRANSIENT_QUERY_RETRIES) {
    return false;
  }

  if (error instanceof ApiError) {
    return error.status >= 500;
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return false;
  }

  return true;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME_MS,
        gcTime: QUERY_GC_TIME_MS,
        refetchOnWindowFocus: false,
        retry: shouldRetryQuery,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
