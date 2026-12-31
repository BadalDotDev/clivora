import type { ClinicAppointmentDetail } from '@clivora/shared';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import {
  formatAppointmentDateTime,
  PAYMENT_MODE_LABELS,
  VISIT_TYPE_LABELS,
} from '../utils/appointment-display.utils';

export function AppointmentDetailFields({
  appointment,
  timezone,
}: {
  appointment: ClinicAppointmentDetail;
  timezone: string;
}) {
  const rows: ReadonlyArray<[string, string]> = [
    ['Time', `${formatAppointmentDateTime(appointment.startsAt, timezone)} (${timezone})`],
    ['Visit type', VISIT_TYPE_LABELS[appointment.visitType]],
    [
      'Patient',
      appointment.patient
        ? `${appointment.patient.name} · ${appointment.patient.email} · ${appointment.patient.phone}`
        : 'Unconfirmed hold (no patient yet)',
    ],
    [
      'Doctor',
      `${appointment.doctor.name ?? appointment.doctor.specialty} (${appointment.doctor.specialty})`,
    ],
    ['Branch', `${appointment.branch.name}, ${appointment.branch.city}`],
    ['Service', appointment.service.name],
    ['Payment mode', PAYMENT_MODE_LABELS[appointment.paymentMode]],
    [
      'Fee / Refunded',
      `${formatPaiseAsInr(appointment.pricePaise)} / ${formatPaiseAsInr(appointment.refundedPaise)}`,
    ],
  ];

  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs font-medium text-text-secondary">{label}</dt>
          <dd className="mt-0.5 text-text-primary">{value}</dd>
        </div>
      ))}
      {appointment.reason && (
        <div className="sm:col-span-2">
          <dt className="text-xs font-medium text-text-secondary">Reason</dt>
          <dd className="mt-0.5 text-text-primary">{appointment.reason}</dd>
        </div>
      )}
    </dl>
  );
}
