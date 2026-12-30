'use client';

import type { ClinicAppointmentSummary } from '@clivora/shared';
import { Eye } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getAppointmentErrorMessage } from '@/features/appointments/services/appointment-errors';
import {
  formatAppointmentDateTime,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '@/features/appointments/utils/appointment-display.utils';

type DoctorUpcomingAppointmentsProps = {
  appointments: ClinicAppointmentSummary[];
  clinicTimezone: string;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onSelectAppointment: (appointmentId: string) => void;
};

export function DoctorUpcomingAppointments({
  appointments,
  clinicTimezone,
  isLoading,
  isError,
  error,
  onRetry,
  onSelectAppointment,
}: DoctorUpcomingAppointmentsProps) {
  return (
    <section className="space-y-4 rounded-lg border border-border bg-surface p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-text-primary">
            Upcoming confirmed appointments
          </h2>
          <p className="text-xs text-text-secondary">Next bookings assigned to you.</p>
        </div>
        <Link
          href="/doctor/appointments"
          className="text-xs font-medium text-brand hover:underline"
        >
          See all
        </Link>
      </div>

      {isLoading && appointments.length === 0 ? (
        <p className="text-sm text-text-secondary">Loading upcoming appointments…</p>
      ) : isError && appointments.length === 0 ? (
        <div className="space-y-3">
          <Alert variant="danger">{getAppointmentErrorMessage(error)}</Alert>
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : appointments.length === 0 ? (
        <p className="text-sm text-text-secondary">No upcoming confirmed appointments.</p>
      ) : (
        <ul className="divide-y divide-border">
          {appointments.map((appt) => (
            <li key={appt.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-text-primary">
                  {appt.patient?.name ?? 'Guest hold'} · {appt.service.name}
                </p>
                <p className="text-xs text-text-secondary">
                  {formatAppointmentDateTime(appt.startsAt, clinicTimezone)} ·{' '}
                  {VISIT_TYPE_LABELS[appt.visitType]} · {appt.branch.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[appt.status]}`}
                >
                  {STATUS_LABELS[appt.status]}
                </span>
                <button
                  type="button"
                  aria-label={`View details for ${appt.patient?.name ?? 'guest hold'}`}
                  title="View appointment details"
                  onClick={() => onSelectAppointment(appt.id)}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-text-secondary transition-colors hover:border-brand/40 hover:bg-brand-subtle/60 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Eye size={15} strokeWidth={1.85} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
