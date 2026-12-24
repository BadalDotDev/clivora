import type { ServiceResponse } from '@clivora/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest, type ApiRequestOptions } from '../../../lib/api/client';
import {
  getServiceErrorMessage,
  listServices,
  type AuthenticatedRequest,
} from './services.service';

afterEach(() => {
  vi.unstubAllGlobals();
});

type MockRequestFn = (path: string, options?: Omit<ApiRequestOptions, 'auth'>) => Promise<unknown>;

function createMockRequest() {
  const request = vi.fn<MockRequestFn>();

  return {
    request,
    // Confine the generic-to-concrete mock bridge to this single test helper.
    authenticatedRequest: request as unknown as AuthenticatedRequest,
  };
}

const validService: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

describe('services.service', () => {
  it('lists services through the injected authenticated request and validates the response', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({ services: [validService] });
    const controller = new AbortController();

    const result = await listServices(authenticatedRequest, controller.signal);

    expect(result).toEqual({ services: [validService] });
    expect(request).toHaveBeenCalledWith('/clinic/services', {
      method: 'GET',
      signal: controller.signal,
    });
  });

  it('omits signal when listing services without an AbortSignal', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({ services: [] });

    const result = await listServices(authenticatedRequest);

    expect(result).toEqual({ services: [] });
    expect(request).toHaveBeenCalledWith('/clinic/services', {
      method: 'GET',
    });
  });

  it('rejects list responses containing unexpected clinicId or extra fields', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      services: [{ ...validService, clinicId: '660e8400-e29b-41d4-a716-446655440000' }],
    });

    await expect(listServices(authenticatedRequest)).rejects.toThrow();
  });

  it('propagates API errors from the injected request function', async () => {
    const apiError = new ApiError(403, 'forbidden');
    const { request, authenticatedRequest } = createMockRequest();
    request.mockRejectedValue(apiError);

    await expect(listServices(authenticatedRequest)).rejects.toBe(apiError);
  });
});

describe('getServiceErrorMessage', () => {
  it('maps known service API error codes to safe messages', () => {
    expect(getServiceErrorMessage(new ApiError(403, 'forbidden'))).toBe(
      'You do not have permission to view clinic services.',
    );
    expect(getServiceErrorMessage(new ApiError(401, 'unauthorized'))).toBe(
      'Your session is no longer valid. Please sign in again.',
    );
    expect(getServiceErrorMessage(new ApiError(429, 'too_many_requests'))).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(getServiceErrorMessage(new ApiError(403, 'invalid_origin'))).toBe(
      'This request was blocked for security reasons. Please reload the page and try again.',
    );
    expect(getServiceErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );
    expect(getServiceErrorMessage(new ApiError(400, 'other_error'))).toBe(
      'Unable to load clinic services. Please try again.',
    );
  });

  it('preserves connection errors and falls back safely for unknown errors', () => {
    expect(
      getServiceErrorMessage(new Error('Unable to connect to the server. Please try again.')),
    ).toBe('Unable to connect to the server. Please try again.');
    expect(getServiceErrorMessage(new Error('secret stack'))).toBe(
      'Something went wrong. Please try again.',
    );
  });

  it('handles the actual network error thrown by apiRequest when fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    let thrownError: unknown;
    try {
      await listServices((path, options) => apiRequest(path, options));
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    expect(getServiceErrorMessage(thrownError)).toBe(
      'Unable to connect to the server. Please try again.',
    );
  });
});
