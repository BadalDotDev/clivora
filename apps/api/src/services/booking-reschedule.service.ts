import type {
  RescheduleManagedBookingInput,
  RescheduleManagedBookingResponse,
  RescheduleSlotsRequest,
  RescheduleSlotsResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { isManageableStatus, isManageTokenExpired } from './booking-manage.helpers';
import { listRescheduleSlotsRecord } from './booking-reschedule-slots';
import {
  assertReschedulableState,
  buildRescheduleResponse,
  RESCHEDULE_APPT_SELECT,
  resolveReplacementSlots,
  throwRescheduleConflictError,
  validateRescheduleEligibility,
  type RescheduleTxOutcome,
} from './booking-reschedule.helpers';
import { RescheduleConflictError } from './booking.errors';
import {
  buildRescheduledDoctorJob,
  deliverDoctorNotificationEmail,
} from './doctor-notification-email';
import type { EmailMessage } from './email.service';
import { computeManageTokenExpiresAt, hashHoldToken, verifyHoldTokenHash } from './hold-token';
import {
  expireStaleHolds,
  isExclusionViolationError,
  PublicResourceNotFoundError,
  SlotUnavailableError,
} from './slot-hold.helpers';

type BookingRescheduleServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  now?: () => Date;
};

/**
 * Lists replacement slots and reschedules confirmed appointments atomically in place.
 * Preserves appointment ID, booking reference, patient, management token hash, payment
 * fields, existing Payment rows, and confirmationEmailSentAt.
 */
export function createBookingRescheduleService({
  prisma,
  emailService,
  now = () => new Date(),
}: BookingRescheduleServiceDependencies) {
  return {
    listRescheduleSlots(input: RescheduleSlotsRequest): Promise<RescheduleSlotsResponse> {
      return listRescheduleSlotsRecord(prisma, input, now);
    },

    async rescheduleBookingByManageToken(
      input: RescheduleManagedBookingInput,
    ): Promise<RescheduleManagedBookingResponse> {
      const expectedStartsAt = new Date(input.expectedStartsAt);
      const requestedStartsAt = new Date(input.newStartsAt);
      const requestedIso = requestedStartsAt.toISOString();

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

      let outcome: RescheduleTxOutcome;
      try {
        outcome = await prisma.$transaction(async (tx) => {
          await lockClinicAndDoctorByIds(tx, clinic.id, initialAppt.doctorId);
          const currentTime = now();

          const appt = await tx.appointment.findUnique({
            where: { id_clinicId: { id: initialAppt.id, clinicId: clinic.id } },
            select: RESCHEDULE_APPT_SELECT,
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

          assertReschedulableState(appt, currentTime);
          if (expectedStartsAt.getTime() !== appt.startsAt.getTime()) {
            throw new RescheduleConflictError();
          }

          if (requestedStartsAt.getTime() === appt.startsAt.getTime()) {
            return {
              response: buildRescheduleResponse(appt, appt.startsAt, appt.endsAt, false),
              doctorJob: null,
            };
          }

          await validateRescheduleEligibility(tx, clinic.id, appt);
          await expireStaleHolds(tx, clinic.id, appt.doctorId, currentTime);

          const available = await resolveReplacementSlots(tx, clinic.id, appt, currentTime);
          if (!available.some((slot) => slot.startsAt === requestedIso)) {
            throw new SlotUnavailableError();
          }

          const newEndsAt = new Date(
            requestedStartsAt.getTime() + appt.doctor.slotMinutes * 60_000,
          );
          const updated = await tx.appointment.updateMany({
            where: {
              id: appt.id,
              clinicId: clinic.id,
              doctorId: appt.doctorId,
              status: 'confirmed',
              manageTokenHash: appt.manageTokenHash,
              manageTokenExpiresAt: { gt: currentTime },
              startsAt: appt.startsAt,
              endsAt: appt.endsAt,
            },
            data: {
              startsAt: requestedStartsAt,
              endsAt: newEndsAt,
              manageTokenExpiresAt: computeManageTokenExpiresAt(newEndsAt),
            },
          });
          if (updated.count !== 1) {
            const latest = await tx.appointment.findUnique({
              where: { id_clinicId: { id: appt.id, clinicId: clinic.id } },
              select: { status: true, manageTokenHash: true, manageTokenExpiresAt: true },
            });
            throwRescheduleConflictError(latest, input.manageToken, currentTime);
          }

          await tx.auditLog.create({
            data: {
              clinicId: clinic.id,
              actorUserId: null,
              action: 'appointment.rescheduled_by_patient',
              entity: 'appointment',
              entityId: appt.id,
              details: {
                previousStartsAt: appt.startsAt.toISOString(),
                previousEndsAt: appt.endsAt.toISOString(),
                newStartsAt: requestedIso,
                newEndsAt: newEndsAt.toISOString(),
                paymentMode: appt.paymentMode,
                paymentStatus: appt.paymentStatus,
              },
            },
          });

          return {
            response: buildRescheduleResponse(appt, requestedStartsAt, newEndsAt, true),
            doctorJob: buildRescheduledDoctorJob(clinic.id, appt, requestedStartsAt),
          };
        });
      } catch (error) {
        if (isExclusionViolationError(error)) {
          throw new SlotUnavailableError();
        }
        throw error;
      }

      if (outcome.doctorJob) {
        await deliverDoctorNotificationEmail({ prisma, emailService, job: outcome.doctorJob });
      }
      return outcome.response;
    },
  };
}
