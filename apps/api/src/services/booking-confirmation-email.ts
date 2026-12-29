import { getLocalDateTimeParts, type VisitType } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { buildAppointmentIcs } from './calendar-ics';
import type { EmailMessage } from './email.service';

export type BookingConfirmationEmailJob = {
  clinicId: string;
  appointmentId: string;
  recipientEmail: string;
  clinicName: string;
  clinicTimezone: string;
  doctorLabel: string;
  serviceName: string;
  visitType: VisitType;
  branchName: string;
  branchAddress: string;
  branchCity: string;
  startsAt: Date;
  endsAt: Date;
  pricePaise: number;
  paymentStatus: 'due_at_clinic' | 'paid';
};

export function formatClinicLocalTime(date: Date, timeZone: string): string {
  const p = getLocalDateTimeParts(date, timeZone);
  const hh = String(p.hour).padStart(2, '0');
  const mm = String(p.minute).padStart(2, '0');
  return `${p.date} ${hh}:${mm} (${timeZone})`;
}

function formatInrPaise(pricePaise: number): string {
  const rupees = Math.floor(pricePaise / 100);
  const paise = pricePaise % 100;
  return paise === 0 ? `INR ${rupees}` : `INR ${rupees}.${String(paise).padStart(2, '0')}`;
}

/**
 * Post-commit confirmation email delivery with RFC 5545 `.ics` attachment.
 * Never throws so an already-confirmed booking cannot appear failed or roll back.
 * Marks `confirmationEmailSentAt` only when Brevo accepts delivery; failures
 * increment `confirmationEmailAttempts` and remain eligible for retry.
 */
export async function deliverBookingConfirmationEmail(params: {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  job: BookingConfirmationEmailJob;
  now: Date;
}): Promise<boolean> {
  const { prisma, emailService, job, now } = params;
  const icsContent = buildAppointmentIcs({
    appointmentId: job.appointmentId,
    clinicName: job.clinicName,
    clinicTimezone: job.clinicTimezone,
    doctorLabel: job.doctorLabel,
    serviceName: job.serviceName,
    visitType: job.visitType,
    branchName: job.branchName,
    branchAddress: job.branchAddress,
    branchCity: job.branchCity,
    startsAt: job.startsAt,
    endsAt: job.endsAt,
    generatedAt: now,
    paymentStatus: job.paymentStatus,
  });

  const locationLine =
    job.visitType === 'virtual'
      ? 'Location: Online video consultation'
      : `Location: ${job.branchName}, ${job.branchAddress}, ${job.branchCity}`;

  try {
    await emailService.sendEmail({
      to: job.recipientEmail,
      subject: `Appointment confirmed - ${job.clinicName}`,
      text: [
        `Your appointment with ${job.clinicName} is confirmed.`,
        '',
        `Doctor: ${job.doctorLabel}`,
        `Service: ${job.serviceName}`,
        `Time: ${formatClinicLocalTime(job.startsAt, job.clinicTimezone)}`,
        locationLine,
        `Fee: ${formatInrPaise(job.pricePaise)} (${job.paymentStatus === 'paid' ? 'Paid in test mode' : 'Pay at clinic'})`,
        '',
        'A calendar invite (appointment.ics) is attached.',
        'Portfolio demo booking - synthetic data only.',
      ].join('\n'),
      attachments: [
        {
          name: 'appointment.ics',
          contentBase64: Buffer.from(icsContent, 'utf8').toString('base64'),
        },
      ],
    });

    await prisma.appointment.updateMany({
      where: {
        id: job.appointmentId,
        clinicId: job.clinicId,
        confirmationEmailSentAt: null,
      },
      data: {
        confirmationEmailSentAt: now,
        confirmationEmailAttempts: { increment: 1 },
      },
    });
    return true;
  } catch (error) {
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    console.error('[booking-confirm] confirmation_email_failed', {
      appointmentId: job.appointmentId,
      errorName,
    });
    await prisma.appointment
      .updateMany({
        where: { id: job.appointmentId, clinicId: job.clinicId, confirmationEmailSentAt: null },
        data: { confirmationEmailAttempts: { increment: 1 } },
      })
      .catch(() => {});
    await prisma.auditLog
      .create({
        data: {
          clinicId: job.clinicId,
          actorUserId: null,
          action: 'booking.confirmation_email_failed',
          entity: 'appointment',
          entityId: job.appointmentId,
          details: { errorName },
        },
      })
      .catch(() => {});
    return false;
  }
}
