import { z } from 'zod';
import { isValidLocalDate } from '../scheduling/timezone';

/**
 * Clinic-local calendar date string (`YYYY-MM-DD`).
 */
export const localDateSchema = z
  .string()
  .trim()
  .refine(isValidLocalDate, 'Date must be a valid YYYY-MM-DD calendar date.');

const timeOffReasonSchema = z
  .string()
  .trim()
  .min(1, 'Reason must not be empty.')
  .max(300, 'Reason must not exceed 300 characters.')
  .nullable()
  .optional();

export const timeOffIdParamSchema = z
  .object({
    id: z.string().uuid('Invalid time-off ID.'),
  })
  .strict();

export const doctorTimeOffParamSchema = z
  .object({
    id: z.string().uuid('Invalid doctor ID.'),
    timeOffId: z.string().uuid('Invalid time-off ID.'),
  })
  .strict();

/**
 * Request body for creating doctor leave.
 * Clinic and doctor identity are derived from authenticated context / route params.
 */
export const createDoctorTimeOffSchema = z
  .object({
    startsOn: localDateSchema,
    endsOn: localDateSchema,
    branchId: z.string().uuid('Invalid branch ID.').nullable().optional(),
    reason: timeOffReasonSchema,
    confirmCancelAffected: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.endsOn >= data.startsOn, {
    message: 'End date must be on or after start date.',
    path: ['endsOn'],
  });

/**
 * Request body for creating clinic-wide or branch-specific closures.
 * Clinic context is derived from the authenticated clinic administrator.
 */
export const createClinicClosureSchema = z
  .object({
    startsOn: localDateSchema,
    endsOn: localDateSchema,
    branchId: z.string().uuid('Invalid branch ID.').nullable().optional(),
    reason: timeOffReasonSchema,
    confirmCancelAffected: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.endsOn >= data.startsOn, {
    message: 'End date must be on or after start date.',
    path: ['endsOn'],
  });

export const timeOffSchema = z
  .object({
    id: z.string().uuid(),
    doctorId: z.string().uuid().nullable(),
    branchId: z.string().uuid().nullable(),
    startsOn: localDateSchema,
    endsOn: localDateSchema,
    reason: z.string().min(1).nullable(),
    createdAt: z.string().datetime(),
  })
  .strict();

export const timeOffResponseSchema = z
  .object({
    timeOff: timeOffSchema,
  })
  .strict();

export const affectedAppointmentPreviewSchema = z
  .object({
    id: z.string().uuid(),
    doctorId: z.string().uuid(),
    branchId: z.string().uuid(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    status: z.enum(['held', 'confirmed']),
    visitType: z.enum(['in_clinic', 'virtual']),
  })
  .strict();

export const confirmationRequiredErrorSchema = z
  .object({
    error: z.literal('confirmation_required'),
    affectedAppointments: z.array(affectedAppointmentPreviewSchema),
  })
  .strict();

export const timeOffCreatedResponseSchema = z
  .object({
    timeOff: timeOffSchema,
    cancelledAppointmentCount: z.number().int().min(0),
  })
  .strict();

export const timeOffListResponseSchema = z
  .object({
    timeOffs: z.array(timeOffSchema),
    clinicTimezone: z.string().min(1).optional(),
  })
  .strict();

export type TimeOffIdParam = z.infer<typeof timeOffIdParamSchema>;
export type DoctorTimeOffParam = z.infer<typeof doctorTimeOffParamSchema>;
export type CreateDoctorTimeOffInput = z.infer<typeof createDoctorTimeOffSchema>;
export type CreateClinicClosureInput = z.infer<typeof createClinicClosureSchema>;
export type TimeOffResponse = z.infer<typeof timeOffSchema>;
export type TimeOffDetailResponse = z.infer<typeof timeOffResponseSchema>;
export type AffectedAppointmentPreview = z.infer<typeof affectedAppointmentPreviewSchema>;
export type TimeOffCreatedResponse = z.infer<typeof timeOffCreatedResponseSchema>;
export type TimeOffListResponse = z.infer<typeof timeOffListResponseSchema>;
