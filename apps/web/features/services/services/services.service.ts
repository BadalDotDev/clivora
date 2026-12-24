import {
  createServiceSchema,
  serviceIdParamSchema,
  serviceListResponseSchema,
  serviceResponseSchema,
  updateServiceSchema,
  type CreateServiceInput,
  type ServiceDetailResponse,
  type ServiceListResponse,
  type UpdateServiceInput,
} from '@clivora/shared';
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

export async function createService(
  request: AuthenticatedRequest,
  input: CreateServiceInput,
  signal?: AbortSignal,
): Promise<ServiceDetailResponse> {
  const body = createServiceSchema.parse(input);
  const response = await request<unknown>('/clinic/services', {
    method: 'POST',
    body,
    ...(signal ? { signal } : {}),
  });

  return serviceResponseSchema.parse(response);
}

export async function updateService(
  request: AuthenticatedRequest,
  serviceId: string,
  input: UpdateServiceInput,
  signal?: AbortSignal,
): Promise<ServiceDetailResponse> {
  const { id } = serviceIdParamSchema.parse({ id: serviceId });
  const body = updateServiceSchema.parse(input);
  const response = await request<unknown>(`/clinic/services/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
    ...(signal ? { signal } : {}),
  });

  return serviceResponseSchema.parse(response);
}

export function getServiceErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'service_not_found':
        return 'The selected service could not be found. Refresh the list and try again.';
      case 'service_visit_type_conflict':
        return 'Cannot remove visit types that are currently used by assigned doctors. Update those doctor assignments first.';
      case 'validation_error': {
        const formError = error.details?._form?.[0];
        if (formError) {
          return formError;
        }

        return 'Please review the service details and try again.';
      }
      case 'forbidden':
        return 'You do not have permission to manage clinic services.';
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

        return 'Unable to complete the service request. Please try again.';
    }
  }

  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}
