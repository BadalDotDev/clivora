import {
  availabilityListResponseSchema,
  confirmationRequiredErrorSchema,
  createClinicClosureSchema,
  createDoctorTimeOffSchema,
  doctorAssignedBranchesResponseSchema,
  doctorIdParamSchema,
  doctorTimeOffParamSchema,
  replaceAvailabilitySchema,
  timeOffCreatedResponseSchema,
  timeOffIdParamSchema,
  timeOffListResponseSchema,
  type AffectedAppointmentPreview,
  type AvailabilityListResponse,
  type CreateClinicClosureInput,
  type CreateDoctorTimeOffInput,
  type DoctorAssignedBranchesResponse,
  type ReplaceAvailabilityInput,
  type TimeOffCreatedResponse,
  type TimeOffListResponse,
} from '@clivora/shared';
import type { AuthenticatedRequest } from '../../branches/services/branches.service';
import { ApiError } from '../../../lib/api/api-error';

export type { AuthenticatedRequest };

export async function listDoctorAssignedBranches(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<DoctorAssignedBranchesResponse> {
  const res = await request<unknown>('/doctor/branches', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return doctorAssignedBranchesResponseSchema.parse(res);
}

export async function listDoctorAvailability(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<AvailabilityListResponse> {
  const res = await request<unknown>('/doctor/availability', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return availabilityListResponseSchema.parse(res);
}

export async function replaceDoctorAvailability(
  request: AuthenticatedRequest,
  input: ReplaceAvailabilityInput,
): Promise<AvailabilityListResponse> {
  const body = replaceAvailabilitySchema.parse(input);
  const res = await request<unknown>('/doctor/availability', { method: 'PUT', body });
  return availabilityListResponseSchema.parse(res);
}

export async function listDoctorTimeOff(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<TimeOffListResponse> {
  const res = await request<unknown>('/doctor/time-off', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return timeOffListResponseSchema.parse(res);
}

export async function createDoctorTimeOff(
  request: AuthenticatedRequest,
  input: CreateDoctorTimeOffInput,
): Promise<TimeOffCreatedResponse> {
  const body = createDoctorTimeOffSchema.parse(input);
  const res = await request<unknown>('/doctor/time-off', { method: 'POST', body });
  return timeOffCreatedResponseSchema.parse(res);
}

export async function deleteDoctorTimeOff(
  request: AuthenticatedRequest,
  timeOffId: string,
): Promise<void> {
  const { id } = timeOffIdParamSchema.parse({ id: timeOffId });
  await request<unknown>(`/doctor/time-off/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listClinicDoctorAvailability(
  request: AuthenticatedRequest,
  doctorId: string,
  signal?: AbortSignal,
): Promise<AvailabilityListResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const res = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}/availability`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return availabilityListResponseSchema.parse(res);
}

export async function replaceClinicDoctorAvailability(
  request: AuthenticatedRequest,
  doctorId: string,
  input: ReplaceAvailabilityInput,
): Promise<AvailabilityListResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const body = replaceAvailabilitySchema.parse(input);
  const res = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}/availability`, {
    method: 'PUT',
    body,
  });
  return availabilityListResponseSchema.parse(res);
}

export async function listClinicDoctorTimeOff(
  request: AuthenticatedRequest,
  doctorId: string,
  signal?: AbortSignal,
): Promise<TimeOffListResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const res = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}/time-off`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return timeOffListResponseSchema.parse(res);
}

export async function createClinicDoctorTimeOff(
  request: AuthenticatedRequest,
  doctorId: string,
  input: CreateDoctorTimeOffInput,
): Promise<TimeOffCreatedResponse> {
  const { id } = doctorIdParamSchema.parse({ id: doctorId });
  const body = createDoctorTimeOffSchema.parse(input);
  const res = await request<unknown>(`/clinic/doctors/${encodeURIComponent(id)}/time-off`, {
    method: 'POST',
    body,
  });
  return timeOffCreatedResponseSchema.parse(res);
}

export async function deleteClinicDoctorTimeOff(
  request: AuthenticatedRequest,
  doctorId: string,
  timeOffId: string,
): Promise<void> {
  const parsed = doctorTimeOffParamSchema.parse({ id: doctorId, timeOffId });
  await request<unknown>(
    `/clinic/doctors/${encodeURIComponent(parsed.id)}/time-off/${encodeURIComponent(parsed.timeOffId)}`,
    { method: 'DELETE' },
  );
}

export async function listClinicClosures(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<TimeOffListResponse> {
  const res = await request<unknown>('/clinic/closures', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return timeOffListResponseSchema.parse(res);
}

export async function createClinicClosure(
  request: AuthenticatedRequest,
  input: CreateClinicClosureInput,
): Promise<TimeOffCreatedResponse> {
  const body = createClinicClosureSchema.parse(input);
  const res = await request<unknown>('/clinic/closures', { method: 'POST', body });
  return timeOffCreatedResponseSchema.parse(res);
}

export async function deleteClinicClosure(
  request: AuthenticatedRequest,
  closureId: string,
): Promise<void> {
  const { id } = timeOffIdParamSchema.parse({ id: closureId });
  await request<unknown>(`/clinic/closures/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function extractAffectedAppointments(error: unknown): AffectedAppointmentPreview[] | null {
  if (!(error instanceof ApiError) || error.code !== 'confirmation_required') return null;
  const parsed = confirmationRequiredErrorSchema.safeParse(error.rawBody);
  return parsed.success ? parsed.data.affectedAppointments : null;
}
