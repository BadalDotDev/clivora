import type { ClinicAppointmentActionResponse } from '@clivora/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { PaidPaymentRecordMissingError } from './booking.errors';
import {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
  CLINIC_APPT_DETAIL_SELECT,
  loadRefundRequiredPaymentIds,
  serializeAppointmentDetail,
  type ClinicApptDetailRow,
} from './clinic-appointments.helpers';
import { defaultRefundBoundary, type RefundBoundary } from './time-off.helpers';
import { syncVideoOnAppointmentTransition } from './video-consultation.helpers';

export type AppointmentTransitionKind = 'complete' | 'no_show' | 'cancel';
export type AppointmentTransitionActor = 'clinic_admin' | 'doctor';

const DEFAULT_ADMIN_CANCEL_REASON = 'Cancelled by clinic admin.';

function getAuditAction(
  actor: AppointmentTransitionActor,
  kind: AppointmentTransitionKind,
): string {
  if (kind === 'cancel') return 'appointment.cancelled_by_clinic_admin';
  if (kind === 'complete') {
    return actor === 'doctor'
      ? 'appointment.completed_by_doctor'
      : 'appointment.completed_by_clinic_admin';
  }
  return actor === 'doctor'
    ? 'appointment.marked_no_show_by_doctor'
    : 'appointment.marked_no_show_by_clinic_admin';
}

export async function loadUpdatedAppointmentDetail(
  tx: Pick<Prisma.TransactionClient, 'appointment' | 'auditLog'>,
  clinicId: string,
  appointmentId: string,
) {
  const updated = await tx.appointment.findUnique({
    where: { id_clinicId: { id: appointmentId, clinicId } },
    select: CLINIC_APPT_DETAIL_SELECT,
  });
  if (!updated) throw new AppointmentNotFoundError();
  const [refundPaymentIds, auditLogs] = await Promise.all([
    loadRefundRequiredPaymentIds(
      tx,
      clinicId,
      updated.payments.map((p) => p.id),
    ),
    tx.auditLog.findMany({
      where: { clinicId, entity: 'appointment', entityId: updated.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, action: true, actorUserId: true, createdAt: true, details: true },
    }),
  ]);
  return serializeAppointmentDetail(updated, refundPaymentIds, auditLogs);
}

/**
 * Atomically transitions a confirmed appointment under global lock order
 * (clinic FOR SHARE -> doctor FOR UPDATE). When `allowedDoctorId` is provided,
 * cross-doctor appointments return `AppointmentNotFoundError` (404) at every check.
 */
export async function runConfirmedAppointmentTransition(params: {
  prisma: PrismaClient;
  clinicId: string;
  actorUserId: string;
  actorRole: AppointmentTransitionActor;
  appointmentId: string;
  kind: AppointmentTransitionKind;
  allowedDoctorId?: string;
  reason?: string;
  refundBoundary?: RefundBoundary;
  now: () => Date;
}): Promise<{
  response: ClinicAppointmentActionResponse;
  cancelledAppt: ClinicApptDetailRow | null;
}> {
  const {
    prisma,
    clinicId,
    actorUserId,
    actorRole,
    appointmentId,
    kind,
    allowedDoctorId,
    reason,
    refundBoundary = defaultRefundBoundary,
    now,
  } = params;

  const initial = await prisma.appointment.findUnique({
    where: { id_clinicId: { id: appointmentId, clinicId } },
    select: { id: true, doctorId: true },
  });
  if (!initial || (allowedDoctorId && initial.doctorId !== allowedDoctorId)) {
    throw new AppointmentNotFoundError();
  }

  const cancelReason = reason ?? DEFAULT_ADMIN_CANCEL_REASON;
  return prisma.$transaction(async (tx) => {
    await lockClinicAndDoctorByIds(tx, clinicId, initial.doctorId);
    const currentTime = now();

    const appt = await tx.appointment.findUnique({
      where: { id_clinicId: { id: appointmentId, clinicId } },
      select: CLINIC_APPT_DETAIL_SELECT,
    });
    if (
      !appt ||
      appt.doctorId !== initial.doctorId ||
      (allowedDoctorId && appt.doctorId !== allowedDoctorId)
    ) {
      throw new AppointmentNotFoundError();
    }
    if (appt.status !== 'confirmed') throw new AppointmentInvalidTransitionError();
    if (
      (kind === 'complete' || kind === 'no_show') &&
      currentTime.getTime() < appt.startsAt.getTime()
    ) {
      throw new AppointmentNotStartedError();
    }

    const paidPayments = appt.payments.filter((p) => p.status === 'paid');
    if (kind === 'cancel' && appt.paymentStatus === 'paid' && paidPayments.length === 0) {
      throw new PaidPaymentRecordMissingError();
    }

    const targetStatus =
      kind === 'complete' ? 'completed' : kind === 'no_show' ? 'no_show' : 'cancelled';
    const updated = await tx.appointment.updateMany({
      where: { id: appt.id, clinicId, doctorId: appt.doctorId, status: 'confirmed' },
      data:
        kind === 'cancel'
          ? { status: 'cancelled', reason: cancelReason }
          : { status: targetStatus },
    });
    if (updated.count !== 1) {
      const latest = await tx.appointment.findUnique({
        where: { id_clinicId: { id: appt.id, clinicId } },
        select: { status: true, doctorId: true },
      });
      if (!latest || (allowedDoctorId && latest.doctorId !== allowedDoctorId)) {
        throw new AppointmentNotFoundError();
      }
      throw new AppointmentInvalidTransitionError();
    }

    const refundRequired = kind === 'cancel' && paidPayments.length > 0;
    await syncVideoOnAppointmentTransition(tx, {
      clinicId,
      appointmentIds: [appt.id],
      targetStatus: kind === 'cancel' ? 'cancelled' : 'ended',
      now: currentTime,
    });
    await tx.auditLog.create({
      data: {
        clinicId,
        actorUserId,
        action: getAuditAction(actorRole, kind),
        entity: 'appointment',
        entityId: appt.id,
        details: {
          previousStatus: 'confirmed',
          newStatus: targetStatus,
          ...(kind === 'cancel' ? { reason: cancelReason, refundRequired } : {}),
        },
      },
    });

    if (kind === 'cancel') {
      for (const payment of paidPayments) {
        await refundBoundary.recordRefundRequired(tx, {
          clinicId,
          actorUserId,
          appointmentId: appt.id,
          paymentId: payment.id,
          amountPaise: payment.amountPaise,
          reason: cancelReason,
        });
      }
    }

    const detail = await loadUpdatedAppointmentDetail(tx, clinicId, appt.id);
    return {
      response: { appointment: detail, refundRequired: detail.refundRequired },
      cancelledAppt: (kind === 'cancel' ? appt : null) as ClinicApptDetailRow | null,
    };
  });
}
