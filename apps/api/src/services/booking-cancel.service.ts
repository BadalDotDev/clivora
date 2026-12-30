import type { CancelManagedBookingInput, CancelManagedBookingResponse } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { throwCancelConflictError } from './booking-cancel.helpers';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import {
  isManageableStatus,
  isManageTokenExpired,
  MANAGED_APPT_SELECT,
  MANAGED_CLINIC_SELECT,
  toManagedBookingDetails,
} from './booking-manage.helpers';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  CancellationWindowClosedError,
  PaidPaymentRecordMissingError,
} from './booking.errors';
import {
  buildCancelledDoctorJob,
  deliverDoctorNotificationEmail,
  DOCTOR_NOTIFICATION_SELECT,
} from './doctor-notification-email';
import type { EmailMessage } from './email.service';
import { hashHoldToken, verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';
import { defaultRefundBoundary, type RefundBoundary } from './time-off.helpers';
import { cancelAppointmentVideo } from './video-consultation.helpers';

const MS_PER_HOUR = 60 * 60 * 1000;
const DEFAULT_CANCEL_REASON = 'Cancelled by patient.';

type BookingCancelServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  refundBoundary?: RefundBoundary;
  now?: () => Date;
};

/**
 * Cancels a confirmed appointment strictly within the clinic resolved from `clinicSlug`.
 * Acquires locks in global order (clinic FOR SHARE -> doctor FOR UPDATE) before checking
 * policy, transitioning state atomically, recording audit logs, and flagging paid online
 * payments via the existing refund boundary (without executing any refund).
 */
export function createBookingCancelService({
  prisma,
  emailService,
  refundBoundary = defaultRefundBoundary,
  now = () => new Date(),
}: BookingCancelServiceDependencies) {
  return {
    async cancelBookingByManageToken(
      input: CancelManagedBookingInput,
    ): Promise<CancelManagedBookingResponse> {
      const clinic = await prisma.clinic.findUnique({
        where: { slug: input.clinicSlug },
        select: { id: true },
      });
      if (!clinic) {
        verifyHoldTokenHash(input.manageToken, null);
        throw new PublicResourceNotFoundError('Appointment not found.');
      }

      const tokenHash = hashHoldToken(input.manageToken);
      const initialAppt = await prisma.appointment.findFirst({
        where: { clinicId: clinic.id, manageTokenHash: tokenHash },
        select: { id: true, doctorId: true, manageTokenHash: true, manageTokenExpiresAt: true },
      });

      const initialValid = verifyHoldTokenHash(
        input.manageToken,
        initialAppt?.manageTokenHash ?? null,
      );
      if (
        !initialAppt ||
        !initialValid ||
        isManageTokenExpired(initialAppt.manageTokenExpiresAt, now())
      ) {
        throw new PublicResourceNotFoundError('Appointment not found.');
      }

      const cancelReason = input.reason ?? DEFAULT_CANCEL_REASON;

      const { response, doctorJob } = await prisma.$transaction(async (tx) => {
        await lockClinicAndDoctorByIds(tx, clinic.id, initialAppt.doctorId);
        const currentTime = now();

        const appt = await tx.appointment.findUnique({
          where: { id_clinicId: { id: initialAppt.id, clinicId: clinic.id } },
          select: {
            ...MANAGED_APPT_SELECT,
            doctorId: true,
            doctor: { select: DOCTOR_NOTIFICATION_SELECT },
            clinic: { select: MANAGED_CLINIC_SELECT },
            payments: { where: { status: 'paid' }, select: { id: true, amountPaise: true } },
          },
        });

        const tokenValid = verifyHoldTokenHash(input.manageToken, appt?.manageTokenHash ?? null);
        if (
          !appt ||
          appt.doctorId !== initialAppt.doctorId ||
          !tokenValid ||
          isManageTokenExpired(appt.manageTokenExpiresAt, currentTime) ||
          !isManageableStatus(appt.status)
        ) {
          throw new PublicResourceNotFoundError('Appointment not found.');
        }

        if (appt.status === 'cancelled') {
          throw new BookingAlreadyCancelledError();
        }
        if (appt.status !== 'confirmed') {
          throw new BookingNotCancellableError();
        }

        const hasStarted = currentTime.getTime() >= appt.startsAt.getTime();
        const cutoffMs = appt.startsAt.getTime() - appt.clinic.cancellationHours * MS_PER_HOUR;
        if (hasStarted || currentTime.getTime() > cutoffMs) {
          throw new CancellationWindowClosedError();
        }
        if (appt.paymentStatus === 'paid' && appt.payments.length === 0) {
          throw new PaidPaymentRecordMissingError();
        }

        const updated = await tx.appointment.updateMany({
          where: {
            id: appt.id,
            clinicId: clinic.id,
            doctorId: appt.doctorId,
            status: 'confirmed',
            manageTokenHash: appt.manageTokenHash,
            manageTokenExpiresAt: { gt: currentTime },
          },
          data: {
            status: 'cancelled',
            reason: cancelReason,
          },
        });
        if (updated.count !== 1) {
          const latest = await tx.appointment.findUnique({
            where: { id_clinicId: { id: appt.id, clinicId: clinic.id } },
            select: { status: true, manageTokenHash: true, manageTokenExpiresAt: true },
          });
          throwCancelConflictError(latest, input.manageToken, currentTime);
        }

        const refundRequired = appt.payments.length > 0;
        await cancelAppointmentVideo(tx, clinic.id, appt.id, currentTime);
        await tx.auditLog.create({
          data: {
            clinicId: clinic.id,
            actorUserId: null,
            action: 'appointment.cancelled_by_patient',
            entity: 'appointment',
            entityId: appt.id,
            details: {
              reason: cancelReason,
              paymentMode: appt.paymentMode,
              paymentStatus: appt.paymentStatus,
              refundRequired,
            },
          },
        });

        for (const payment of appt.payments) {
          await refundBoundary.recordRefundRequired(tx, {
            clinicId: clinic.id,
            actorUserId: null,
            appointmentId: appt.id,
            paymentId: payment.id,
            amountPaise: payment.amountPaise,
            reason: cancelReason,
          });
        }

        return {
          response: {
            appointment: {
              ...toManagedBookingDetails(appt.clinic, appt, 'cancelled'),
              status: 'cancelled' as const,
            },
            refundRequired,
          },
          doctorJob: buildCancelledDoctorJob(clinic.id, appt, refundRequired),
        };
      });

      await deliverDoctorNotificationEmail({ prisma, emailService, job: doctorJob });
      return response;
    },
  };
}
