import {
  confirmBookingResponseSchema,
  confirmBookingSchema,
  createPublicHoldSchema,
  holdOwnershipSchema,
  publicClinicDetailResponseSchema,
  publicClinicListResponseSchema,
  publicClinicSlugParamSchema,
  publicHoldIdParamSchema,
  publicHoldWithTokenResponseSchema,
  publicSlotsQuerySchema,
  publicSlotsResponseSchema,
  releasePublicHoldResponseSchema,
  requestBookingOtpResponseSchema,
  requestBookingOtpSchema,
  verifyBookingOtpResponseSchema,
  verifyBookingOtpSchema,
  type ConfirmBookingInput,
  type ConfirmBookingResponse,
  type CreatePublicHoldInput,
  type HoldOwnershipInput,
  type PublicClinicDetailResponse,
  type PublicClinicListResponse,
  type PublicHoldWithTokenResponse,
  type PublicSlotsQuery,
  type PublicSlotsResponse,
  type ReleasePublicHoldResponse,
  type RequestBookingOtpInput,
  type RequestBookingOtpResponse,
  type VerifyBookingOtpInput,
  type VerifyBookingOtpResponse,
} from '@clivora/shared';
import { apiRequest } from '../../../lib/api/client';

/**
 * Public guest booking API client.
 * Every call omits cookies, Authorization headers, and auth refresh/retry logic.
 */
export async function listPublicClinics(
  signalOrQuery?: AbortSignal | { search?: string; city?: string },
  maybeSignal?: AbortSignal,
): Promise<PublicClinicListResponse> {
  const isSignal = signalOrQuery instanceof AbortSignal;
  const signal = isSignal ? signalOrQuery : maybeSignal;
  const query = isSignal ? undefined : signalOrQuery;
  const params = new URLSearchParams();
  if (query?.search?.trim()) params.set('search', query.search.trim());
  if (query?.city?.trim()) params.set('city', query.city.trim());
  const qs = params.toString();

  const response = await apiRequest<unknown>(`/public/clinics${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return publicClinicListResponseSchema.parse(response);
}

export async function getPublicClinicBySlug(
  slug: string,
  signal?: AbortSignal,
): Promise<PublicClinicDetailResponse> {
  const parsed = publicClinicSlugParamSchema.parse({ slug });
  const response = await apiRequest<unknown>(`/public/clinics/${encodeURIComponent(parsed.slug)}`, {
    method: 'GET',
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return publicClinicDetailResponseSchema.parse(response);
}

export async function listPublicSlots(
  query: PublicSlotsQuery,
  signal?: AbortSignal,
): Promise<PublicSlotsResponse> {
  const parsed = publicSlotsQuerySchema.parse(query);
  const params = new URLSearchParams({
    clinicSlug: parsed.clinicSlug,
    branchId: parsed.branchId,
    doctorId: parsed.doctorId,
  });

  if (parsed.serviceId) {
    params.set('serviceId', parsed.serviceId);
  }
  if (parsed.visitType) {
    params.set('visitType', parsed.visitType);
  }

  const response = await apiRequest<unknown>(`/public/slots?${params.toString()}`, {
    method: 'GET',
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return publicSlotsResponseSchema.parse(response);
}

export async function createPublicHold(
  input: CreatePublicHoldInput,
  signal?: AbortSignal,
): Promise<PublicHoldWithTokenResponse> {
  const body = createPublicHoldSchema.parse(input);
  const response = await apiRequest<unknown>('/public/holds', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return publicHoldWithTokenResponseSchema.parse(response);
}

export async function releasePublicHold(
  holdId: string,
  input: HoldOwnershipInput,
  signal?: AbortSignal,
): Promise<ReleasePublicHoldResponse> {
  const { holdId: validHoldId } = publicHoldIdParamSchema.parse({ holdId });
  const body = holdOwnershipSchema.parse(input);
  const response = await apiRequest<unknown>(
    `/public/holds/${encodeURIComponent(validHoldId)}/release`,
    {
      method: 'POST',
      body,
      credentials: 'omit',
      ...(signal ? { signal } : {}),
    },
  );

  return releasePublicHoldResponseSchema.parse(response);
}

export async function requestBookingOtp(
  input: RequestBookingOtpInput,
  signal?: AbortSignal,
): Promise<RequestBookingOtpResponse> {
  const body = requestBookingOtpSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/otp/request', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return requestBookingOtpResponseSchema.parse(response);
}

export async function verifyBookingOtp(
  input: VerifyBookingOtpInput,
  signal?: AbortSignal,
): Promise<VerifyBookingOtpResponse> {
  const body = verifyBookingOtpSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/otp/verify', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return verifyBookingOtpResponseSchema.parse(response);
}

export async function confirmPayAtClinicBooking(
  input: ConfirmBookingInput,
  signal?: AbortSignal,
): Promise<ConfirmBookingResponse> {
  const body = confirmBookingSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/confirm', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return confirmBookingResponseSchema.parse(response);
}
