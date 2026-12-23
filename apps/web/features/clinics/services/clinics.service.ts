import {
  clinicIdParamSchema,
  clinicResponseSchema,
  clinicsListResponseSchema,
  type ClinicDetailResponse,
  type ClinicsListResponse,
  type CreateClinicInput,
  type UpdateClinicInput,
} from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import type { ApiRequestOptions } from '../../../lib/api/client';

/**
 * Function shape matching `useAuth().authenticatedRequest`.
 * Injected so clinic service calls remain decoupled from React and session storage.
 */
export type AuthenticatedRequest = <T>(
  path: string,
  options?: Omit<ApiRequestOptions, 'auth'>,
) => Promise<T>;

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export async function listClinics(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<ClinicsListResponse> {
  const response = await request<unknown>('/platform/clinics', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });

  return clinicsListResponseSchema.parse(response);
}

export async function createClinic(
  request: AuthenticatedRequest,
  input: CreateClinicInput,
  signal?: AbortSignal,
): Promise<ClinicDetailResponse> {
  const response = await request<unknown>('/platform/clinics', {
    method: 'POST',
    body: input,
    ...(signal ? { signal } : {}),
  });

  return clinicResponseSchema.parse(response);
}

export async function updateClinic(
  request: AuthenticatedRequest,
  clinicId: string,
  input: UpdateClinicInput,
  signal?: AbortSignal,
): Promise<ClinicDetailResponse> {
  const { id } = clinicIdParamSchema.parse({ id: clinicId });
  const response = await request<unknown>(`/platform/clinics/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
    ...(signal ? { signal } : {}),
  });

  return clinicResponseSchema.parse(response);
}

export function getClinicErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'clinic_slug_already_exists':
        return 'A clinic with this slug already exists. Choose a different slug.';
      case 'clinic_not_found':
        return 'The selected clinic could not be found. Refresh the list and try again.';
      case 'validation_error': {
        const formError = error.details?._form?.[0];
        if (formError) {
          return formError;
        }

        return 'Please review the clinic details and try again.';
      }
      case 'forbidden':
        return 'You do not have permission to manage clinics.';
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

        return 'Unable to complete the request. Please try again.';
    }
  }

  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}
