import { z } from 'zod';
import { clinicSlugSchema, clinicTimezoneSchema, paymentModeSchema } from './clinic.schema';
import { visitTypeSchema } from './service.schema';

export const publicClinicSlugParamSchema = z
  .object({
    slug: clinicSlugSchema,
  })
  .strict();

export const publicClinicListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    city: z.string().trim().max(80).optional(),
  })
  .strict();

export const publicClinicSummarySchema = z
  .object({
    name: z.string().min(1),
    slug: clinicSlugSchema,
    timezone: clinicTimezoneSchema,
    paymentMode: paymentModeSchema,
    isDemo: z.boolean(),
    cities: z.array(z.string().min(1)).default([]),
    branchCount: z.number().int().min(1),
    doctorCount: z.number().int().min(1),
    serviceCount: z.number().int().min(1),
  })
  .strict();

export const publicClinicListResponseSchema = z
  .object({
    clinics: z.array(publicClinicSummarySchema),
    cities: z.array(z.string().min(1)).default([]),
    truncated: z.boolean().optional(),
  })
  .strict();

export const publicBranchSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1),
    address: z.string().min(1),
    city: z.string().min(1),
    phone: z.string().min(1).nullable(),
  })
  .strict();

export const publicServiceSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1),
    category: z.string().min(1).nullable(),
    allowedVisitTypes: z.array(visitTypeSchema).min(1),
  })
  .strict();

export const publicDoctorServiceOfferSchema = z
  .object({
    serviceId: z.string().uuid(),
    pricePaise: z.number().int().min(0),
    visitTypes: z.array(visitTypeSchema).min(1),
  })
  .strict();

export const publicDoctorSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1).nullable(),
    specialty: z.string().min(1),
    bio: z.string().min(1).nullable(),
    photoUrl: z.string().min(1).nullable(),
    yearsExperience: z.number().int().min(0),
    languages: z.array(z.string().min(1)),
    slotMinutes: z.number().int().positive(),
    bufferMinutes: z.number().int().min(0),
    branchIds: z.array(z.string().uuid()),
    services: z.array(publicDoctorServiceOfferSchema),
  })
  .strict();

export const publicClinicDetailSchema = z
  .object({
    name: z.string().min(1),
    slug: clinicSlugSchema,
    timezone: clinicTimezoneSchema,
    cancellationHours: z.number().int().min(0),
    minNoticeHours: z.number().int().min(0),
    paymentMode: paymentModeSchema,
    isDemo: z.boolean(),
    branches: z.array(publicBranchSchema),
    services: z.array(publicServiceSchema),
    doctors: z.array(publicDoctorSchema),
  })
  .strict();

export const publicClinicDetailResponseSchema = z
  .object({
    clinic: publicClinicDetailSchema,
  })
  .strict();

export type PublicClinicSlugParam = z.infer<typeof publicClinicSlugParamSchema>;
export type PublicClinicListQuery = z.infer<typeof publicClinicListQuerySchema>;
export type PublicClinicSummary = z.infer<typeof publicClinicSummarySchema>;
export type PublicClinicListResponse = z.infer<typeof publicClinicListResponseSchema>;
export type PublicBranch = z.infer<typeof publicBranchSchema>;
export type PublicService = z.infer<typeof publicServiceSchema>;
export type PublicDoctorServiceOffer = z.infer<typeof publicDoctorServiceOfferSchema>;
export type PublicDoctor = z.infer<typeof publicDoctorSchema>;
export type PublicClinicDetail = z.infer<typeof publicClinicDetailSchema>;
export type PublicClinicDetailResponse = z.infer<typeof publicClinicDetailResponseSchema>;
