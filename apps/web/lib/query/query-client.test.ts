import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import {
  createQueryClient,
  QUERY_GC_TIME_MS,
  QUERY_STALE_TIME_MS,
  shouldRetryQuery,
} from './query-client';

describe('query-client', () => {
  it('configures expected default query and mutation options', () => {
    const queryClient = createQueryClient();
    const defaults = queryClient.getDefaultOptions();

    expect(defaults.queries?.staleTime).toBe(QUERY_STALE_TIME_MS);
    expect(defaults.queries?.staleTime).toBe(30_000);
    expect(defaults.queries?.gcTime).toBe(QUERY_GC_TIME_MS);
    expect(defaults.queries?.gcTime).toBe(300_000);
    expect(defaults.queries?.refetchOnWindowFocus).toBe(false);
    expect(defaults.queries?.retry).toBe(shouldRetryQuery);
    expect(defaults.mutations?.retry).toBe(false);
  });

  it('never retries 4xx API errors', () => {
    const clientErrorStatuses = [400, 401, 403, 404, 409, 429];

    for (const status of clientErrorStatuses) {
      expect(shouldRetryQuery(0, new ApiError(status, 'client_error'))).toBe(false);
      expect(shouldRetryQuery(1, new ApiError(status, 'client_error'))).toBe(false);
    }
  });

  it('retries 5xx API errors at most once', () => {
    expect(shouldRetryQuery(0, new ApiError(500, 'internal_error'))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError(503, 'service_unavailable'))).toBe(true);
    expect(shouldRetryQuery(1, new ApiError(500, 'internal_error'))).toBe(false);
    expect(shouldRetryQuery(2, new ApiError(503, 'service_unavailable'))).toBe(false);
  });

  it('retries transient network errors at most once', () => {
    const networkError = new Error('Unable to connect to the server. Please try again.');

    expect(shouldRetryQuery(0, networkError)).toBe(true);
    expect(shouldRetryQuery(1, networkError)).toBe(false);
  });

  it('never retries aborted requests', () => {
    const abortError = new Error('The operation was aborted.');
    abortError.name = 'AbortError';

    expect(shouldRetryQuery(0, abortError)).toBe(false);
  });
});
