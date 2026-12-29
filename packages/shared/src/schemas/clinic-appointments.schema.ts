import { z } from 'zod';
import { appointmentPaymentStatusSchema } from './booking-manage.schema';
import { paymentModeSchema } from './clinic.schema';
import { visitTypeSchema } from './service.schema';
import { localDateSchema } from './time-off.schema';

export const appointmentStatusSchema = z.enum([
  'held',
  'confirmed',
  'cancelled',
  'completed',
  'no_show',
  'expired',
]);

export const clinicAppointmentIdParamSchema = z
  .object({
    id: z.string().uuid('Invalid appointment ID.'),
  })
  .strict();

export const clinicAppointmentsQuerySchema = z
  .object({
    dateFrom: localDateSchema.optional(),
    dateTo: localDateSchema.optional(),
    branchId: z.string().uuid('Invalid branch ID.').optional(),
    doctorId: z.string().uuid('Invalid doctor ID.').optional(),
    serviceId: z.string().uuid('Invalid service ID.').optional(),
    status: appointmentStatusSchema.optional(),
    visitType: visitTypeSchema.optional(),
    paymentStatus: appointmentPaymentStatusSchema.optional(),
    search: z.string().trim().min(1).max(100, 'Search must not exceed 100 characters.').optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine((data) => !data.dateFrom || !data.dateTo || data.dateTo >= data.dateFrom, {
    message: 'End date must be on or after start date.',
    path: ['dateTo'],
  });

export const clinicAppointmentOverviewSchema = z
  .object({
    clinicTimezone: z.string().min(1),
    todayDate: localDateSchema,
    todayTotalActive: z.number().int().min(0),
    todayConfirmed: z.number().int().min(0),
    todayCompleted: z.number().int().min(0),
    todayNoShow: z.number().int().min(0),
    todayCancelled: z.number().int().min(0),
    upcomingConfirmed: z.number().int().min(0),
    pendingRefundReviews: z.number().int().min(0),
  })
  .strict();

export const clinicAppointmentOverviewResponseSchema = z
  .object({
    overview: clinicAppointmentOverviewSchema,
  })
  .strict();

export const clinicAppointmentSummarySchema = z
  .object({
    id: z.string().uuid(),
    bookingReference: z.string().regex(/^[A-F0-9]{8}$/),
    status: appointmentStatusSchema,
    paymentMode: paymentModeSchema,
    paymentStatus: appointmentPaymentStatusSchema,
    pricePaise: z.number().int().min(0),
    currency: z.literal('INR'),
    visitType: visitTypeSchema,
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    patient: z
      .object({
        name: z.string().min(1),
        email: z.string().email(),
        phone: z.string().min(1),
      })
      .strict()
      .nullable(),
    doctor: z
      .object({
        id: z.string().uuid(),
        name: z.string().nullable(),
        specialty: z.string().min(1),
      })
      .strict(),
    branch: z
      .object({
        id: z.string().uuid(),
        name: z.string().min(1),
        city: z.string().min(1),
      })
      .strict(),
    service: z
      .object({
        id: z.string().uuid(),
        name: z.string().min(1),
      })
      .strict(),
    refundRequired: z.boolean(),
  })
  .strict();

export const clinicAppointmentsListResponseSchema = z
  .object({
    appointments: z.array(clinicAppointmentSummarySchema),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
    clinicTimezone: z.string().min(1),
  })
  .strict();

export const clinicAppointmentAuditEntrySchema = z
  .object({
    id: z.string().uuid(),
    action: z.string().min(1),
    actorType: z.enum(['staff', 'patient_or_system']),
    createdAt: z.string().datetime(),
    reason: z.string().nullable(),
  })
  .strict();

export const clinicAppointmentDetailSchema = clinicAppointmentSummarySchema
  .extend({
    branch: clinicAppointmentSummarySchema.shape.branch
      .extend({ address: z.string().min(1), phone: z.string().nullable() })
      .strict(),
    service: clinicAppointmentSummarySchema.shape.service
      .extend({ category: z.string().nullable() })
      .strict(),
    doctor: clinicAppointmentSummarySchema.shape.doctor
      .extend({ slotMinutes: z.number().int().positive() })
      .strict(),
    refundedPaise: z.number().int().min(0),
    reason: z.string().nullable(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    auditHistory: z.array(clinicAppointmentAuditEntrySchema),
  })
  .strict();

export const clinicAppointmentDetailResponseSchema = z
  .object({
    appointment: clinicAppointmentDetailSchema,
  })
  .strict();

export const cancelClinicAppointmentSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, 'Reason must not be empty.')
      .max(300, 'Reason must not exceed 300 characters.')
      .optional(),
  })
  .strict();

export const clinicAppointmentActionResponseSchema = z
  .object({
    appointment: clinicAppointmentDetailSchema,
    refundRequired: z.boolean(),
  })
  .strict();

export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;
export type ClinicAppointmentsQuery = z.infer<typeof clinicAppointmentsQuerySchema>;
export type ClinicAppointmentOverview = z.infer<typeof clinicAppointmentOverviewSchema>;
export type ClinicAppointmentOverviewResponse = z.infer<
  typeof clinicAppointmentOverviewResponseSchema
>;
export type ClinicAppointmentSummary = z.infer<typeof clinicAppointmentSummarySchema>;
export type ClinicAppointmentsListResponse = z.infer<typeof clinicAppointmentsListResponseSchema>;
export type ClinicAppointmentAuditEntry = z.infer<typeof clinicAppointmentAuditEntrySchema>;
export type ClinicAppointmentDetail = z.infer<typeof clinicAppointmentDetailSchema>;
export type ClinicAppointmentDetailResponse = z.infer<typeof clinicAppointmentDetailResponseSchema>;
export type CancelClinicAppointmentInput = z.infer<typeof cancelClinicAppointmentSchema>;
export type ClinicAppointmentActionResponse = z.infer<typeof clinicAppointmentActionResponseSchema>;
