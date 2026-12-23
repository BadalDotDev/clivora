import { z } from 'zod';

const branchNameSchema = z
  .string()
  .trim()
  .min(1, 'Branch name is required.')
  .max(120, 'Branch name must not exceed 120 characters.');

const branchAddressSchema = z
  .string()
  .trim()
  .min(1, 'Address is required.')
  .max(255, 'Address must not exceed 255 characters.');

const branchCitySchema = z
  .string()
  .trim()
  .min(1, 'City is required.')
  .max(100, 'City must not exceed 100 characters.');

const branchPhoneSchema = z
  .string()
  .trim()
  .min(1, 'Phone number must not be empty.')
  .max(30, 'Phone number must not exceed 30 characters.')
  .nullable()
  .optional();

/**
 * Route params for branch-targeted clinic endpoints.
 */
export const branchIdParamSchema = z
  .object({
    id: z.string().uuid('Invalid branch ID.'),
  })
  .strict();

/**
 * Request body for POST /clinic/branches.
 *
 * Clinic context is derived from the authenticated user's verified JWT claims.
 */
export const createBranchSchema = z
  .object({
    name: branchNameSchema,
    address: branchAddressSchema,
    city: branchCitySchema,
    phone: branchPhoneSchema,
  })
  .strict();

/**
 * Request body for PATCH /clinic/branches/:id.
 *
 * Supports partial updates and deactivation/reactivation via `isActive`.
 */
export const updateBranchSchema = z
  .object({
    name: branchNameSchema.optional(),
    address: branchAddressSchema.optional(),
    city: branchCitySchema.optional(),
    phone: branchPhoneSchema,
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
    path: ['_form'],
  });

/**
 * Public-safe branch object returned by clinic branch endpoints.
 * Intentionally excludes internal `clinicId`.
 */
export const branchSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1),
    address: z.string().min(1),
    city: z.string().min(1),
    phone: z.string().min(1).nullable(),
    isActive: z.boolean(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const branchResponseSchema = z
  .object({
    branch: branchSchema,
  })
  .strict();

export const branchesListResponseSchema = z
  .object({
    branches: z.array(branchSchema),
  })
  .strict();

export type BranchIdParam = z.infer<typeof branchIdParamSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type BranchResponse = z.infer<typeof branchSchema>;
export type BranchDetailResponse = z.infer<typeof branchResponseSchema>;
export type BranchesListResponse = z.infer<typeof branchesListResponseSchema>;
