import { z } from 'zod';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Supported payment modes for a clinic.
 */
export const paymentModeSchema = z.enum(['online_test', 'pay_at_clinic']);

/**
 * URL-safe lowercase clinic slug (normalized for whitespace and casing).
 */
export const clinicSlugSchema = z
  .string()
  .trim()
  .transform((slug) => slug.toLowerCase())
  .pipe(
    z
      .string()
      .min(2, 'Slug must be at least 2 characters.')
      .max(63, 'Slug must not exceed 63 characters.')
      .regex(SLUG_REGEX, 'Slug must contain only lowercase letters, numbers, and single hyphens.'),
  );

/**
 * IANA time zone identifier validated with Intl.DateTimeFormat.
 */
export const clinicTimezoneSchema = z
  .string()
  .trim()
  .min(1, 'Time zone is required.')
  .max(100, 'Time zone must not exceed 100 characters.')
  .refine(isValidTimeZone, 'Please enter a valid IANA time zone.');

const clinicNameSchema = z
  .string()
  .trim()
  .min(2, 'Clinic name must be at least 2 characters.')
  .max(120, 'Clinic name must not exceed 120 characters.');

const cancellationHoursSchema = z
  .number()
  .int('Cancellation window must be a whole number of hours.')
  .min(0, 'Cancellation window cannot be negative.')
  .max(720, 'Cancellation window cannot exceed 720 hours.');

const minNoticeHoursSchema = z
  .number()
  .int('Minimum notice must be a whole number of hours.')
  .min(0, 'Minimum notice cannot be negative.')
  .max(720, 'Minimum notice cannot exceed 720 hours.');

/**
 * Route params for clinic-targeted platform endpoints.
 */
export const clinicIdParamSchema = z
  .object({
    id: z.string().uuid('Invalid clinic ID.'),
  })
  .strict();

/**
 * Request body for POST /platform/clinics.
 */
export const createClinicSchema = z
  .object({
    name: clinicNameSchema,
    slug: clinicSlugSchema,
    timezone: clinicTimezoneSchema.optional(),
    cancellationHours: cancellationHoursSchema.optional(),
    minNoticeHours: minNoticeHoursSchema.optional(),
    paymentMode: paymentModeSchema.optional(),
  })
  .strict();

/**
 * Request body for PATCH /platform/clinics/:id.
 */
export const updateClinicSchema = z
  .object({
    name: clinicNameSchema.optional(),
    slug: clinicSlugSchema.optional(),
    timezone: clinicTimezoneSchema.optional(),
    cancellationHours: cancellationHoursSchema.optional(),
    minNoticeHours: minNoticeHoursSchema.optional(),
    paymentMode: paymentModeSchema.optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });

/**
 * Request body for PATCH /clinic/settings (clinic administrator self-service).
 *
 * Slug, ID, and demo status are intentionally excluded and remain platform-admin controlled.
 */
export const updateClinicSettingsSchema = z
  .object({
    name: clinicNameSchema.optional(),
    timezone: clinicTimezoneSchema.optional(),
    cancellationHours: cancellationHoursSchema.optional(),
    minNoticeHours: minNoticeHoursSchema.optional(),
    paymentMode: paymentModeSchema.optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });

/**
 * Public-safe clinic object returned by platform and clinic settings endpoints.
 */
export const clinicSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1),
    slug: z.string().min(1),
    timezone: z.string().min(1),
    cancellationHours: z.number().int().min(0),
    minNoticeHours: z.number().int().min(0),
    paymentMode: paymentModeSchema,
    isDemo: z.boolean(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const clinicResponseSchema = z
  .object({
    clinic: clinicSchema,
  })
  .strict();

export const clinicsListResponseSchema = z
  .object({
    clinics: z.array(clinicSchema),
  })
  .strict();

export type PaymentMode = z.infer<typeof paymentModeSchema>;
export type ClinicIdParam = z.infer<typeof clinicIdParamSchema>;
export type CreateClinicInput = z.infer<typeof createClinicSchema>;
export type UpdateClinicInput = z.infer<typeof updateClinicSchema>;
export type UpdateClinicSettingsInput = z.infer<typeof updateClinicSettingsSchema>;
export type ClinicResponse = z.infer<typeof clinicSchema>;
export type ClinicDetailResponse = z.infer<typeof clinicResponseSchema>;
export type ClinicsListResponse = z.infer<typeof clinicsListResponseSchema>;
