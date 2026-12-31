import {
  doctorPostConsultationResponseSchema,
  upsertConsultationNoteSchema,
  upsertPrescriptionSchema,
  type DoctorPostConsultationResponse,
  type UpsertConsultationNoteInput,
  type UpsertPrescriptionInput,
} from '@clivora/shared';
import { sessionStore } from '@/features/auth/lib/session-store';
import type { AuthenticatedRequest } from '@/features/branches/services/branches.service';
import { ApiError } from '@/lib/api/api-error';
import { apiBaseUrl } from '@/lib/config/env';

export async function getDoctorPostConsultation(
  request: AuthenticatedRequest,
  appointmentId: string,
  signal?: AbortSignal,
): Promise<DoctorPostConsultationResponse> {
  const data = await request<unknown>(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/post-consultation`,
    { method: 'GET', ...(signal ? { signal } : {}) },
  );
  return doctorPostConsultationResponseSchema.parse(data);
}

export async function upsertDoctorConsultationNote(
  request: AuthenticatedRequest,
  appointmentId: string,
  input: UpsertConsultationNoteInput,
): Promise<DoctorPostConsultationResponse> {
  const body = upsertConsultationNoteSchema.parse(input);
  const data = await request<unknown>(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/note`,
    { method: 'PUT', body },
  );
  return doctorPostConsultationResponseSchema.parse(data);
}

export async function upsertDoctorPrescription(
  request: AuthenticatedRequest,
  appointmentId: string,
  input: UpsertPrescriptionInput,
): Promise<DoctorPostConsultationResponse> {
  const body = upsertPrescriptionSchema.parse(input);
  const data = await request<unknown>(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/prescription`,
    { method: 'PUT', body },
  );
  return doctorPostConsultationResponseSchema.parse(data);
}

export async function publishDoctorPrescription(
  request: AuthenticatedRequest,
  appointmentId: string,
): Promise<DoctorPostConsultationResponse> {
  const data = await request<unknown>(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/prescription/publish`,
    { method: 'POST' },
  );
  return doctorPostConsultationResponseSchema.parse(data);
}

export async function downloadDoctorPrescriptionPdf(
  appointmentId: string,
  bookingReference: string,
): Promise<void> {
  const url = `${apiBaseUrl}/doctor/appointments/${encodeURIComponent(appointmentId)}/prescription/pdf`;
  const fetchWithToken = async (token: string | null) =>
    fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });

  let response = await fetchWithToken(sessionStore.getAccessToken());
  if (response.status === 401) {
    const refreshed = await sessionStore.refreshAccessToken();
    if (refreshed.status === 'refreshed') {
      response = await fetchWithToken(refreshed.accessToken);
    }
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(response.status, payload?.error ?? 'pdf_download_failed');
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `clivora-prescription-${bookingReference.toLowerCase()}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
