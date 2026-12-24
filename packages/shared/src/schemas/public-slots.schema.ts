import { z } from 'zod';
import { clinicSlugSchema, paymentModeSchema } from './clinic.schema';
import { visitTypeSchema } from './service.schema';

export const HOLD_DURATION_MINUTES = 10;

/**
 * Query parameters for GET /public/slots.
 * Uses the approved public `clinicSlug` rather than an internal `clinicId`.
 */
export const publicSlotsQuerySchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    branchId: z.string().uuid('Invalid branch ID.'),
    doctorId: z.string().uuid('Invalid doctor ID.'),
    serviceId: z.string().uuid('Invalid service ID.').optional(),
    visitType: visitTypeSchema.optional(),
  })
  .strict()
  .refine((data) => !data.visitType || Boolean(data.serviceId), {
    message: 'serviceId is required when visitType is specified.',
    path: ['serviceId'],
  });

export const publicSlotSchema = z
  .object({
    branchId: z.string().uuid(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    localDate: z.string().min(10).max(10),
    localStartTime: z.string().min(5).max(5),
    localEndTime: z.string().min(5).max(5),
  })
  .strict();

export const publicSlotsResponseSchema = z
  .object({
    clinicTimezone: z.string().min(1),
    slotMinutes: z.number().int().positive(),
    bufferMinutes: z.number().int().min(0),
    slots: z.array(publicSlotSchema),
  })
  .strict();

/**
 * Request body for POST /public/holds.
 * Patient details, clinicId, price, paymentMode, and endsAt are intentionally excluded.
 */
export const createPublicHoldSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    branchId: z.string().uuid('Invalid branch ID.'),
    doctorId: z.string().uuid('Invalid doctor ID.'),
    serviceId: z.string().uuid('Invalid service ID.'),
    visitType: visitTypeSchema,
    startsAt: z.string().datetime({ message: 'startsAt must be a valid UTC ISO datetime.' }),
  })
  .strict();

export const publicHoldSchema = z
  .object({
    id: z.string().uuid(),
    doctorId: z.string().uuid(),
    branchId: z.string().uuid(),
    serviceId: z.string().uuid(),
    visitType: visitTypeSchema,
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    status: z.literal('held'),
    holdExpiresAt: z.string().datetime(),
    pricePaise: z.number().int().min(0),
    paymentMode: paymentModeSchema,
  })
  .strict();

export const publicHoldResponseSchema = z
  .object({
    hold: publicHoldSchema,
  })
  .strict();

export const publicHoldIdParamSchema = z
  .object({
    holdId: z.string().uuid('Invalid hold ID.'),
  })
  .strict();

export const releasePublicHoldResponseSchema = z
  .object({
    status: z.enum(['released', 'expired', 'already_released']),
  })
  .strict();

export type PublicSlotsQuery = z.infer<typeof publicSlotsQuerySchema>;
export type PublicSlotResponse = z.infer<typeof publicSlotSchema>;
export type PublicSlotsResponse = z.infer<typeof publicSlotsResponseSchema>;
export type CreatePublicHoldInput = z.infer<typeof createPublicHoldSchema>;
export type PublicHoldResponse = z.infer<typeof publicHoldSchema>;
export type PublicHoldDetailResponse = z.infer<typeof publicHoldResponseSchema>;
export type PublicHoldIdParam = z.infer<typeof publicHoldIdParamSchema>;
export type ReleasePublicHoldResponse = z.infer<typeof releasePublicHoldResponseSchema>;
