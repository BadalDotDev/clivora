import type { createEmailService } from './email.service';
import { getSafeErrorLogMeta } from './email.service';
import { formatBookingReference } from './booking-reference';

export const DOCTOR_POST_APPT_SELECT = {
  id: true,
  clinicId: true,
  doctorId: true,
  status: true,
  startsAt: true,
  clinic: { select: { name: true, timezone: true } },
  branch: { select: { name: true, city: true } },
  service: { select: { name: true } },
  doctor: { select: { specialty: true, user: { select: { name: true } } } },
  patient: { select: { name: true, email: true } },
  consultationNote: true,
  prescription: true,
  feedback: true,
} as const;

export function notifyPrescriptionPublished(
  emailService: ReturnType<typeof createEmailService> | undefined,
  params: { appointmentId: string; clinicName: string; patientEmail: string | null | undefined },
): void {
  if (!emailService || !params.patientEmail) return;
  const ref = formatBookingReference(params.appointmentId);
  void emailService
    .sendEmail({
      to: params.patientEmail,
      subject: `Prescription ready for booking ${ref} · ${params.clinicName}`,
      text: [
        `Your prescription for booking ${ref} at ${params.clinicName} is now available.`,
        'Open the Manage Booking page with your clinic identifier and private token to view or download the PDF.',
        '',
        'Demo notice: Clivora uses synthetic data only. This is not a real medical prescription.',
      ].join('\n'),
    })
    .catch((err) => {
      // Do not log patient emails or prescription content.
      console.error('[prescription] email_delivery_failed', getSafeErrorLogMeta(err));
    });
}
