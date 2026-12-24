import {
  doctorBranchesResponseSchema,
  doctorIdParamSchema,
  doctorListResponseSchema,
  doctorResponseSchema,
  doctorServiceParamSchema,
  doctorServiceResponseSchema,
  doctorServicesResponseSchema,
  replaceDoctorBranchesSchema,
  updateDoctorSchema,
  upsertDoctorServiceSchema,
  type DoctorBranchesResponse,
  type DoctorDetailResponse,
  type DoctorListResponse,
  type DoctorServiceDetailResponse,
  type DoctorServicesResponse,
  type ReplaceDoctorBranchesInput,
  type UpdateDoctorInput,
  type UpsertDoctorServiceInput,
} from '@clivora/shared';
import type { AuthenticatedRequest } from '../../branches/services/branches.service';
import { ApiError } from '../../../lib/api/api-error';

export type { AuthenticatedRequest };

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export async function listDoctors(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<DoctorListResponse> {
  const response = await request<unknown>('/clinic/doctors', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });

  return doctorListResponseSchema.parse(response);
}

export async function updateDoctor(
  request: AuthenticatedRequest,
  doctorId: string,
  input: UpdateDoctorInput,
  signal?: AbortSignal,
): Promise<DoctorDetailResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const body = updateDoctorSchema.parse(input);
  const response = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
    ...(signal ? { signal } : {}),
  });

  return doctorResponseSchema.parse(response);
}

export async function listDoctorBranches(
  request: AuthenticatedRequest,
  doctorId: string,
  signal?: AbortSignal,
): Promise<DoctorBranchesResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const response = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}/branches`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });

  return doctorBranchesResponseSchema.parse(response);
}

export async function replaceDoctorBranches(
  request: AuthenticatedRequest,
  doctorId: string,
  input: ReplaceDoctorBranchesInput,
  signal?: AbortSignal,
): Promise<DoctorBranchesResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const body = replaceDoctorBranchesSchema.parse(input);
  const response = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}/branches`, {
    method: 'PUT',
    body,
    ...(signal ? { signal } : {}),
  });

  return doctorBranchesResponseSchema.parse(response);
}

export async function listDoctorServices(
  request: AuthenticatedRequest,
  doctorId: string,
  signal?: AbortSignal,
): Promise<DoctorServicesResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const response = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}/services`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });

  return doctorServicesResponseSchema.parse(response);
}

export async function upsertDoctorService(
  request: AuthenticatedRequest,
  doctorId: string,
  serviceId: string,
  input: UpsertDoctorServiceInput,
  signal?: AbortSignal,
): Promise<DoctorServiceDetailResponse> {
  const params = doctorServiceParamSchema.parse({ id: doctorId, serviceId });
  const body = upsertDoctorServiceSchema.parse(input);
  const response = await request<unknown>(
    `/clinic/doctors/${encodeURIComponent(params.id)}/services/${encodeURIComponent(params.serviceId)}`,
    {
      method: 'PUT',
      body,
      ...(signal ? { signal } : {}),
    },
  );

  return doctorServiceResponseSchema.parse(response);
}

export async function removeDoctorService(
  request: AuthenticatedRequest,
  doctorId: string,
  serviceId: string,
  signal?: AbortSignal,
): Promise<void> {
  const params = doctorServiceParamSchema.parse({ id: doctorId, serviceId });
  const response = await request<unknown>(
    `/clinic/doctors/${encodeURIComponent(params.id)}/services/${encodeURIComponent(params.serviceId)}`,
    {
      method: 'DELETE',
      ...(signal ? { signal } : {}),
    },
  );

  // `apiRequest` resolves `null` for empty 204 No Content bodies.
  if (response !== null && response !== undefined) {
    throw new Error('Unexpected response body received when removing service assignment.');
  }
}

export function getDoctorErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'doctor_not_found':
        return 'The selected doctor could not be found. Refresh the list and try again.';
      case 'branch_not_found':
        return 'One or more selected branches could not be found. Refresh and try again.';
      case 'service_not_found':
        return 'The selected service could not be found. Refresh and try again.';
      case 'doctor_service_not_found':
        return 'This service assignment could not be found. Refresh and try again.';
      case 'doctor_inactive':
        return 'Inactive doctors cannot receive new assignments or service updates. Reactivate the doctor first.';
      case 'branch_inactive':
        return 'Inactive branches cannot be newly assigned. Refresh the list and try again.';
      case 'service_inactive':
        return 'Inactive services cannot be newly assigned. Refresh the list and try again.';
      case 'service_visit_type_conflict':
        return 'One or more selected visit types are not supported by this service.';
      case 'validation_error': {
        const formError = error.details?._form?.[0];
        if (formError) {
          return formError;
        }

        return 'Please review the doctor details and try again.';
      }
      case 'forbidden':
        return 'You do not have permission to manage doctors.';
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
