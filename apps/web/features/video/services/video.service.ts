import {
  clinicAppointmentIdParamSchema,
  patientVideoAuthSchema,
  videoEndResponseSchema,
  videoJoinResponseSchema,
  videoRecoveryRequestResponseSchema,
  videoRecoveryRequestSchema,
  videoRecoveryVerifySchema,
  videoStatusResponseSchema,
  type PatientVideoAuthInput,
  type VideoEndResponse,
  type VideoJoinResponse,
  type VideoRecoveryRequestInput,
  type VideoRecoveryRequestResponse,
  type VideoRecoveryVerifyInput,
  type VideoStatusResponse,
} from '@clivora/shared';
import type { AuthenticatedRequest } from '@/features/branches/services/branches.service';
import { apiRequest } from '@/lib/api/client';

export async function getDoctorVideoStatus(
  request: AuthenticatedRequest,
  appointmentId: string,
  signal?: AbortSignal,
): Promise<VideoStatusResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/doctor/appointments/${encodeURIComponent(id)}/video`, {
    method: 'GET',
    ...(signal ? { signal } : {}),
  });
  return videoStatusResponseSchema.parse(data);
}

export async function joinDoctorVideo(
  request: AuthenticatedRequest,
  appointmentId: string,
): Promise<VideoJoinResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/doctor/appointments/${encodeURIComponent(id)}/video/join`, {
    method: 'POST',
  });
  return videoJoinResponseSchema.parse(data);
}

export async function endDoctorVideo(
  request: AuthenticatedRequest,
  appointmentId: string,
): Promise<VideoEndResponse> {
  const { id } = clinicAppointmentIdParamSchema.parse({ id: appointmentId });
  const data = await request<unknown>(`/doctor/appointments/${encodeURIComponent(id)}/video/end`, {
    method: 'POST',
  });
  return videoEndResponseSchema.parse(data);
}

export async function getPatientVideoStatus(
  input: PatientVideoAuthInput,
  signal?: AbortSignal,
): Promise<VideoStatusResponse> {
  const body = patientVideoAuthSchema.parse(input);
  const data = await apiRequest<unknown>('/public/bookings/video/status', {
    method: 'POST',
    credentials: 'omit',
    body,
    ...(signal ? { signal } : {}),
  });
  return videoStatusResponseSchema.parse(data);
}

export async function joinPatientVideo(input: PatientVideoAuthInput): Promise<VideoJoinResponse> {
  const body = patientVideoAuthSchema.parse(input);
  const data = await apiRequest<unknown>('/public/bookings/video/join', {
    method: 'POST',
    credentials: 'omit',
    body,
  });
  return videoJoinResponseSchema.parse(data);
}

export async function requestVideoRecovery(
  input: VideoRecoveryRequestInput,
): Promise<VideoRecoveryRequestResponse> {
  const body = videoRecoveryRequestSchema.parse(input);
  const data = await apiRequest<unknown>('/public/bookings/video/recovery/request', {
    method: 'POST',
    credentials: 'omit',
    body,
  });
  return videoRecoveryRequestResponseSchema.parse(data);
}

export async function verifyVideoRecovery(
  input: VideoRecoveryVerifyInput,
): Promise<VideoJoinResponse> {
  const body = videoRecoveryVerifySchema.parse(input);
  const data = await apiRequest<unknown>('/public/bookings/video/recovery/verify', {
    method: 'POST',
    credentials: 'omit',
    body,
  });
  return videoJoinResponseSchema.parse(data);
}
