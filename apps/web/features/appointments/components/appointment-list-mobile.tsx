'use client';

import type { ClinicAppointmentSummary } from '@clivora/shared';
import {
  formatAppointmentDateTime,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
} from '../utils/appointment-display.utils';

type AppointmentListMobileProps = {
  appointments: ClinicAppointmentSummary[];
  timezone: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export function AppointmentListMobile({
  appointments,
  timezone,
  selectedId,
  onSelect,
}: AppointmentListMobileProps) {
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
            <p className="text-xs text-text-secondary">
              {appt.service.name} · {appt.doctor.name ?? appt.doctor.specialty} · {appt.branch.name}
            </p>
          </button>
        );
      })}
    </div>
  );
}
