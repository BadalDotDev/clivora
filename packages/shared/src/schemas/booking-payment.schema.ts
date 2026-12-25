import { z } from 'zod';
import {
  bookingConfirmationSchema,
  guestPatientSchema,
  holdTokenSchema,
  manageTokenSchema,
} from './booking.schema';
import { clinicSlugSchema } from './clinic.schema';

export const MIN_ONLINE_PAYMENT_PAISE = 100;
export const MIN_PAYMENT_HOLD_REMAINING_SECONDS = 90;

const RAZORPAY_TEST_KEY_ID_REGEX = /^rzp_test_[A-Za-z0-9]+$/;
const RAZORPAY_SIGNATURE_HEX_REGEX = /^[a-f0-9]{64}$/;

/**
 * Public Razorpay test-mode key ID.
 * Trims surrounding whitespace and requires the `rzp_test_` prefix.
 */
export const razorpayTestKeyIdSchema = z
  .string()
  .trim()
  .regex(RAZORPAY_TEST_KEY_ID_REGEX, 'Razorpay key ID must be a valid test-mode key.');

/**
 * Request body for creating a Razorpay test-mode order for an OTP-verified hold.
 * Amount, currency, clinicId, and paymentStatus are intentionally excluded and derived server-side.
 */
export const createBookingPaymentOrderSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    holdId: z.string().uuid('Invalid hold ID.'),
    holdToken: holdTokenSchema,
    patient: guestPatientSchema,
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
    amountPaise: z.number().int().min(MIN_ONLINE_PAYMENT_PAISE),
    currency: z.literal('INR'),
    keyId: razorpayTestKeyIdSchema,
  })
  .strict();

/**
 * Request body for server-side verification of a completed Razorpay test payment.
 * Client-supplied amount, currency, clinicId, and payment status are rejected.
 */
export const verifyBookingPaymentSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    holdId: z.string().uuid('Invalid hold ID.'),
    holdToken: holdTokenSchema,
    razorpayOrderId: z.string().trim().min(1, 'Order ID is required.').max(128),
    razorpayPaymentId: z.string().trim().min(1, 'Payment ID is required.').max(128),
    razorpaySignature: z
      .string()
      .length(64, 'Invalid payment signature format.')
      .regex(RAZORPAY_SIGNATURE_HEX_REGEX, 'Invalid payment signature format.'),
  })
  .strict();

/**
 * Verified online booking summary returned after checkout verification.
 * Narrowed to `online_test` + `paid`; omits `manageToken` when `alreadyConfirmed` is true
 * so plaintext management tokens are never recovered from hashes.
 */
export const verifiedBookingSchema = bookingConfirmationSchema
  .omit({ manageToken: true, paymentMode: true, paymentStatus: true })
  .extend({
    paymentMode: z.literal('online_test'),
    paymentStatus: z.literal('paid'),
    manageToken: manageTokenSchema.optional(),
  })
  .strict();

export const verifyBookingPaymentResponseSchema = z
  .object({
    booking: verifiedBookingSchema,
    alreadyConfirmed: z.boolean(),
  })
  .strict()
  .refine(
    (data) =>
      data.alreadyConfirmed
        ? data.booking.manageToken === undefined
        : data.booking.manageToken !== undefined,
    {
      message: 'manageToken must be present only on initial confirmation.',
      path: ['booking', 'manageToken'],
    },
  );

/**
 * Minimal Razorpay webhook payload schema.
 * Intentionally non-strict so unrelated provider metadata is stripped safely.
 * `order_id` may be null or omitted for non-order dashboard events; Batch 4C
 * acknowledges and ignores those events with HTTP 200.
 */
export const razorpayWebhookPaymentEntitySchema = z.object({
  id: z.string().min(1).max(128),
  order_id: z.string().min(1).max(128).nullable().optional(),
  amount: z.number().int().min(0),
  currency: z.string().min(1).max(8),
  status: z.string().min(1).max(64),
  error_code: z.string().max(128).nullable().optional(),
  error_description: z.string().max(300).nullable().optional(),
});

export const razorpayWebhookPayloadSchema = z.object({
  event: z.string().min(1).max(128),
  payload: z.object({
    payment: z
      .object({
        entity: razorpayWebhookPaymentEntitySchema,
      })
      .optional(),
  }),
});

export type CreateBookingPaymentOrderInput = z.infer<typeof createBookingPaymentOrderSchema>;
export type BookingPaymentOrderResponse = z.infer<typeof bookingPaymentOrderResponseSchema>;
export type VerifyBookingPaymentInput = z.infer<typeof verifyBookingPaymentSchema>;
export type VerifiedBooking = z.infer<typeof verifiedBookingSchema>;
export type VerifyBookingPaymentResponse = z.infer<typeof verifyBookingPaymentResponseSchema>;
export type RazorpayWebhookPaymentEntity = z.infer<typeof razorpayWebhookPaymentEntitySchema>;
export type RazorpayWebhookPayload = z.infer<typeof razorpayWebhookPayloadSchema>;
