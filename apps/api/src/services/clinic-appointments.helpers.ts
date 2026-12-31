import {
  addDaysToLocalDate,
  localWindowToUtcRange,
  type ClinicAppointmentAuditEntry,
  type ClinicAppointmentDetail,
  type ClinicAppointmentsQuery,
  type ClinicAppointmentSummary,
} from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { formatBookingReference } from './booking-reference';
import { DOCTOR_NOTIFICATION_SELECT } from './doctor-notification-email';

export {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
} from './clinic-appointments.errors';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CLINIC_APPT_SUMMARY_SELECT = {
  id: true,
  status: true,
  paymentMode: true,
  paymentStatus: true,
  pricePaise: true,
  visitType: true,
  startsAt: true,
  endsAt: true,
  patient: { select: { name: true, email: true, phone: true } },
  doctor: { select: { id: true, specialty: true, user: { select: { name: true } } } },
  branch: { select: { id: true, name: true, city: true } },
  service: { select: { id: true, name: true } },
  payments: { select: { id: true, status: true, amountPaise: true, refundedPaise: true } },
} as const;

export const CLINIC_APPT_DETAIL_SELECT = {
  ...CLINIC_APPT_SUMMARY_SELECT,
  doctorId: true,
  reason: true,
  createdAt: true,
  updatedAt: true,
  clinic: { select: { name: true, timezone: true } },
  branch: { select: { id: true, name: true, city: true, address: true, phone: true } },
  service: { select: { id: true, name: true, category: true } },
  doctor: { select: { id: true, ...DOCTOR_NOTIFICATION_SELECT } },
} as const;

export type ClinicApptSummaryRow = Prisma.AppointmentGetPayload<{
  select: typeof CLINIC_APPT_SUMMARY_SELECT;
}>;
export type ClinicApptDetailRow = Prisma.AppointmentGetPayload<{
  select: typeof CLINIC_APPT_DETAIL_SELECT;
}>;

export function buildAppointmentsWhere(
  clinicId: string,
  timezone: string,
  query: ClinicAppointmentsQuery,
): Prisma.AppointmentWhereInput {
  const startsAt: Prisma.DateTimeFilter = {};
  if (query.dateFrom) startsAt.gte = localWindowToUtcRange(query.dateFrom, 0, 0, timezone).startUtc;
  if (query.dateTo) {
    startsAt.lt = localWindowToUtcRange(
      addDaysToLocalDate(query.dateTo, 1),
      0,
      0,
      timezone,
    ).startUtc;
  }

  const orSearch: Prisma.AppointmentWhereInput[] = [];
  if (query.search) {
    const term = query.search;
    if (UUID_REGEX.test(term)) orSearch.push({ id: term });
    orSearch.push(
      { patient: { name: { contains: term, mode: 'insensitive' } } },
      { patient: { email: { contains: term, mode: 'insensitive' } } },
      { patient: { phone: { contains: term, mode: 'insensitive' } } },
      { service: { name: { contains: term, mode: 'insensitive' } } },
      { doctor: { user: { name: { contains: term, mode: 'insensitive' } } } },
    );
  }

  return {
    clinicId,
    ...(query.branchId ? { branchId: query.branchId } : {}),
    ...(query.doctorId ? { doctorId: query.doctorId } : {}),
    ...(query.serviceId ? { serviceId: query.serviceId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.visitType ? { visitType: query.visitType } : {}),
    ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
    ...(startsAt.gte || startsAt.lt ? { startsAt } : {}),
    ...(orSearch.length > 0 ? { OR: orSearch } : {}),
  };
}

export async function loadRefundRequiredPaymentIds(
  tx: Pick<Prisma.TransactionClient, 'auditLog'>,
  clinicId: string,
  paymentIds: readonly string[],
): Promise<Set<string>> {
  if (paymentIds.length === 0) return new Set();
  const logs = await tx.auditLog.findMany({
    where: {
      clinicId,
      action: 'appointment.refund_required',
      entity: 'payment',
      entityId: { in: [...paymentIds] },
    },
    select: { entityId: true },
  });
  return new Set(logs.map((row) => row.entityId));
}

export function serializeAppointmentSummary(
  row: ClinicApptSummaryRow,
  refundPaymentIds: ReadonlySet<string>,
): ClinicAppointmentSummary {
  const refundRequired = row.payments.some((p) => refundPaymentIds.has(p.id));
  return {
    id: row.id,
    bookingReference: formatBookingReference(row.id),
    status: row.status,
    paymentMode: row.paymentMode,
    paymentStatus: row.paymentStatus,
    pricePaise: row.pricePaise,
    currency: 'INR',
    visitType: row.visitType,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    patient: row.patient,
    doctor: { id: row.doctor.id, name: row.doctor.user.name, specialty: row.doctor.specialty },
    branch: row.branch,
    service: row.service,
    refundRequired,
  };
}

export function serializeAppointmentDetail(
  row: ClinicApptDetailRow,
  refundPaymentIds: ReadonlySet<string>,
  auditLogs: Array<{
    id: string;
    action: string;
    actorUserId: string | null;
    createdAt: Date;
    details: Prisma.JsonValue;
  }>,
): ClinicAppointmentDetail {
  const refundedPaise = row.payments.reduce((sum, p) => sum + p.refundedPaise, 0);
  const auditHistory: ClinicAppointmentAuditEntry[] = auditLogs.map((log) => {
    const detailsObj =
      typeof log.details === 'object' && log.details !== null && !Array.isArray(log.details)
        ? (log.details as Record<string, unknown>)
        : null;
    const reason = typeof detailsObj?.reason === 'string' ? detailsObj.reason : null;
    return {
      id: log.id,
      action: log.action,
      actorType: log.actorUserId ? 'staff' : 'patient_or_system',
      createdAt: log.createdAt.toISOString(),
      reason,
    };
  });

  return {
    ...serializeAppointmentSummary(row, refundPaymentIds),
    branch: row.branch,
    service: row.service,
    doctor: {
      id: row.doctor.id,
      name: row.doctor.user.name,
      specialty: row.doctor.specialty,
      slotMinutes: row.doctor.slotMinutes,
    },
    refundedPaise,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    auditHistory,
  };
}
