import type { PrismaClient } from '../../generated/prisma/client';
import { formatClinicLocalTime } from './booking-confirmation-email';
import type { ClinicApptDetailRow } from './clinic-appointments.helpers';
import {
  buildCancelledDoctorJob,
  deliverDoctorNotificationEmail,
} from './doctor-notification-email';
import type { EmailMessage } from './email.service';

/**
 * Post-commit best-effort patient and doctor notifications for clinic-admin cancellation.
 * Never throws and never claims a refund has been processed.
 */
export async function deliverClinicAdminCancellationEmails(params: {
  prisma: Pick<PrismaClient, 'auditLog'>;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  clinicId: string;
  appt: ClinicApptDetailRow;
  refundRequired: boolean;
}): Promise<void> {
  const { prisma, emailService, clinicId, appt, refundRequired } = params;
  const ref = appt.id.slice(0, 8).toUpperCase();

  if (appt.patient?.email) {
    try {
      await emailService.sendEmail({
        to: appt.patient.email,
        subject: `Appointment cancelled - ${appt.clinic.name}`,
        text: [
          `Your appointment at ${appt.clinic.name} has been cancelled by the clinic.`,
          '',
          `Booking reference: ${ref}`,
          `Service: ${appt.service.name}`,
          `Original time: ${formatClinicLocalTime(appt.startsAt, appt.clinic.timezone)}`,
          ...(refundRequired
            ? ['If you paid online, refund review is required. No refund has been processed yet.']
            : []),
          '',
          'Portfolio demo notification - synthetic data only.',
        ].join('\n'),
      });
    } catch (error) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      console.error('[clinic-appointments] patient_cancel_email_failed', {
        appointmentId: appt.id,
        errorName,
      });
      await prisma.auditLog
        .create({
          data: {
            clinicId,
            actorUserId: null,
            action: 'booking.patient_cancel_email_failed',
            entity: 'appointment',
            entityId: appt.id,
            details: { errorName },
          },
        })
        .catch(() => {});
    }
  }

  const doctorJob = buildCancelledDoctorJob(clinicId, appt, refundRequired, 'clinic');
  await deliverDoctorNotificationEmail({ prisma, emailService, job: doctorJob });
}
