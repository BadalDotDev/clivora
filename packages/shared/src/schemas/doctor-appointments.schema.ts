import { z } from 'zod';
import { appointmentPaymentStatusSchema } from './booking-manage.schema';
import { appointmentStatusSchema } from './clinic-appointments.schema';
import { visitTypeSchema } from './service.schema';
import { localDateSchema, timeOffSchema } from './time-off.schema';

/**
 * Query parameters for GET /doctor/appointments.
 * Strictly forbids client-supplied `clinicId` and `doctorId`; both are resolved server-side.
 */
export const doctorAppointmentsQuerySchema = z
  .object({
    dateFrom: localDateSchema.optional(),
    dateTo: localDateSchema.optional(),
    branchId: z.string().uuid('Invalid branch ID.').optional(),
    serviceId: z.string().uuid('Invalid service ID.').optional(),
    status: appointmentStatusSchema.optional(),
    visitType: visitTypeSchema.optional(),
    paymentStatus: appointmentPaymentStatusSchema.optional(),
    search: z.string().trim().min(1).max(100, 'Search must not exceed 100 characters.').optional(),
    upcomingOnly: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .or(z.boolean())
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine((data) => !data.dateFrom || !data.dateTo || data.dateTo >= data.dateFrom, {
    message: 'End date must be on or after start date.',
    path: ['dateTo'],
  });

/**
 * Doctor-scoped appointment overview counts.
 * Intentionally excludes clinic-admin `pendingRefundReviews`.
 */
export const doctorAppointmentOverviewSchema = z
  .object({
    clinicTimezone: z.string().min(1),
    todayDate: localDateSchema,
    todayTotalActive: z.number().int().min(0),
    todayConfirmed: z.number().int().min(0),
    todayCompleted: z.number().int().min(0),
    todayNoShow: z.number().int().min(0),
    todayCancelled: z.number().int().min(0),
    upcomingConfirmed: z.number().int().min(0),
  })
  .strict();

export const doctorAppointmentOverviewResponseSchema = z
  .object({
    overview: doctorAppointmentOverviewSchema,
  })
  .strict();

export const doctorClosuresResponseSchema = z
  .object({
    closures: z.array(timeOffSchema),
    clinicTimezone: z.string().min(1),
  })
  .strict();

export type DoctorAppointmentsQuery = z.infer<typeof doctorAppointmentsQuerySchema>;
export type DoctorAppointmentOverview = z.infer<typeof doctorAppointmentOverviewSchema>;
export type DoctorAppointmentOverviewResponse = z.infer<
  typeof doctorAppointmentOverviewResponseSchema
>;
export type DoctorClosuresResponse = z.infer<typeof doctorClosuresResponseSchema>;
