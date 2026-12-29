import {
  cancelClinicAppointmentSchema,
  clinicAppointmentActionResponseSchema,
  clinicAppointmentDetailResponseSchema,
  clinicAppointmentIdParamSchema,
  clinicAppointmentOverviewResponseSchema,
  clinicAppointmentsListResponseSchema,
  clinicAppointmentsQuerySchema,
  type CancelClinicAppointmentInput,
  type ClinicAppointmentActionResponse,
  type ClinicAppointmentDetailResponse,
  type ClinicAppointmentOverviewResponse,
  type ClinicAppointmentsListResponse,
  type ClinicAppointmentsQuery,
} from '@clivora/shared';
import type { AuthenticatedRequest } from '@/features/branches/services/branches.service';

function buildQueryString(query: Partial<ClinicAppointmentsQuery>): string {
  const parsed = clinicAppointmentsQuerySchema.parse(query);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export async function getAppointmentOverview(
  request: AuthenticatedRequest,
  signal?: AbortSignal,
): Promise<ClinicAppointmentOverviewResponse> {
  const data = await request<unknown>('/clinic/appointments/overview', {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return clinicAppointmentOverviewResponseSchema.parse(data);
}

export async function listClinicAppointments(
  request: AuthenticatedRequest,
  query: Partial<ClinicAppointmentsQuery>,
  signal?: AbortSignal,
): Promise<ClinicAppointmentsListResponse> {
  const qs = buildQueryString(query);
  const data = await request<unknown>(`/clinic/appointments${qs}`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return clinicAppointmentsListResponseSchema.parse(data);
}

export async function getClinicAppointmentDetail(
  request: AuthenticatedRequest,
  appointmentId: string,
  signal?: AbortSignal,
): Promise<ClinicAppointmentDetailResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/clinic/appointments/${encodeURIComponent(id)}`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return clinicAppointmentDetailResponseSchema.parse(data);
}

export async function cancelClinicAppointment(
  request: AuthenticatedRequest,
  appointmentId: string,
  input: CancelClinicAppointmentInput,
): Promise<ClinicAppointmentActionResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const body = cancelClinicAppointmentSchema.parse(input);
  const data = await request<unknown>(`/clinic/appointments/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body,
  });
  return clinicAppointmentActionResponseSchema.parse(data);
}

export async function completeClinicAppointment(
  request: AuthenticatedRequest,
  appointmentId: string,
): Promise<ClinicAppointmentActionResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/clinic/appointments/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
  });
  return clinicAppointmentActionResponseSchema.parse(data);
}

export async function markNoShowClinicAppointment(
  request: AuthenticatedRequest,
  appointmentId: string,
): Promise<ClinicAppointmentActionResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/clinic/appointments/${encodeURIComponent(id)}/no-show`, {
    method: 'POST',
  });
  return clinicAppointmentActionResponseSchema.parse(data);
}
