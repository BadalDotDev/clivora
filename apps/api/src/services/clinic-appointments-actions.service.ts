import type {
  CancelClinicAppointmentInput,
  ClinicAppointmentActionResponse,
} from '@clivora/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { PaidPaymentRecordMissingError } from './booking.errors';
import { deliverClinicAdminCancellationEmails } from './clinic-appointments-emails';
import {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
  CLINIC_APPT_DETAIL_SELECT,
  loadRefundRequiredPaymentIds,
  serializeAppointmentDetail,
  type ClinicApptDetailRow,
} from './clinic-appointments.helpers';
import type { EmailMessage } from './email.service';
import { defaultRefundBoundary, type RefundBoundary } from './time-off.helpers';

const DEFAULT_ADMIN_CANCEL_REASON = 'Cancelled by clinic admin.';

type ActionsServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  refundBoundary?: RefundBoundary;
  now?: () => Date;
};

type TransitionKind = 'complete' | 'no_show' | 'cancel';

async function loadUpdatedDetail(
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

export function createClinicAppointmentsActionsService({
  prisma,
  emailService,
  refundBoundary = defaultRefundBoundary,
  now = () => new Date(),
}: ActionsServiceDependencies) {
  async function runTransition(
    clinicId: string,
    actorUserId: string,
    appointmentId: string,
    kind: TransitionKind,
    reason?: string,
  ): Promise<ClinicAppointmentActionResponse> {
    const initial = await prisma.appointment.findUnique({
      where: { id_clinicId: { id: appointmentId, clinicId } },
      select: { id: true, doctorId: true },
    });
    if (!initial) throw new AppointmentNotFoundError();

    const cancelReason = reason ?? DEFAULT_ADMIN_CANCEL_REASON;
    const { response, cancelledAppt } = await prisma.$transaction(async (tx) => {
      await lockClinicAndDoctorByIds(tx, clinicId, initial.doctorId);
      const currentTime = now();

      const appt = await tx.appointment.findUnique({
        where: { id_clinicId: { id: appointmentId, clinicId } },
        select: CLINIC_APPT_DETAIL_SELECT,
      });
      if (!appt || appt.doctorId !== initial.doctorId) throw new AppointmentNotFoundError();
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
          select: { status: true },
        });
        if (!latest) throw new AppointmentNotFoundError();
        throw new AppointmentInvalidTransitionError();
      }

      const refundRequired = kind === 'cancel' && paidPayments.length > 0;
      const action =
        kind === 'complete'
          ? 'appointment.completed_by_clinic_admin'
          : kind === 'no_show'
            ? 'appointment.marked_no_show_by_clinic_admin'
            : 'appointment.cancelled_by_clinic_admin';
      await tx.auditLog.create({
        data: {
          clinicId,
          actorUserId,
          action,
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

      const detail = await loadUpdatedDetail(tx, clinicId, appt.id);
      return {
        response: { appointment: detail, refundRequired: detail.refundRequired },
        cancelledAppt: (kind === 'cancel' ? appt : null) as ClinicApptDetailRow | null,
      };
    });

    if (cancelledAppt) {
      await deliverClinicAdminCancellationEmails({
        prisma,
        emailService,
        clinicId,
        appt: cancelledAppt,
        refundRequired: response.refundRequired,
      });
    }
    return response;
  }

  return {
    cancelAppointment: (
      clinicId: string,
      actorUserId: string,
      id: string,
      input: CancelClinicAppointmentInput,
    ) => runTransition(clinicId, actorUserId, id, 'cancel', input.reason),
    completeAppointment: (clinicId: string, actorUserId: string, id: string) =>
      runTransition(clinicId, actorUserId, id, 'complete'),
    markNoShowAppointment: (clinicId: string, actorUserId: string, id: string) =>
      runTransition(clinicId, actorUserId, id, 'no_show'),
  };
}
