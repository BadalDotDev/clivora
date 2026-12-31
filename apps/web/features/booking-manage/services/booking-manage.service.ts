import {
  cancelManagedBookingResponseSchema,
  cancelManagedBookingSchema,
  lookupManagedBookingResponseSchema,
  lookupManagedBookingSchema,
  rescheduleManagedBookingResponseSchema,
  rescheduleManagedBookingSchema,
  rescheduleSlotsRequestSchema,
  rescheduleSlotsResponseSchema,
  type CancelManagedBookingInput,
  type CancelManagedBookingResponse,
  type LookupManagedBookingInput,
  type LookupManagedBookingResponse,
  type RescheduleManagedBookingInput,
  type RescheduleManagedBookingResponse,
  type RescheduleSlotsRequest,
  type RescheduleSlotsResponse,
} from '@clivora/shared';
import { apiRequest } from '@/lib/api/client';

/**
 * Private guest appointment management API client.
 * Always passes `manageToken` in the JSON POST body and omits cookies/auth headers.
 */
export async function lookupManagedBooking(
  input: LookupManagedBookingInput,
  signal?: AbortSignal,
): Promise<LookupManagedBookingResponse> {
  const body = lookupManagedBookingSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/manage/lookup', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return lookupManagedBookingResponseSchema.parse(response);
}

export async function listManagedRescheduleSlots(
  input: RescheduleSlotsRequest,
  signal?: AbortSignal,
): Promise<RescheduleSlotsResponse> {
  const body = rescheduleSlotsRequestSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/manage/reschedule-slots', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return rescheduleSlotsResponseSchema.parse(response);
}

export async function rescheduleManagedBooking(
  input: RescheduleManagedBookingInput,
  signal?: AbortSignal,
): Promise<RescheduleManagedBookingResponse> {
  const body = rescheduleManagedBookingSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/manage/reschedule', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return rescheduleManagedBookingResponseSchema.parse(response);
}

export async function cancelManagedBooking(
  input: CancelManagedBookingInput,
  signal?: AbortSignal,
): Promise<CancelManagedBookingResponse> {
  const body = cancelManagedBookingSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/manage/cancel', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return cancelManagedBookingResponseSchema.parse(response);
}
