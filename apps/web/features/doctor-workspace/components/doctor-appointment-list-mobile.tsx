'use client';

import type { ClinicAppointmentSummary } from '@clivora/shared';
import {
  formatAppointmentDateTime,
  PAYMENT_BADGE_CLASSES,
  PAYMENT_STATUS_LABELS,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '@/features/appointments/utils/appointment-display.utils';

type DoctorAppointmentListMobileProps = {
  appointments: ClinicAppointmentSummary[];
  timezone: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export function DoctorAppointmentListMobile({
  appointments,
  timezone,
  selectedId,
  onSelect,
}: DoctorAppointmentListMobileProps) {
  return (
    <div className="space-y-3 md:hidden">
      {appointments.map((appt) => {
        const selected = appt.id === selectedId;
        return (
          <button
            key={appt.id}
            type="button"
            onClick={() => onSelect(appt.id)}
            aria-pressed={selected}
            className={`w-full space-y-2 rounded-lg border bg-surface p-4 text-left transition-colors ${
              selected ? 'border-brand bg-brand-subtle/30' : 'border-border'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-text-primary">
                  {appt.patient?.name ?? 'Guest hold'}
                </p>
                <p className="text-xs text-text-secondary">
                  {formatAppointmentDateTime(appt.startsAt, timezone)} · {appt.bookingReference}
                </p>
              </div>
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[appt.status]}`}
              >
                {STATUS_LABELS[appt.status]}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
              <span>
                {appt.service.name} · {VISIT_TYPE_LABELS[appt.visitType]} · {appt.branch.name}
              </span>
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 font-medium ${PAYMENT_BADGE_CLASSES[appt.paymentStatus]}`}
              >
                {PAYMENT_STATUS_LABELS[appt.paymentStatus]}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
