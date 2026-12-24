import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest, type ApiRequestOptions } from '../../../lib/api/client';
import {
  getClinicSettings,
  getClinicSettingsErrorMessage,
  updateClinicSettings,
  type AuthenticatedRequest,
} from './clinic-settings.service';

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

const clinic = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic' as const,
  isDemo: true,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-23T12:00:00.000Z',
};

describe('clinic-settings.service', () => {
  it('fetches and validates clinic settings', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    const controller = new AbortController();
    request.mockResolvedValueOnce({ clinic });

    await expect(getClinicSettings(authenticatedRequest, controller.signal)).resolves.toEqual({
      clinic,
    });
    expect(request).toHaveBeenCalledWith('/clinic/settings', {
      method: 'GET',
      signal: controller.signal,
    });
  });

  it('omits signal when not supplied and rejects unexpected response fields', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    request.mockResolvedValueOnce({ clinic: { ...clinic, secret: 'nope' } });

    await expect(getClinicSettings(authenticatedRequest)).rejects.toThrow();
    expect(request).toHaveBeenCalledWith('/clinic/settings', { method: 'GET' });
  });

  it('validates and sends partial updates without slug or clinicId', async () => {
    const { request, authenticatedRequest } = createMockRequest();
    const updated = { ...clinic, name: 'Sunrise Care', cancellationHours: 12 };
    request.mockResolvedValueOnce({ clinic: updated });

    await expect(
      updateClinicSettings(authenticatedRequest, {
        name: '  Sunrise Care  ',
        cancellationHours: 12,
      }),
    ).resolves.toEqual({ clinic: updated });
    expect(request).toHaveBeenCalledWith('/clinic/settings', {
      method: 'PATCH',
      body: { name: 'Sunrise Care', cancellationHours: 12 },
    });

    await expect(
      updateClinicSettings(authenticatedRequest, {
        slug: 'other-slug',
      } as unknown as Parameters<typeof updateClinicSettings>[1]),
    ).rejects.toThrow();
  });

  it('maps API and network errors safely', async () => {
    expect(getClinicSettingsErrorMessage(new ApiError(404, 'clinic_not_found'))).toContain(
      'could not be found',
    );
    expect(
      getClinicSettingsErrorMessage(
        new ApiError(400, 'validation_error', { _form: ['At least one field must be provided.'] }),
      ),
    ).toBe('At least one field must be provided.');
    expect(getClinicSettingsErrorMessage(new ApiError(403, 'forbidden'))).toContain(
      'do not have permission',
    );
    expect(getClinicSettingsErrorMessage(new ApiError(503, 'internal_error'))).toBe(
      'The server is temporarily unavailable. Please try again in a moment.',
    );

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    let thrown: unknown;
    try {
      await apiRequest('/clinic/settings', { method: 'GET' });
    } catch (error) {
      thrown = error;
    }
    expect(getClinicSettingsErrorMessage(thrown)).toBe(
      'Unable to connect to the server. Please try again.',
    );
  });
});
