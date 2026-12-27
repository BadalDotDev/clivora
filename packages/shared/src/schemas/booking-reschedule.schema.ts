import { z } from 'zod';
import { managedBookingDetailsSchema } from './booking-manage.schema';
import { manageTokenSchema } from './booking.schema';
import { clinicSlugSchema } from './clinic.schema';

/**
 * Request body for POST /public/bookings/manage/reschedule-slots.
 * Accepts the raw management token strictly in the JSON body (never URL/query params).
 */
export const rescheduleSlotsRequestSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    manageToken: manageTokenSchema,
  })
  .strict();

/**
 * Privacy-safe replacement slot option. Intentionally omits internal `branchId` UUID
 * because rescheduling keeps the appointment on the same doctor, branch, service, and visit type.
 */
export const rescheduleSlotSchema = z
  .object({
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    localDate: z.string().min(10).max(10),
    localStartTime: z.string().min(5).max(5),
    localEndTime: z.string().min(5).max(5),
  })
  .strict();

export const rescheduleSlotsResponseSchema = z
  .object({
    clinicTimezone: z.string().min(1),
    slotMinutes: z.number().int().positive(),
    bufferMinutes: z.number().int().min(0),
    slots: z.array(rescheduleSlotSchema),
  })
  .strict();

/**
 * Request body for POST /public/bookings/manage/reschedule.
 * `expectedStartsAt` prevents stale-tab overwrites when competing updates occur.
 */
export const rescheduleManagedBookingSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    manageToken: manageTokenSchema,
    expectedStartsAt: z
      .string()
      .datetime({ message: 'expectedStartsAt must be a valid UTC ISO datetime.' }),
    newStartsAt: z.string().datetime({ message: 'newStartsAt must be a valid UTC ISO datetime.' }),
  })
  .strict();

export const rescheduleManagedBookingResponseSchema = z
  .object({
    appointment: managedBookingDetailsSchema
      .extend({
        status: z.literal('confirmed'),
      })
      .strict(),
    rescheduled: z.boolean(),
  })
  .strict();

export type RescheduleSlotsRequest = z.infer<typeof rescheduleSlotsRequestSchema>;
export type RescheduleSlot = z.infer<typeof rescheduleSlotSchema>;
export type RescheduleSlotsResponse = z.infer<typeof rescheduleSlotsResponseSchema>;
export type RescheduleManagedBookingInput = z.infer<typeof rescheduleManagedBookingSchema>;
export type RescheduleManagedBookingResponse = z.infer<
  typeof rescheduleManagedBookingResponseSchema
>;
