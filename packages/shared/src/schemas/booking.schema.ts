import { z } from 'zod';
import { emailSchema } from './auth.schema';
import { clinicSlugSchema, paymentModeSchema } from './clinic.schema';
import { publicHoldSchema } from './public-slots.schema';
import { visitTypeSchema } from './service.schema';

export const OTP_LENGTH = 6;
export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

const HEX_TOKEN_64_REGEX = /^[a-f0-9]{64}$/;
const OTP_CODE_REGEX = /^\d{6}$/;
const GUEST_PHONE_REGEX = /^[+\d][\d\s()-]{6,19}$/;

/**
 * Opaque hold-ownership token (32 random bytes as lowercase hex).
 * Stored hashed as `Appointment.holdTokenHash`; never trimmed or logged.
 */
export const holdTokenSchema = z
  .string()
  .length(64, 'Invalid hold token format.')
  .regex(HEX_TOKEN_64_REGEX, 'Invalid hold token format.');

/**
 * Opaque guest booking management token (32 random bytes as lowercase hex).
 * Stored hashed as `Appointment.manageTokenHash`; never trimmed or logged.
 */
export const manageTokenSchema = z
  .string()
  .length(64, 'Invalid booking management token format.')
  .regex(HEX_TOKEN_64_REGEX, 'Invalid booking management token format.');

export const otpCodeSchema = z
  .string()
  .length(OTP_LENGTH, 'Verification code must be 6 digits.')
  .regex(OTP_CODE_REGEX, 'Verification code must contain only digits.');

export const emailOtpPurposeSchema = z.enum(['booking_verify', 'video_recovery']);

export const guestPhoneSchema = z
  .string()
  .trim()
  .min(7, 'Please enter a valid phone number.')
  .max(20, 'Phone number must not exceed 20 characters.')
  .regex(GUEST_PHONE_REGEX, 'Please enter a valid phone number.')
  .refine((value) => value.replace(/\D/g, '').length >= 7, 'Please enter a valid phone number.');

export const guestPatientSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required.')
      .max(100, 'Name must not exceed 100 characters.'),
    email: emailSchema,
    phone: guestPhoneSchema,
  })
  .strict();

export const holdOwnershipSchema = z
  .object({
    holdToken: holdTokenSchema,
  })
  .strict();

/**
 * Future response contract for POST /public/holds once Batch 2 issues `holdToken`.
 */
export const publicHoldWithTokenResponseSchema = z
  .object({
    hold: publicHoldSchema,
    holdToken: holdTokenSchema,
  })
  .strict();

export const requestBookingOtpSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    holdId: z.string().uuid('Invalid hold ID.'),
    holdToken: holdTokenSchema,
    patient: guestPatientSchema,
  })
  .strict();

export const requestBookingOtpResponseSchema = z
  .object({
    message: z.literal('otp_sent'),
    expiresAt: z.string().datetime(),
  })
  .strict();

export const verifyBookingOtpSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    holdId: z.string().uuid('Invalid hold ID.'),
    holdToken: holdTokenSchema,
    email: emailSchema,
    code: otpCodeSchema,
  })
  .strict();

export const verifyBookingOtpResponseSchema = z
  .object({
    message: z.literal('otp_verified'),
    email: z.string().email(),
    verifiedAt: z.string().datetime(),
  })
  .strict();

export const confirmBookingSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    holdId: z.string().uuid('Invalid hold ID.'),
    holdToken: holdTokenSchema,
    patient: guestPatientSchema,
  })
  .strict();

export const bookingConfirmationSchema = z
  .object({
    appointmentId: z.string().uuid(),
    status: z.literal('confirmed'),
    branchId: z.string().uuid(),
    doctorId: z.string().uuid(),
    serviceId: z.string().uuid(),
    visitType: visitTypeSchema,
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    pricePaise: z.number().int().min(0),
    currency: z.literal('INR'),
    paymentMode: paymentModeSchema,
    paymentStatus: z.enum(['due_at_clinic', 'paid']),
    manageToken: manageTokenSchema,
  })
  .strict();

export const confirmBookingResponseSchema = z
  .object({
    booking: bookingConfirmationSchema,
  })
  .strict();

export type EmailOtpPurpose = z.infer<typeof emailOtpPurposeSchema>;
export type GuestPatientInput = z.infer<typeof guestPatientSchema>;
export type HoldOwnershipInput = z.infer<typeof holdOwnershipSchema>;
export type PublicHoldWithTokenResponse = z.infer<typeof publicHoldWithTokenResponseSchema>;
export type RequestBookingOtpInput = z.infer<typeof requestBookingOtpSchema>;
export type RequestBookingOtpResponse = z.infer<typeof requestBookingOtpResponseSchema>;
export type VerifyBookingOtpInput = z.infer<typeof verifyBookingOtpSchema>;
export type VerifyBookingOtpResponse = z.infer<typeof verifyBookingOtpResponseSchema>;
export type ConfirmBookingInput = z.infer<typeof confirmBookingSchema>;
export type BookingConfirmation = z.infer<typeof bookingConfirmationSchema>;
export type ConfirmBookingResponse = z.infer<typeof confirmBookingResponseSchema>;
