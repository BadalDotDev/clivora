import { getLocalDateTimeParts, type ManagedBookingDetails } from '@clivora/shared';
import {
  formatClinicDateHeading,
  getVisitTypeLabel,
} from '@/features/booking/utils/booking-selection.utils';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';

const STATUS_STYLES: Record<ManagedBookingDetails['status'], string> = {
  confirmed: 'border-success/30 bg-success-subtle text-success',
  completed: 'border-border bg-surface-muted text-text-secondary',
  cancelled: 'border-danger/30 bg-danger-subtle text-danger',
  no_show: 'border-warning/30 bg-warning-subtle text-warning',
};

const STATUS_LABELS: Record<ManagedBookingDetails['status'], string> = {
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

const PAYMENT_LABELS: Record<ManagedBookingDetails['paymentStatus'], string> = {
  pending: 'Pending',
  due_at_clinic: 'Pay at clinic',
  paid: 'Paid',
  refunded: 'Refunded',
  failed: 'Payment failed',
};

function formatTime(parts: { hour: number; minute: number }): string {
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function ManageBookingSummary({ appointment }: { appointment: ManagedBookingDetails }) {
  const start = getLocalDateTimeParts(new Date(appointment.startsAt), appointment.clinic.timezone);
  const end = getLocalDateTimeParts(new Date(appointment.endsAt), appointment.clinic.timezone);

  return (
    <section
      aria-labelledby="managed-appointment-heading"
      className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[appointment.status]}`}
            >
              {STATUS_LABELS[appointment.status]}
            </span>
            <span className="inline-flex items-center rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-text-secondary">
              {PAYMENT_LABELS[appointment.paymentStatus]}
            </span>
          </div>
          <h2
            id="managed-appointment-heading"
            className="font-display text-2xl font-semibold text-text-primary"
          >
            {appointment.clinic.name}
          </h2>
        </div>

        <div className="rounded-lg border border-border bg-surface-muted px-3.5 py-2 text-right">
          <p className="text-[11px] font-medium uppercase tracking-wide text-text-secondary">
            Booking ref
          </p>
          <p className="font-mono text-base font-semibold text-brand tabular-nums">
            {appointment.bookingReference}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs font-medium text-text-secondary">Doctor &amp; service</dt>
          <dd className="mt-0.5 font-semibold text-text-primary">
            {appointment.doctor.name ?? appointment.doctor.specialty}
          </dd>
          <dd className="text-xs text-text-secondary">{appointment.service.name}</dd>
        </div>

        <div>
          <dt className="text-xs font-medium text-text-secondary">Branch &amp; visit type</dt>
          <dd className="mt-0.5 font-semibold text-text-primary">{appointment.branch.name}</dd>
          <dd className="text-xs text-text-secondary">
            {getVisitTypeLabel(appointment.visitType)}
          </dd>
        </div>

        <div>
          <dt className="text-xs font-medium text-text-secondary">
            Clinic-local time ({appointment.clinic.timezone})
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-semibold text-text-primary tabular-nums sm:text-sm">
            <span className="whitespace-nowrap">{formatClinicDateHeading(start.date)}</span>
            <br />
            <span className="whitespace-nowrap">
              {formatTime(start)}–{formatTime(end)}
            </span>
          </dd>
          <dd className="mt-0.5 text-xs text-text-secondary">
            Fee: {formatPaiseAsInr(appointment.pricePaise)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
