import { z } from 'zod';

/**
 * Supported visit types matching Prisma's `VisitType` enum.
 */
export const visitTypeSchema = z.enum(['in_clinic', 'virtual']);

const serviceNameSchema = z
  .string()
  .trim()
  .min(1, 'Service name is required.')
  .max(120, 'Service name must not exceed 120 characters.');

const serviceCategorySchema = z
  .string()
  .trim()
  .min(1, 'Category must not be empty.')
  .max(80, 'Category must not exceed 80 characters.')
  .nullable()
  .optional();

/**
 * Non-empty list of unique supported visit types.
 */
export const allowedVisitTypesSchema = z
  .array(visitTypeSchema)
  .min(1, 'Select at least one visit type.')
  .refine((types) => new Set(types).size === types.length, {
    message: 'Duplicate visit types are not allowed.',
  });

/**
 * Route params for service-targeted clinic endpoints.
 */
export const serviceIdParamSchema = z
  .object({
    id: z.string().uuid('Invalid service ID.'),
  })
  .strict();

/**
 * Request body for POST /clinic/services.
 *
 * Clinic context is derived from the authenticated user's verified JWT claims.
 */
export const createServiceSchema = z
  .object({
    name: serviceNameSchema,
    category: serviceCategorySchema,
    allowedVisitTypes: allowedVisitTypesSchema,
  })
  .strict();

/**
 * Request body for PATCH /clinic/services/:id.
 *
 * Supports partial updates and deactivation/reactivation via `isActive`.
 */
export const updateServiceSchema = z
  .object({
    name: serviceNameSchema.optional(),
    category: serviceCategorySchema,
    allowedVisitTypes: allowedVisitTypesSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
    path: ['_form'],
  });

/**
 * Public-safe service object returned by clinic service endpoints.
 * Intentionally excludes internal `clinicId`.
 */
export const serviceSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1),
    category: z.string().min(1).nullable(),
    allowedVisitTypes: z.array(visitTypeSchema).min(1),
    isActive: z.boolean(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const serviceResponseSchema = z
  .object({
    service: serviceSchema,
  })
  .strict();

export const serviceListResponseSchema = z
  .object({
    services: z.array(serviceSchema),
  })
  .strict();

export type VisitType = z.infer<typeof visitTypeSchema>;
export type ServiceIdParam = z.infer<typeof serviceIdParamSchema>;
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type ServiceResponse = z.infer<typeof serviceSchema>;
export type ServiceDetailResponse = z.infer<typeof serviceResponseSchema>;
export type ServiceListResponse = z.infer<typeof serviceListResponseSchema>;
