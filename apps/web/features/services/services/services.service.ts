import { serviceListResponseSchema, type ServiceListResponse } from '@clivora/shared';
import type { AuthenticatedRequest } from '../../branches/services/branches.service';
import { ApiError } from '../../../lib/api/api-error';

export type { AuthenticatedRequest };

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export async function listServices(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<ServiceListResponse> {
  const response = await request<unknown>('/clinic/services', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });

  return serviceListResponseSchema.parse(response);
}

export function getServiceErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'forbidden':
        return 'You do not have permission to view clinic services.';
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

        return 'Unable to load clinic services. Please try again.';
    }
  }

  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}
