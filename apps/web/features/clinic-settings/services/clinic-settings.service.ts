import {
  clinicResponseSchema,
  updateClinicSettingsSchema,
  type ClinicDetailResponse,
  type UpdateClinicSettingsInput,
} from '@clivora/shared';
import type { AuthenticatedRequest } from '../../branches/services/branches.service';
import { ApiError } from '../../../lib/api/api-error';

export type { AuthenticatedRequest };

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export async function getClinicSettings(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<ClinicDetailResponse> {
  const response = await request<unknown>('/clinic/settings', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });

  return clinicResponseSchema.parse(response);
}

export async function updateClinicSettings(
  request: AuthenticatedRequest,
  input: UpdateClinicSettingsInput,
  signal?: AbortSignal,
): Promise<ClinicDetailResponse> {
  const body = updateClinicSettingsSchema.parse(input);
  const response = await request<unknown>('/clinic/settings', {
    method: 'PATCH',
    body,
    ...(signal ? { signal } : {}),
  });

  return clinicResponseSchema.parse(response);
}

export function getClinicSettingsErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'clinic_not_found':
        return 'Your clinic record could not be found. Please sign in again or contact the platform administrator.';
      case 'validation_error':
        return error.details?._form?.[0] ?? 'Please review the clinic settings and try again.';
      case 'forbidden':
        return 'You do not have permission to manage clinic settings.';
      case 'unauthorized':
        return 'Your session is no longer valid. Please sign in again.';
      case 'too_many_requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'invalid_origin':
        return 'This request was blocked for security reasons. Please reload the page and try again.';
      default:
        if (error.status >= 500) {
          return 'The server is temporarily unavailable. Please try again in a moment.';
        }

        return 'Unable to complete the settings request. Please try again.';
    }
  }

  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}
