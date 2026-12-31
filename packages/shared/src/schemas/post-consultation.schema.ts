import { z } from 'zod';
import { manageTokenSchema, OTP_LENGTH } from './booking.schema';
import {
  appointmentPaymentStatusSchema,
  manageableAppointmentStatusSchema,
} from './booking-manage.schema';
import { clinicSlugSchema, paymentModeSchema } from './clinic.schema';
import { visitTypeSchema } from './service.schema';

export const prescriptionStatusSchema = z.enum(['draft', 'published']);

export const prescriptionItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Medication name is required.').max(120),
    dosage: z.string().trim().min(1, 'Dosage is required.').max(80),
    frequency: z.string().trim().min(1, 'Frequency is required.').max(80),
    duration: z.string().trim().min(1, 'Duration is required.').max(80),
    instructions: z.string().trim().max(240).nullable().optional(),
  })
  .strict();

export const upsertConsultationNoteSchema = z
  .object({
    summary: z.string().trim().min(1, 'Consultation summary is required.').max(2000),
    diagnosis: z.string().trim().max(500).nullable().optional(),
    followUpAdvice: z.string().trim().max(1000).nullable().optional(),
    followUpDays: z.number().int().min(1).max(365).nullable().optional(),
  })
  .strict();

export const consultationNoteSchema = upsertConsultationNoteSchema
  .extend({
    updatedAt: z.string().datetime(),
  })
  .strict();

export const upsertPrescriptionSchema = z
  .object({
    items: z
      .array(prescriptionItemSchema)
      .min(1, 'Add at least one medication.')
      .max(20, 'Maximum 20 medications allowed.'),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const prescriptionSchema = upsertPrescriptionSchema
  .extend({
    status: prescriptionStatusSchema,
    publishedAt: z.string().datetime().nullable(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export const submitFeedbackSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    manageToken: manageTokenSchema,
    rating: z.number().int().min(1, 'Select a rating between 1 and 5.').max(5),
    comment: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const appointmentFeedbackSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().nullable(),
    createdAt: z.string().datetime(),
  })
  .strict();

export const followUpPrefillSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    branchId: z.string().uuid(),
    serviceId: z.string().uuid(),
    doctorId: z.string().uuid(),
    visitType: visitTypeSchema,
  })
  .strict();

export const doctorPostConsultationResponseSchema = z
  .object({
    consultationNote: consultationNoteSchema.nullable(),
    prescription: prescriptionSchema.nullable(),
    feedback: appointmentFeedbackSchema.nullable(),
  })
  .strict();

export const managedPostConsultationResponseSchema = z
  .object({
    consultationNote: consultationNoteSchema.nullable(),
    prescription: prescriptionSchema.extend({ status: z.literal('published') }).nullable(),
    feedback: appointmentFeedbackSchema.nullable(),
    followUp: followUpPrefillSchema.nullable(),
  })
  .strict();

export const submitFeedbackResponseSchema = z
  .object({
    feedback: appointmentFeedbackSchema,
  })
  .strict();

export const historyOtpRequestSchema = z
  .object({
    clinicSlug: clinicSlugSchema,
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
  })
  .strict();

export const historyOtpRequestResponseSchema = z
  .object({
    accepted: z.literal(true),
  })
  .strict();

export const historyOtpVerifySchema = historyOtpRequestSchema
  .extend({
    code: z
      .string()
      .trim()
      .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `Enter the ${OTP_LENGTH}-digit code.`),
  })
  .strict();

export const historyAppointmentItemSchema = z
  .object({
    bookingReference: z.string().regex(/^[A-F0-9]{8}$/),
    status: manageableAppointmentStatusSchema,
    paymentStatus: appointmentPaymentStatusSchema,
    paymentMode: paymentModeSchema,
    pricePaise: z.number().int().min(0),
    currency: z.literal('INR'),
    visitType: visitTypeSchema,
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    branchName: z.string().min(1),
    serviceName: z.string().min(1),
    doctorLabel: z.string().min(1),
    hasSummary: z.boolean(),
    hasPublishedPrescription: z.boolean(),
    hasFeedback: z.boolean(),
    followUp: followUpPrefillSchema.nullable(),
  })
  .strict();

export const historyVerifyResponseSchema = z
  .object({
    clinicName: z.string().min(1),
    clinicSlug: clinicSlugSchema,
    clinicTimezone: z.string().min(1),
    appointments: z.array(historyAppointmentItemSchema),
  })
  .strict();

export type PrescriptionStatus = z.infer<typeof prescriptionStatusSchema>;
export type PrescriptionItem = z.infer<typeof prescriptionItemSchema>;
export type UpsertConsultationNoteInput = z.infer<typeof upsertConsultationNoteSchema>;
export type ConsultationNoteView = z.infer<typeof consultationNoteSchema>;
export type UpsertPrescriptionInput = z.infer<typeof upsertPrescriptionSchema>;
export type PrescriptionView = z.infer<typeof prescriptionSchema>;
export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;
export type AppointmentFeedbackView = z.infer<typeof appointmentFeedbackSchema>;
export type FollowUpPrefill = z.infer<typeof followUpPrefillSchema>;
export type DoctorPostConsultationResponse = z.infer<typeof doctorPostConsultationResponseSchema>;
export type ManagedPostConsultationResponse = z.infer<typeof managedPostConsultationResponseSchema>;
export type SubmitFeedbackResponse = z.infer<typeof submitFeedbackResponseSchema>;
export type HistoryOtpRequestInput = z.infer<typeof historyOtpRequestSchema>;
export type HistoryOtpVerifyInput = z.infer<typeof historyOtpVerifySchema>;
export type HistoryAppointmentItem = z.infer<typeof historyAppointmentItemSchema>;
export type HistoryVerifyResponse = z.infer<typeof historyVerifyResponseSchema>;
