import {
  historyOtpRequestSchema,
  historyOtpVerifySchema,
  historyVerifyResponseSchema,
  lookupManagedBookingSchema,
  managedPostConsultationResponseSchema,
  submitFeedbackResponseSchema,
  submitFeedbackSchema,
  type HistoryOtpRequestInput,
  type HistoryOtpVerifyInput,
  type HistoryVerifyResponse,
  type LookupManagedBookingInput,
  type ManagedPostConsultationResponse,
  type SubmitFeedbackInput,
  type SubmitFeedbackResponse,
} from '@clivora/shared';
import { ApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/client';
import { apiBaseUrl } from '@/lib/config/env';

export async function getManagedPostConsultation(
  input: LookupManagedBookingInput,
  signal?: AbortSignal,
): Promise<ManagedPostConsultationResponse> {
  const body = lookupManagedBookingSchema.parse(input);
  const res = await apiRequest<unknown>('/public/bookings/manage/post-consultation', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });
  return managedPostConsultationResponseSchema.parse(res);
}

export async function downloadManagedPrescriptionPdf(
  input: LookupManagedBookingInput,
  bookingReference: string,
): Promise<void> {
  const body = lookupManagedBookingSchema.parse(input);
  const response = await fetch(`${apiBaseUrl}/public/bookings/manage/prescription/pdf`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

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

export async function submitManagedFeedback(
  input: SubmitFeedbackInput,
): Promise<SubmitFeedbackResponse> {
  const body = submitFeedbackSchema.parse(input);
  const res = await apiRequest<unknown>('/public/bookings/manage/feedback', {
    method: 'POST',
    body,
    credentials: 'omit',
  });
  return submitFeedbackResponseSchema.parse(res);
}

export async function requestPatientHistoryOtp(
  input: HistoryOtpRequestInput,
): Promise<{ accepted: true }> {
  const body = historyOtpRequestSchema.parse(input);
  return apiRequest<{ accepted: true }>('/public/bookings/history/request', {
    method: 'POST',
    body,
    credentials: 'omit',
  });
}

export async function verifyPatientHistoryOtp(
  input: HistoryOtpVerifyInput,
): Promise<HistoryVerifyResponse> {
  const body = historyOtpVerifySchema.parse(input);
  const res = await apiRequest<unknown>('/public/bookings/history/verify', {
    method: 'POST',
    body,
    credentials: 'omit',
  });
  return historyVerifyResponseSchema.parse(res);
}
