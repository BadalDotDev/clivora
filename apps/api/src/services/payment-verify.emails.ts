import type { PrismaClient } from '../../generated/prisma/client';
import {
  deliverBookingConfirmationEmail,
  type BookingConfirmationEmailJob,
} from './booking-confirmation-email';
import type { VerifiedHoldContext } from './booking-hold.helpers';
import {
  buildConfirmedDoctorJob,
  deliverDoctorNotificationEmail,
  type DoctorNotificationEmailJob,
} from './doctor-notification-email';
import type { EmailMessage } from './email.service';
import type { VerifyApptRow } from './payment-verify.persistence';

export function buildOnlineEmailJob(
  ctx: VerifiedHoldContext,
  appt: VerifyApptRow,
  recipientEmail: string,
): BookingConfirmationEmailJob {
  return {
    clinicId: ctx.clinicId,
    appointmentId: appt.id,
    recipientEmail,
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
    paymentStatus: 'paid',
  };
}

export function buildOnlineDoctorJob(
  ctx: VerifiedHoldContext,
  appt: VerifyApptRow,
): DoctorNotificationEmailJob {
  return buildConfirmedDoctorJob(ctx, appt, 'paid');
}

export async function deliverOnlineConfirmationEmails(params: {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  emailJob: BookingConfirmationEmailJob;
  doctorJob: DoctorNotificationEmailJob;
  now: Date;
}): Promise<void> {
  await deliverBookingConfirmationEmail({
    prisma: params.prisma,
    emailService: params.emailService,
    job: params.emailJob,
    now: params.now,
  });
  await deliverDoctorNotificationEmail({
    prisma: params.prisma,
    emailService: params.emailService,
    job: params.doctorJob,
  });
}

export function buildConfirmedOnlineEmails(
  ctx: VerifiedHoldContext,
  appt: VerifyApptRow,
  recipientEmail: string,
): { emailJob: BookingConfirmationEmailJob; doctorJob: DoctorNotificationEmailJob } {
  return {
    emailJob: buildOnlineEmailJob(ctx, appt, recipientEmail),
    doctorJob: buildOnlineDoctorJob(ctx, appt),
  };
}
