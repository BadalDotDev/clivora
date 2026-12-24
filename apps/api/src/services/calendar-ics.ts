import type { VisitType } from '@clivora/shared';

export type AppointmentIcsInput = {
  appointmentId: string;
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
  generatedAt: Date;
  paymentStatus: 'due_at_clinic' | 'paid';
};

export function escapeIcsText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\r\n', '\\n')
    .replaceAll('\r', '\\n')
    .replaceAll('\n', '\\n');
}

function toIcsUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Generates an RFC 5545 `.ics` calendar event for a confirmed appointment.
 * Excludes patient PII, tokens, and internal clinic/account identifiers.
 */
export function buildAppointmentIcs(input: AppointmentIcsInput): string {
  const summary = `${input.serviceName} with ${input.doctorLabel} - ${input.clinicName}`;
  const location =
    input.visitType === 'virtual'
      ? 'Online video consultation'
      : `${input.branchName}, ${input.branchAddress}, ${input.branchCity}`;
  const description = [
    `Clinic: ${input.clinicName}`,
    `Doctor: ${input.doctorLabel}`,
    `Service: ${input.serviceName}`,
    `Visit type: ${input.visitType === 'virtual' ? 'Virtual consultation' : 'In-clinic visit'}`,
    `Clinic time zone: ${input.clinicTimezone}`,
    `Payment status: ${input.paymentStatus === 'paid' ? 'Paid (test mode)' : 'Pay at clinic'}`,
    'Portfolio demo appointment (synthetic data only).',
  ].join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clivora//Appointment Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${input.appointmentId}@clivora.app`,
    `DTSTAMP:${toIcsUtc(input.generatedAt)}`,
    `DTSTART:${toIcsUtc(input.startsAt)}`,
    `DTEND:${toIcsUtc(input.endsAt)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];

  return lines.join('\r\n');
}
