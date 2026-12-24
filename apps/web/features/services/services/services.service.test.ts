import type { ServiceResponse } from '@clivora/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest, type ApiRequestOptions } from '../../../lib/api/client';
import {
  createService,
  getServiceErrorMessage,
  listServices,
  updateService,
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
    authenticatedRequest: request as unknown as AuthenticatedRequest,
  };
}

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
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
  it('lists services with optional AbortSignal and rejects unexpected clinicId', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    const controller = new AbortController();
    request.mockResolvedValueOnce({ services: [validService] });

    await expect(listServices(authenticatedRequest, controller.signal)).resolves.toEqual({
      services: [validService],
    });
    expect(request).toHaveBeenCalledWith('/clinic/services', {
      method: 'GET',
      signal: controller.signal,
    });

    request.mockResolvedValueOnce({ services: [] });
    await listServices(authenticatedRequest);
    expect(request).toHaveBeenLastCalledWith('/clinic/services', { method: 'GET' });

    request.mockResolvedValueOnce({ services: [{ ...validService, clinicId }] });
    await expect(listServices(authenticatedRequest)).rejects.toThrow();
  });

  it('creates and updates services strictly without sending clinicId', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({ service: validService });

    await expect(
      createService(authenticatedRequest, {
        name: '  General Consultation  ',
        allowedVisitTypes: ['in_clinic'],
      }),
    ).resolves.toEqual({ service: validService });
    expect(request).toHaveBeenCalledWith('/clinic/services', {
      method: 'POST',
      body: { name: 'General Consultation', allowedVisitTypes: ['in_clinic'] },
    });

    request.mockResolvedValueOnce({ service: { ...validService, category: null } });
    await updateService(authenticatedRequest, validService.id, { category: null });
    expect(request).toHaveBeenLastCalledWith(`/clinic/services/${validService.id}`, {
      method: 'PATCH',
      body: { category: null },
    });

    await expect(
      updateService(authenticatedRequest, 'bad-id', { isActive: false }),
    ).rejects.toThrow();
    await expect(updateService(authenticatedRequest, validService.id, {})).rejects.toThrow();
    await expect(
      createService(authenticatedRequest, {
        name: 'Test',
        allowedVisitTypes: ['in_clinic'],
        clinicId,
      } as unknown as Parameters<typeof createService>[1]),
    ).rejects.toThrow();
  });
});

describe('getServiceErrorMessage', () => {
  it('maps known service API error codes including visit-type conflicts', () => {
    expect(getServiceErrorMessage(new ApiError(404, 'service_not_found'))).toBe(
      'The selected service could not be found. Refresh the list and try again.',
    );
    expect(getServiceErrorMessage(new ApiError(409, 'service_visit_type_conflict'))).toBe(
      'Cannot remove visit types that are currently used by assigned doctors. Update those doctor assignments first.',
    );
    expect(
      getServiceErrorMessage(
        new ApiError(400, 'validation_error', { _form: ['At least one field must be provided.'] }),
      ),
    ).toBe('At least one field must be provided.');
    expect(getServiceErrorMessage(new ApiError(403, 'forbidden'))).toBe(
      'You do not have permission to manage clinic services.',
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
      'Unable to complete the service request. Please try again.',
    );
  });

  it('handles actual network errors thrown by apiRequest', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    let thrownError: unknown;
    try {
      await listServices((path, options) => apiRequest(path, options));
    } catch (error) {
      thrownError = error;
    }

    expect(getServiceErrorMessage(thrownError)).toBe(
      'Unable to connect to the server. Please try again.',
    );
  });
});
