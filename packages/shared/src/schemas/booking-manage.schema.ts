import { z } from 'zod';
import { manageTokenSchema } from './booking.schema';
import { clinicSlugSchema, paymentModeSchema } from './clinic.schema';
import { visitTypeSchema } from './service.schema';

export const manageableAppointmentStatusSchema = z.enum([
  'confirmed',
  'cancelled',
  'completed',
  'no_show',
]);

export const appointmentPaymentStatusSchema = z.enum([
  'pending',
  'due_at_clinic',
  'paid',
  'refunded',
  'failed',
]);

/**
 * Request body for POST /public/bookings/manage/lookup.
 * Accepts the raw management token strictly in the JSON body (never URL/query params)
 * and resolves clinic context through the approved public `clinicSlug`.
 */
export const lookupManagedBookingSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    manageToken: manageTokenSchema,
  })
  .strict();

/**
 * Safe patient-facing appointment summary returned for private management lookup.
 * Excludes internal database UUIDs, patient PII, tokens, and token hashes.
 */
export const managedBookingDetailsSchema = z
  .object({
    bookingReference: z.string().regex(/^[A-F0-9]{8}$/, 'Invalid booking reference.'),
    status: manageableAppointmentStatusSchema,
    paymentStatus: appointmentPaymentStatusSchema,
    paymentMode: paymentModeSchema,
    pricePaise: z.number().int().min(0),
    currency: z.literal('INR'),
    visitType: visitTypeSchema,
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    clinic: z
      .object({
        name: z.string().min(1),
        slug: clinicSlugSchema,
        timezone: z.string().min(1),
        cancellationHours: z.number().int().min(0),
        isDemo: z.boolean(),
      })
      .strict(),
    branch: z
      .object({
        name: z.string().min(1),
        address: z.string().min(1),
        city: z.string().min(1),
        phone: z.string().nullable(),
      })
      .strict(),
    service: z
      .object({
        name: z.string().min(1),
        category: z.string().nullable(),
      })
      .strict(),
    doctor: z
      .object({
        name: z.string().nullable(),
        specialty: z.string().min(1),
        slotMinutes: z.number().int().positive(),
      })
      .strict(),
  })
  .strict();

export const lookupManagedBookingResponseSchema = z
  .object({
    appointment: managedBookingDetailsSchema,
  })
  .strict();

/**
 * Request body for POST /public/bookings/manage/cancel.
 * Accepts the raw management token strictly in the JSON body (never URL/query params).
 */
export const cancelManagedBookingSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    manageToken: manageTokenSchema,
    reason: z
      .string()
      .trim()
      .min(1, 'Reason must not be empty.')
      .max(300, 'Reason must not exceed 300 characters.')
      .optional(),
  })
  .strict();

/**
 * Response for POST /public/bookings/manage/cancel.
 * `refundRequired: true` indicates a paid online payment was flagged for refund review;
 * it never implies that a refund has already been executed.
 */
export const cancelManagedBookingResponseSchema = z
  .object({
    appointment: managedBookingDetailsSchema
      .extend({
        status: z.literal('cancelled'),
      })
      .strict(),
    refundRequired: z.boolean(),
  })
  .strict();

export type ManageableAppointmentStatus = z.infer<typeof manageableAppointmentStatusSchema>;
export type AppointmentPaymentStatus = z.infer<typeof appointmentPaymentStatusSchema>;
export type LookupManagedBookingInput = z.infer<typeof lookupManagedBookingSchema>;
export type CancelManagedBookingInput = z.infer<typeof cancelManagedBookingSchema>;
export type ManagedBookingDetails = z.infer<typeof managedBookingDetailsSchema>;
export type LookupManagedBookingResponse = z.infer<typeof lookupManagedBookingResponseSchema>;
export type CancelManagedBookingResponse = z.infer<typeof cancelManagedBookingResponseSchema>;
