import type { AppointmentPaymentStatus } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { formatClinicLocalTime } from './booking-confirmation-email';
import type {
  DoctorNotificationEmailJob,
  DoctorNotificationRecipient,
} from './doctor-notification-jobs';
import type { EmailMessage } from './email.service';

export {
  buildCancelledDoctorJob,
  buildConfirmedDoctorJob,
  buildRescheduledDoctorJob,
  DOCTOR_NOTIFICATION_SELECT,
  DOCTOR_NOTIFICATION_USER_SELECT,
  toDoctorRecipient,
  type DoctorNotificationEmailJob,
  type DoctorNotificationRecipient,
} from './doctor-notification-jobs';

type SkipReason = 'doctor_inactive' | 'user_inactive' | 'clinic_mismatch' | 'missing_email';

export function resolveDoctorEmail(
  clinicId: string,
  recipient: DoctorNotificationRecipient,
): { ok: true; email: string } | { ok: false; reason: SkipReason } {
  if (!recipient.doctorIsActive) return { ok: false, reason: 'doctor_inactive' };
  if (!recipient.userIsActive) return { ok: false, reason: 'user_inactive' };
  if (recipient.userClinicId !== clinicId) return { ok: false, reason: 'clinic_mismatch' };
  const email = recipient.email?.trim() ?? '';
  if (!email) return { ok: false, reason: 'missing_email' };
  return { ok: true, email };
}

function formatPaymentSummary(status: AppointmentPaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'Paid (test mode)';
    case 'due_at_clinic':
      return 'Pay at clinic';
    case 'refunded':
      return 'Refunded';
    case 'failed':
      return 'Failed';
    case 'pending':
      return 'Pending';
  }
}

export function buildDoctorNotificationEmail(job: DoctorNotificationEmailJob): {
  subject: string;
  text: string;
} {
  const ref = job.appointmentId.slice(0, 8).toUpperCase();
  const visitLabel = job.visitType === 'virtual' ? 'Virtual video consultation' : 'In-clinic';
  const locationLine =
    job.visitType === 'virtual'
      ? 'Location: Online video consultation'
      : `Location: ${job.branchName}, ${job.branchCity}`;
  const paymentLine = `Payment: ${formatPaymentSummary(job.paymentStatus)}`;

  if (job.event === 'confirmed') {
    return {
      subject: `New appointment booked - ${job.clinicName}`,
      text: [
        `A new appointment has been confirmed at ${job.clinicName}.`,
        '',
        `Booking reference: ${ref}`,
        `Service: ${job.serviceName}`,
        `Visit type: ${visitLabel}`,
        locationLine,
        `Time: ${formatClinicLocalTime(job.startsAt, job.clinicTimezone)}`,
        paymentLine,
        '',
        'Portfolio demo notification - synthetic data only.',
      ].join('\n'),
    };
  }

  if (job.event === 'cancelled') {
    const actor = job.cancelledBy === 'clinic' ? 'by the clinic' : 'by the patient';
    return {
      subject: `Appointment cancelled - ${job.clinicName}`,
      text: [
        `An appointment at ${job.clinicName} has been cancelled ${actor}.`,
        '',
        `Booking reference: ${ref}`,
        `Service: ${job.serviceName}`,
        `Visit type: ${visitLabel}`,
        locationLine,
        `Original time: ${formatClinicLocalTime(job.startsAt, job.clinicTimezone)}`,
        paymentLine,
        ...(job.refundRequired
          ? ['Refund status: Refund review required (no refund has been processed).']
          : []),
        '',
        'Portfolio demo notification - synthetic data only.',
      ].join('\n'),
    };
  }

  return {
    subject: `Appointment rescheduled - ${job.clinicName}`,
    text: [
      `An appointment at ${job.clinicName} has been rescheduled by the patient.`,
      '',
      `Booking reference: ${ref}`,
      `Service: ${job.serviceName}`,
      `Visit type: ${visitLabel}`,
      locationLine,
      `Previous time: ${formatClinicLocalTime(job.previousStartsAt, job.clinicTimezone)}`,
      `New time: ${formatClinicLocalTime(job.newStartsAt, job.clinicTimezone)}`,
      paymentLine,
      '',
      'Portfolio demo notification - synthetic data only.',
    ].join('\n'),
  };
}

/**
 * Best-effort post-commit doctor notification delivery via Brevo.
 * Never throws, never logs recipient email addresses or bodies, and swallows
 * audit-log write errors so completed booking operations cannot appear failed.
 */
export async function deliverDoctorNotificationEmail(params: {
  prisma: Pick<PrismaClient, 'auditLog'>;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  job: DoctorNotificationEmailJob;
}): Promise<boolean> {
  const { prisma, emailService, job } = params;
  const resolved = resolveDoctorEmail(job.clinicId, job.recipient);
  if (!resolved.ok) {
    console.warn('[doctor-notify] doctor_email_skipped', {
      appointmentId: job.appointmentId,
      event: job.event,
      reason: resolved.reason,
    });
    return false;
  }

  const { subject, text } = buildDoctorNotificationEmail(job);
  try {
    await emailService.sendEmail({ to: resolved.email, subject, text });
    return true;
  } catch (error) {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    console.error('[doctor-notify] doctor_email_failed', {
      appointmentId: job.appointmentId,
      event: job.event,
      errorName,
    });
    await prisma.auditLog
      .create({
        data: {
          clinicId: job.clinicId,
          actorUserId: null,
          action: 'booking.doctor_email_failed',
          entity: 'appointment',
          entityId: job.appointmentId,
          details: {
            event: job.event,
            errorName,
            ...(job.event === 'rescheduled' ? { newStartsAt: job.newStartsAt.toISOString() } : {}),
          },
        },
      })
      .catch(() => {});
    return false;
  }
}
