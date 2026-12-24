import { z } from 'zod';
import { allowedVisitTypesSchema } from './service.schema';

function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const doctorSpecialtySchema = z
  .string()
  .trim()
  .min(1, 'Specialty is required.')
  .max(100, 'Specialty must not exceed 100 characters.');

const doctorBioValueSchema = z
  .string()
  .trim()
  .min(1, 'Bio must not be empty.')
  .max(1000, 'Bio must not exceed 1000 characters.');

const doctorPhotoUrlValueSchema = z
  .string()
  .trim()
  .max(500, 'Photo URL must not exceed 500 characters.')
  .refine(isSafeHttpUrl, 'Photo URL must be a valid HTTP or HTTPS URL.');

const doctorBioSchema = doctorBioValueSchema.nullable().optional();

const doctorPhotoUrlSchema = doctorPhotoUrlValueSchema.nullable().optional();

const doctorYearsExperienceSchema = z
  .number()
  .int('Years of experience must be a whole number.')
  .min(0, 'Years of experience cannot be negative.')
  .max(80, 'Years of experience must not exceed 80.');

const doctorLanguageSchema = z
  .string()
  .trim()
  .min(1, 'Language must not be empty.')
  .max(50, 'Language must not exceed 50 characters.');

const doctorLanguagesSchema = z
  .array(doctorLanguageSchema)
  .max(20, 'Languages must not exceed 20 entries.')
  .refine(
    (languages) => new Set(languages.map((lang) => lang.toLowerCase())).size === languages.length,
    { message: 'Duplicate languages are not allowed.' },
  );

const doctorSlotMinutesSchema = z
  .number()
  .int('Slot duration must be a whole number of minutes.')
  .min(1, 'Slot duration must be at least 1 minute.')
  .max(240, 'Slot duration must not exceed 240 minutes.');

const doctorBufferMinutesSchema = z
  .number()
  .int('Buffer time must be a whole number of minutes.')
  .min(0, 'Buffer time cannot be negative.')
  .max(120, 'Buffer time must not exceed 120 minutes.');

const doctorServicePricePaiseSchema = z
  .number()
  .int('Price must be a whole number of paise.')
  .min(0, 'Price cannot be negative.')
  .max(100_000_000, 'Price exceeds the maximum supported amount.');

/**
 * Route params for doctor-targeted clinic endpoints.
 */
export const doctorIdParamSchema = z
  .object({
    id: z.string().uuid('Invalid doctor ID.'),
  })
  .strict();

/**
 * Route params for doctor-branch assignment endpoints.
 */
export const doctorBranchParamSchema = z
  .object({
    id: z.string().uuid('Invalid doctor ID.'),
    branchId: z.string().uuid('Invalid branch ID.'),
  })
  .strict();

/**
 * Route params for doctor-service assignment endpoints.
 */
export const doctorServiceParamSchema = z
  .object({
    id: z.string().uuid('Invalid doctor ID.'),
    serviceId: z.string().uuid('Invalid service ID.'),
  })
  .strict();

/**
 * Request body for PATCH /clinic/doctors/:id.
 *
 * Clinic context is derived from the authenticated user's verified JWT claims.
 */
export const updateDoctorSchema = z
  .object({
    specialty: doctorSpecialtySchema.optional(),
    bio: doctorBioSchema,
    photoUrl: doctorPhotoUrlSchema,
    yearsExperience: doctorYearsExperienceSchema.optional(),
    languages: doctorLanguagesSchema.optional(),
    slotMinutes: doctorSlotMinutesSchema.optional(),
    bufferMinutes: doctorBufferMinutesSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
    path: ['_form'],
  });

/**
 * Safe user identity subset exposed on doctor responses.
 * Intentionally excludes `passwordHash`, `tokenVersion`, and `clinicId`.
 */
export const doctorUserSchema = z
  .object({
    name: z.string().min(1).nullable(),
    email: z.string().email(),
  })
  .strict();

/**
 * Public-safe doctor object returned by clinic doctor endpoints.
 * Intentionally excludes internal `clinicId`, `passwordHash`, and `tokenVersion`.
 */
export const doctorSchema = z
  .object({
    id: z.string().uuid(),
    specialty: doctorSpecialtySchema,
    bio: doctorBioValueSchema.nullable(),
    photoUrl: doctorPhotoUrlValueSchema.nullable(),
    yearsExperience: doctorYearsExperienceSchema,
    languages: doctorLanguagesSchema,
    slotMinutes: doctorSlotMinutesSchema,
    bufferMinutes: doctorBufferMinutesSchema,
    isActive: z.boolean(),
    user: doctorUserSchema,
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const doctorResponseSchema = z
  .object({
    doctor: doctorSchema,
  })
  .strict();

export const doctorListResponseSchema = z
  .object({
    doctors: z.array(doctorSchema),
  })
  .strict();

/**
 * Request body for assigning a single branch to a doctor.
 */
export const assignDoctorBranchSchema = z
  .object({
    branchId: z.string().uuid('Invalid branch ID.'),
  })
  .strict();

/**
 * Request body for replacing a doctor's assigned branches.
 */
export const replaceDoctorBranchesSchema = z
  .object({
    branchIds: z
      .array(z.string().uuid('Invalid branch ID.'))
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Duplicate branch IDs are not allowed.',
      }),
  })
  .strict();

export const doctorBranchAssignmentSchema = z
  .object({
    doctorId: z.string().uuid(),
    branchId: z.string().uuid(),
    createdAt: z.string().datetime(),
  })
  .strict();

export const doctorBranchesResponseSchema = z
  .object({
    branches: z.array(doctorBranchAssignmentSchema),
  })
  .strict();

/**
 * Request body for creating or updating a doctor-service assignment.
 */
export const upsertDoctorServiceSchema = z
  .object({
    pricePaise: doctorServicePricePaiseSchema,
    visitTypes: allowedVisitTypesSchema,
  })
  .strict();

export const doctorServiceAssignmentSchema = z
  .object({
    doctorId: z.string().uuid(),
    serviceId: z.string().uuid(),
    pricePaise: doctorServicePricePaiseSchema,
    visitTypes: allowedVisitTypesSchema,
    createdAt: z.string().datetime(),
  })
  .strict();

export const doctorServiceResponseSchema = z
  .object({
    assignment: doctorServiceAssignmentSchema,
  })
  .strict();

export const doctorServicesResponseSchema = z
  .object({
    services: z.array(doctorServiceAssignmentSchema),
  })
  .strict();

export type DoctorIdParam = z.infer<typeof doctorIdParamSchema>;
export type DoctorBranchParam = z.infer<typeof doctorBranchParamSchema>;
export type DoctorServiceParam = z.infer<typeof doctorServiceParamSchema>;
export type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;
export type DoctorUserResponse = z.infer<typeof doctorUserSchema>;
export type DoctorResponse = z.infer<typeof doctorSchema>;
export type DoctorDetailResponse = z.infer<typeof doctorResponseSchema>;
export type DoctorListResponse = z.infer<typeof doctorListResponseSchema>;
export type AssignDoctorBranchInput = z.infer<typeof assignDoctorBranchSchema>;
export type ReplaceDoctorBranchesInput = z.infer<typeof replaceDoctorBranchesSchema>;
export type DoctorBranchAssignmentResponse = z.infer<typeof doctorBranchAssignmentSchema>;
export type DoctorBranchesResponse = z.infer<typeof doctorBranchesResponseSchema>;
export type UpsertDoctorServiceInput = z.infer<typeof upsertDoctorServiceSchema>;
export type DoctorServiceAssignmentResponse = z.infer<typeof doctorServiceAssignmentSchema>;
export type DoctorServiceDetailResponse = z.infer<typeof doctorServiceResponseSchema>;
export type DoctorServicesResponse = z.infer<typeof doctorServicesResponseSchema>;
