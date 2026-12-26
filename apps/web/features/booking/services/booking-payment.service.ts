import {
  bookingPaymentOrderResponseSchema,
  createBookingPaymentOrderSchema,
  verifyBookingPaymentResponseSchema,
  verifyBookingPaymentSchema,
  type BookingPaymentOrderResponse,
  type CreateBookingPaymentOrderInput,
  type VerifyBookingPaymentInput,
  type VerifyBookingPaymentResponse,
} from '@clivora/shared';
import { apiRequest } from '../../../lib/api/client';

/**
 * Creates or reuses a Razorpay test-mode order for an OTP-verified hold.
 * Omits cookies/auth; amount, currency, and clinic context are derived server-side.
 */
export async function createBookingPaymentOrder(
  input: CreateBookingPaymentOrderInput,
  signal?: AbortSignal,
): Promise<BookingPaymentOrderResponse> {
  const body = createBookingPaymentOrderSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/payment/order', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return bookingPaymentOrderResponseSchema.parse(response);
}

/**
 * Submits Razorpay checkout identifiers for independent server-side verification.
 * First confirmation returns `manageToken`; repeats return `alreadyConfirmed: true` without it.
 */
export async function verifyBookingPayment(
  input: VerifyBookingPaymentInput,
  signal?: AbortSignal,
): Promise<VerifyBookingPaymentResponse> {
  const body = verifyBookingPaymentSchema.parse(input);
  const response = await apiRequest<unknown>('/public/bookings/payment/verify', {
    method: 'POST',
    body,
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  });

  return verifyBookingPaymentResponseSchema.parse(response);
}
