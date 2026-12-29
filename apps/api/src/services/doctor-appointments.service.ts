import type {
  ClinicAppointmentActionResponse,
  ClinicAppointmentDetailResponse,
  ClinicAppointmentsListResponse,
  DoctorAppointmentOverviewResponse,
  DoctorAppointmentsQuery,
  DoctorClosuresResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { resolveDoctorForUser } from './availability.helpers';
import { runConfirmedAppointmentTransition } from './clinic-appointments-transition';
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
import { getDoctorOverviewData, listDoctorClosuresData } from './doctor-appointments.helpers';

type DoctorAppointmentsServiceDependencies = {
  prisma: PrismaClient;
  now?: () => Date;
};

export function createDoctorAppointmentsService({
  prisma,
  now = () => new Date(),
}: DoctorAppointmentsServiceDependencies) {
  return {
    async getOverview(
      clinicId: string,
      userId: string,
    ): Promise<DoctorAppointmentOverviewResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      return getDoctorOverviewData(prisma, clinicId, doctor.id, now());
    },

    async listAppointments(
      clinicId: string,
      userId: string,
      query: DoctorAppointmentsQuery,
    ): Promise<ClinicAppointmentsListResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const clinic = await prisma.clinic.findUnique({
        where: { id: clinicId },
        select: { timezone: true },
      });
      if (!clinic) throw new ClinicNotFoundError();

      const baseWhere = buildAppointmentsWhere(clinicId, clinic.timezone, {
        ...query,
        doctorId: doctor.id,
      });
      const where = query.upcomingOnly
        ? { AND: [baseWhere, { startsAt: { gte: now() } }] }
        : baseWhere;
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
      userId: string,
      appointmentId: string,
    ): Promise<ClinicAppointmentDetailResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const row = await prisma.appointment.findUnique({
        where: { id_clinicId: { id: appointmentId, clinicId } },
        select: CLINIC_APPT_DETAIL_SELECT,
      });
      if (!row || row.doctorId !== doctor.id) throw new AppointmentNotFoundError();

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

    async completeAppointment(
      clinicId: string,
      userId: string,
      appointmentId: string,
    ): Promise<ClinicAppointmentActionResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const { response } = await runConfirmedAppointmentTransition({
        prisma,
        clinicId,
        actorUserId: userId,
        actorRole: 'doctor',
        appointmentId,
        kind: 'complete',
        allowedDoctorId: doctor.id,
        now,
      });
      return response;
    },

    async markNoShowAppointment(
      clinicId: string,
      userId: string,
      appointmentId: string,
    ): Promise<ClinicAppointmentActionResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const { response } = await runConfirmedAppointmentTransition({
        prisma,
        clinicId,
        actorUserId: userId,
        actorRole: 'doctor',
        appointmentId,
        kind: 'no_show',
        allowedDoctorId: doctor.id,
        now,
      });
      return response;
    },

    async listDoctorClosures(clinicId: string, userId: string): Promise<DoctorClosuresResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      return listDoctorClosuresData(prisma, clinicId, doctor.id);
    },
  };
}
