import { z } from 'zod';
import { bookingConfirmationSchema, holdTokenSchema } from './booking.schema';

const RAZORPAY_TEST_KEY_ID_REGEX = /^rzp_test_[A-Za-z0-9]+$/;

/**
 * Public Razorpay test-mode key ID.
 * Trims surrounding whitespace and requires the `rzp_test_` prefix.
 */
export const razorpayTestKeyIdSchema = z
  .string()
  .trim()
  .regex(RAZORPAY_TEST_KEY_ID_REGEX, 'Razorpay key ID must be a valid test-mode key.');

/**
 * Request body for creating a payment order against a verified held appointment.
 * Amount, currency, and clinicId are intentionally excluded and derived server-side.
 */
export const createBookingPaymentOrderSchema = z
  .object({
    holdId: z.string().uuid('Invalid hold ID.'),
    holdToken: holdTokenSchema,
  })
  .strict();

/**
 * Safe public payment order payload returned to initiate Razorpay test checkout.
 * Never includes private secrets or internal database IDs.
 */
export const bookingPaymentOrderResponseSchema = z
  .object({
    orderId: z.string().min(1).max(128),
    provider: z.literal('razorpay'),
    amountPaise: z.number().int().min(0),
    currency: z.literal('INR'),
    keyId: razorpayTestKeyIdSchema,
  })
  .strict();

/**
 * Request body for server-side verification of a completed test payment.
 */
export const verifyBookingPaymentSchema = z
  .object({
    holdId: z.string().uuid('Invalid hold ID.'),
    holdToken: holdTokenSchema,
    razorpayOrderId: z.string().trim().min(1, 'Order ID is required.').max(128),
    razorpayPaymentId: z.string().trim().min(1, 'Payment ID is required.').max(128),
    razorpaySignature: z.string().trim().min(1, 'Payment signature is required.').max(256),
  })
  .strict();

export const verifyBookingPaymentResponseSchema = z
  .object({
    booking: bookingConfirmationSchema,
  })
  .strict();

export type CreateBookingPaymentOrderInput = z.infer<typeof createBookingPaymentOrderSchema>;
export type BookingPaymentOrderResponse = z.infer<typeof bookingPaymentOrderResponseSchema>;
export type VerifyBookingPaymentInput = z.infer<typeof verifyBookingPaymentSchema>;
export type VerifyBookingPaymentResponse = z.infer<typeof verifyBookingPaymentResponseSchema>;
