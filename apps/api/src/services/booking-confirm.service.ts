import type {
  BookingConfirmation,
  ConfirmBookingInput,
  ConfirmBookingResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  deliverBookingConfirmationEmail,
  type BookingConfirmationEmailJob,
} from './booking-confirmation-email';
import {
  lockClinicAndDoctorByIds,
  resolveVerifiedHold,
  upsertClinicGuestPatient,
} from './booking-hold.helpers';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
  OtpRequiredError,
  PaymentRequiredError,
} from './booking.errors';
import type { EmailMessage } from './email.service';
import {
  computeManageTokenExpiresAt,
  generateHoldToken,
  hashHoldToken,
  verifyHoldTokenHash,
} from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

type BookingConfirmServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  now?: () => Date;
};

export function createBookingConfirmService({
  prisma,
  emailService,
  now = () => new Date(),
}: BookingConfirmServiceDependencies) {
  return {
    async confirmPayAtClinicBooking(input: ConfirmBookingInput): Promise<ConfirmBookingResponse> {
      const ctx = await resolveVerifiedHold(
        prisma,
        input.clinicSlug,
        input.holdId,
        input.holdToken,
      );

      const { booking, emailJob, committedAt } = await prisma.$transaction(async (tx) => {
        await lockClinicAndDoctorByIds(tx, ctx.clinicId, ctx.doctorId);
        const currentTime = now();

        const appt = await tx.appointment.findUnique({
          where: { id_clinicId: { id: input.holdId, clinicId: ctx.clinicId } },
          select: {
            id: true,
            clinicId: true,
            branchId: true,
            doctorId: true,
            serviceId: true,
            visitType: true,
            startsAt: true,
            endsAt: true,
            status: true,
            pricePaise: true,
            paymentMode: true,
            holdExpiresAt: true,
            holdTokenHash: true,
            otpVerifiedAt: true,
            otpVerifiedEmail: true,
            branch: { select: { name: true, address: true, city: true } },
            doctor: { select: { specialty: true, user: { select: { name: true } } } },
            service: { select: { name: true } },
          },
        });

        if (!appt || !verifyHoldTokenHash(input.holdToken, appt.holdTokenHash)) {
          throw new PublicResourceNotFoundError('Hold not found.');
        }
        if (appt.status === 'confirmed') {
          throw new BookingAlreadyConfirmedError();
        }
        if (appt.status === 'held' && (!appt.holdExpiresAt || appt.holdExpiresAt <= currentTime)) {
          await tx.appointment.updateMany({
            where: { id: appt.id, clinicId: ctx.clinicId, status: 'held' },
            data: { status: 'expired' },
          });
          throw new HoldExpiredError();
        }
        if (appt.status !== 'held') {
          throw new HoldNotActiveError();
        }
        if (appt.paymentMode !== 'pay_at_clinic') {
          throw new PaymentRequiredError();
        }
        if (
          !appt.otpVerifiedAt ||
          !appt.otpVerifiedEmail ||
          appt.otpVerifiedEmail !== input.patient.email
        ) {
          throw new OtpRequiredError();
        }

        const patient = await upsertClinicGuestPatient(tx, ctx.clinicId, input.patient);
        const manageToken = generateHoldToken();
        const manageTokenHash = hashHoldToken(manageToken);

        const updated = await tx.appointment.updateMany({
          where: {
            id: appt.id,
            clinicId: ctx.clinicId,
            status: 'held',
            holdExpiresAt: { gt: currentTime },
          },
          data: {
            patientId: patient.id,
            status: 'confirmed',
            holdExpiresAt: null,
            paymentStatus: 'due_at_clinic',
            manageTokenHash,
            manageTokenExpiresAt: computeManageTokenExpiresAt(appt.endsAt),
            confirmationEmailSentAt: null,
          },
        });
        if (updated.count !== 1) {
          throw new BookingAlreadyConfirmedError();
        }

        await tx.auditLog.create({
          data: {
            clinicId: ctx.clinicId,
            actorUserId: null,
            action: 'booking.confirmed',
            entity: 'appointment',
            entityId: appt.id,
            details: {
              paymentMode: 'pay_at_clinic',
              paymentStatus: 'due_at_clinic',
              visitType: appt.visitType,
            },
          },
        });

        const confirmation: BookingConfirmation = {
          appointmentId: appt.id,
          status: 'confirmed',
          branchId: appt.branchId,
          doctorId: appt.doctorId,
          serviceId: appt.serviceId,
          visitType: appt.visitType,
          startsAt: appt.startsAt.toISOString(),
          endsAt: appt.endsAt.toISOString(),
          pricePaise: appt.pricePaise,
          currency: 'INR',
          paymentMode: 'pay_at_clinic',
          paymentStatus: 'due_at_clinic',
          manageToken,
        };

        const job: BookingConfirmationEmailJob = {
          clinicId: ctx.clinicId,
          appointmentId: appt.id,
          recipientEmail: input.patient.email,
          clinicName: ctx.clinicName,
          clinicTimezone: ctx.clinicTimezone,
          doctorLabel: appt.doctor.user.name ?? appt.doctor.specialty,
          serviceName: appt.service.name,
          visitType: appt.visitType,
          branchName: appt.branch.name,
          branchAddress: appt.branch.address,
          branchCity: appt.branch.city,
          startsAt: appt.startsAt,
          endsAt: appt.endsAt,
          pricePaise: appt.pricePaise,
          paymentStatus: 'due_at_clinic',
        };

        return { booking: confirmation, emailJob: job, committedAt: currentTime };
      });

      // Deliver confirmation email only after DB commit; failures never roll back booking.
      await deliverBookingConfirmationEmail({
        prisma,
        emailService,
        job: emailJob,
        now: committedAt,
      });
      return { booking };
    },
  };
}
