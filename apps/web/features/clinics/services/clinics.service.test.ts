import type { ClinicResponse } from '@clivora/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import type { ApiRequestOptions } from '../../../lib/api/client';
import {
  createClinic,
  getClinicErrorMessage,
  listClinics,
  updateClinic,
  type AuthenticatedRequest,
} from './clinics.service';

type MockRequestFn = (path: string, options?: Omit<ApiRequestOptions, 'auth'>) => Promise<unknown>;

function createMockRequest() {
  const request = vi.fn<MockRequestFn>();

  return {
    request,
    // Confine the generic-to-concrete mock bridge to this single test helper.
    authenticatedRequest: request as unknown as AuthenticatedRequest,
  };
}

const validClinic: ClinicResponse = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: false,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
};

describe('clinics.service', () => {
  it('lists clinics through the injected authenticated request and validates the response', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinics: [validClinic],
    });
    const controller = new AbortController();

    const result = await listClinics(authenticatedRequest, controller.signal);

    expect(result).toEqual({ clinics: [validClinic] });
    expect(request).toHaveBeenCalledWith('/platform/clinics', {
      method: 'GET',
      signal: controller.signal,
    });
  });

  it('omits signal when listing clinics without an AbortSignal', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinics: [],
    });

    const result = await listClinics(authenticatedRequest);

    expect(result).toEqual({ clinics: [] });
    expect(request).toHaveBeenCalledWith('/platform/clinics', {
      method: 'GET',
    });
  });

  it('rejects malformed list responses', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinics: [{ ...validClinic, paymentMode: 'cash' }],
    });

    await expect(listClinics(authenticatedRequest)).rejects.toThrow();
  });

  it('rejects list responses with unexpected extra properties', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinics: [{ ...validClinic, internalNote: 'unexpected' }],
    });

    await expect(listClinics(authenticatedRequest)).rejects.toThrow();
  });

  it('creates a clinic and validates the response', async () => {
    const input = {
      name: 'Sunrise Health Clinic',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      minNoticeHours: 2,
      paymentMode: 'pay_at_clinic' as const,
    };
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinic: validClinic,
    });
    const controller = new AbortController();

    const result = await createClinic(authenticatedRequest, input, controller.signal);

    expect(result).toEqual({ clinic: validClinic });
    expect(request).toHaveBeenCalledWith('/platform/clinics', {
      method: 'POST',
      body: input,
      signal: controller.signal,
    });
  });

  it('rejects malformed create responses', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinic: { ...validClinic, id: 'not-a-uuid' },
    });

    await expect(
      createClinic(authenticatedRequest, {
        name: 'Sunrise Health Clinic',
        slug: 'sunrise-health',
      }),
    ).rejects.toThrow();
  });

  it('updates a clinic and validates the response', async () => {
    const updatedClinic: ClinicResponse = {
      ...validClinic,
      name: 'Sunrise Care',
      paymentMode: 'online_test',
      updatedAt: '2026-12-21T12:00:00.000Z',
    };
    const input = {
      name: 'Sunrise Care',
      paymentMode: 'online_test' as const,
    };
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinic: updatedClinic,
    });
    const controller = new AbortController();

    const result = await updateClinic(
      authenticatedRequest,
      validClinic.id,
      input,
      controller.signal,
    );

    expect(result).toEqual({ clinic: updatedClinic });
    expect(request).toHaveBeenCalledWith(`/platform/clinics/${validClinic.id}`, {
      method: 'PATCH',
      body: input,
      signal: controller.signal,
    });
  });

  it('rejects invalid clinic IDs before sending a PATCH request', async () => {
    const { request, authenticatedRequest } = createMockRequest();

    await expect(
      updateClinic(authenticatedRequest, 'not-a-uuid', { name: 'Sunrise Care' }),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects malformed update responses', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValue({
      clinic: { ...validClinic, cancellationHours: -1 },
    });

    await expect(
      updateClinic(authenticatedRequest, validClinic.id, { cancellationHours: 12 }),
    ).rejects.toThrow();
  });

  it('propagates API errors from the injected request function', async () => {
    const apiError = new ApiError(409, 'clinic_slug_already_exists');
    const { request, authenticatedRequest } = createMockRequest();
    request.mockRejectedValue(apiError);

    await expect(
      createClinic(authenticatedRequest, {
        name: 'Sunrise Health Clinic',
        slug: 'sunrise-health',
      }),
    ).rejects.toBe(apiError);
  });
});

describe('getClinicErrorMessage', () => {
  it('maps known clinic API error codes to user-friendly messages', () => {
    expect(getClinicErrorMessage(new ApiError(409, 'clinic_slug_already_exists'))).toBe(
      'A clinic with this slug already exists. Choose a different slug.',
    );
    expect(getClinicErrorMessage(new ApiError(404, 'clinic_not_found'))).toBe(
      'The selected clinic could not be found. Refresh the list and try again.',
    );
    expect(getClinicErrorMessage(new ApiError(400, 'validation_error'))).toBe(
      'Please review the clinic details and try again.',
    );
    expect(
      getClinicErrorMessage(
        new ApiError(400, 'validation_error', {
          _form: ['At least one field must be provided.'],
        }),
      ),
    ).toBe('At least one field must be provided.');
    expect(getClinicErrorMessage(new ApiError(403, 'forbidden'))).toBe(
      'You do not have permission to manage clinics.',
    );
    expect(getClinicErrorMessage(new ApiError(401, 'unauthorized'))).toBe(
      'Your session is no longer valid. Please sign in again.',
    );
    expect(getClinicErrorMessage(new ApiError(429, 'too_many_requests'))).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(getClinicErrorMessage(new ApiError(403, 'invalid_origin'))).toBe(
      'This request was blocked for security reasons. Please reload the page and try again.',
    );
    expect(getClinicErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );
    expect(getClinicErrorMessage(new ApiError(400, 'other_error'))).toBe(
      'Unable to complete the request. Please try again.',
    );
  });

  it('preserves connection errors and falls back safely for unknown errors', () => {
    expect(
      getClinicErrorMessage(new Error('Unable to connect to the server. Please try again.')),
    ).toBe('Unable to connect to the server. Please try again.');
    expect(getClinicErrorMessage(new Error('secret internal stack'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
