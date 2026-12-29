import {
  addDaysToLocalDate,
  getLocalDateTimeParts,
  localWindowToUtcRange,
  type ClinicAppointmentDetailResponse,
  type ClinicAppointmentOverviewResponse,
  type ClinicAppointmentsListResponse,
  type ClinicAppointmentsQuery,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  AppointmentNotFoundError,
  buildAppointmentsWhere,
  CLINIC_APPT_DETAIL_SELECT,
  CLINIC_APPT_SUMMARY_SELECT,
  loadRefundRequiredPaymentIds,
  serializeAppointmentDetail,
  serializeAppointmentSummary,
} from './clinic-appointments.helpers';
import { ClinicNotFoundError } from './clinic.service';

type ClinicAppointmentsServiceDependencies = {
  prisma: PrismaClient;
  now?: () => Date;
};

export function createClinicAppointmentsService({
  prisma,
  now = () => new Date(),
}: ClinicAppointmentsServiceDependencies) {
  return {
    async getOverview(clinicId: string): Promise<ClinicAppointmentOverviewResponse> {
      const clinic = await prisma.clinic.findUnique({
        where: { id: clinicId },
        select: { timezone: true },
      });
      if (!clinic) throw new ClinicNotFoundError();

      const currentTime = now();
      const todayDate = getLocalDateTimeParts(currentTime, clinic.timezone).date;
      const todayStart = localWindowToUtcRange(todayDate, 0, 0, clinic.timezone).startUtc;
      const tomorrowStart = localWindowToUtcRange(
        addDaysToLocalDate(todayDate, 1),
        0,
        0,
        clinic.timezone,
      ).startUtc;
      const todayRange = { gte: todayStart, lt: tomorrowStart };

      const [grouped, activeHeldToday, upcomingConfirmed, refundLogs] = await Promise.all([
        prisma.appointment.groupBy({
          by: ['status'],
          where: { clinicId, startsAt: todayRange },
          _count: { _all: true },
        }),
        prisma.appointment.count({
          where: {
            clinicId,
            startsAt: todayRange,
            status: 'held',
            holdExpiresAt: { gt: currentTime },
          },
        }),
        prisma.appointment.count({
          where: { clinicId, status: 'confirmed', startsAt: { gte: currentTime } },
        }),
        prisma.auditLog.findMany({
          where: { clinicId, action: 'appointment.refund_required', entity: 'payment' },
          select: { entityId: true },
        }),
      ]);

      const counts = new Map(grouped.map((row) => [row.status, row._count._all]));
      const todayConfirmed = counts.get('confirmed') ?? 0;
      const refundPaymentIds = [...new Set(refundLogs.map((l) => l.entityId))];
      const pendingRefundReviews =
        refundPaymentIds.length === 0
          ? 0
          : await prisma.payment.count({
              where: { clinicId, id: { in: refundPaymentIds }, status: { not: 'refunded' } },
            });

      return {
        overview: {
          clinicTimezone: clinic.timezone,
          todayDate,
          todayTotalActive: todayConfirmed + activeHeldToday,
          todayConfirmed,
          todayCompleted: counts.get('completed') ?? 0,
          todayNoShow: counts.get('no_show') ?? 0,
          todayCancelled: counts.get('cancelled') ?? 0,
          upcomingConfirmed,
          pendingRefundReviews,
        },
      };
    },

    async listAppointments(
      clinicId: string,
      query: ClinicAppointmentsQuery,
    ): Promise<ClinicAppointmentsListResponse> {
      const clinic = await prisma.clinic.findUnique({
        where: { id: clinicId },
        select: { timezone: true },
      });
      if (!clinic) throw new ClinicNotFoundError();

      const where = buildAppointmentsWhere(clinicId, clinic.timezone, query);
      const skip = (query.page - 1) * query.pageSize;
      const [total, rows] = await Promise.all([
        prisma.appointment.count({ where }),
        prisma.appointment.findMany({
          where,
          orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
          skip,
          take: query.pageSize,
          select: CLINIC_APPT_SUMMARY_SELECT,
        }),
      ]);

      const allPaymentIds = rows.flatMap((row) => row.payments.map((p) => p.id));
      const refundPaymentIds = await loadRefundRequiredPaymentIds(prisma, clinicId, allPaymentIds);

      return {
        appointments: rows.map((row) => serializeAppointmentSummary(row, refundPaymentIds)),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
        },
        clinicTimezone: clinic.timezone,
      };
    },

    async getAppointmentDetail(
      clinicId: string,
      appointmentId: string,
    ): Promise<ClinicAppointmentDetailResponse> {
      const row = await prisma.appointment.findUnique({
        where: { id_clinicId: { id: appointmentId, clinicId } },
        select: CLINIC_APPT_DETAIL_SELECT,
      });
      if (!row) throw new AppointmentNotFoundError();

      const [refundPaymentIds, auditLogs] = await Promise.all([
        loadRefundRequiredPaymentIds(
          prisma,
          clinicId,
          row.payments.map((p) => p.id),
        ),
        prisma.auditLog.findMany({
          where: { clinicId, entity: 'appointment', entityId: row.id },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, action: true, actorUserId: true, createdAt: true, details: true },
        }),
      ]);

      return { appointment: serializeAppointmentDetail(row, refundPaymentIds, auditLogs) };
    },
  };
}
