import {
  clinicAppointmentActionResponseSchema,
  clinicAppointmentDetailResponseSchema,
  clinicAppointmentIdParamSchema,
  clinicAppointmentsListResponseSchema,
  doctorAppointmentOverviewResponseSchema,
  doctorAppointmentsQuerySchema,
  doctorClosuresResponseSchema,
  type ClinicAppointmentActionResponse,
  type ClinicAppointmentDetailResponse,
  type ClinicAppointmentsListResponse,
  type DoctorAppointmentOverviewResponse,
  type DoctorAppointmentsQuery,
  type DoctorClosuresResponse,
} from '@clivora/shared';
import type { AuthenticatedRequest } from '@/features/branches/services/branches.service';

function buildQueryString(query: Partial<DoctorAppointmentsQuery>): string {
  const parsed = doctorAppointmentsQuerySchema.parse(query);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export async function getDoctorAppointmentOverview(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<DoctorAppointmentOverviewResponse> {
  const data = await request<unknown>('/doctor/appointments/overview', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return doctorAppointmentOverviewResponseSchema.parse(data);
}

export async function listDoctorAppointments(
  request: AuthenticatedRequest,
  query: Partial<DoctorAppointmentsQuery>,
  signal?: AbortSignal,
): Promise<ClinicAppointmentsListResponse> {
  const qs = buildQueryString(query);
  const data = await request<unknown>(`/doctor/appointments${qs}`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return clinicAppointmentsListResponseSchema.parse(data);
}

export async function getDoctorAppointmentDetail(
  request: AuthenticatedRequest,
  appointmentId: string,
  signal?: AbortSignal,
): Promise<ClinicAppointmentDetailResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/doctor/appointments/${encodeURIComponent(id)}`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return clinicAppointmentDetailResponseSchema.parse(data);
}

export async function completeDoctorAppointment(
  request: AuthenticatedRequest,
  appointmentId: string,
): Promise<ClinicAppointmentActionResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/doctor/appointments/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
  });
  return clinicAppointmentActionResponseSchema.parse(data);
}

export async function markNoShowDoctorAppointment(
  request: AuthenticatedRequest,
  appointmentId: string,
): Promise<ClinicAppointmentActionResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/doctor/appointments/${encodeURIComponent(id)}/no-show`, {
    method: 'POST',
  });
  return clinicAppointmentActionResponseSchema.parse(data);
}

export async function listDoctorClosures(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<DoctorClosuresResponse> {
  const data = await request<unknown>('/doctor/closures', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return doctorClosuresResponseSchema.parse(data);
}
