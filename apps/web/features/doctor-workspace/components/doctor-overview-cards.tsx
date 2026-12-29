'use client';

import type { DoctorAppointmentOverview } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { getAppointmentErrorMessage } from '@/features/appointments/services/appointment-errors';

type DoctorOverviewCardsProps = {
  overview: DoctorAppointmentOverview | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
};

export function DoctorOverviewCards({
  overview,
  isLoading,
  isError,
  error,
}: DoctorOverviewCardsProps) {
  if (isError && !overview) {
    return <Alert variant="danger">{getAppointmentErrorMessage(error)}</Alert>;
  }

  const cards = [
    { label: 'Active today', value: overview?.todayTotalActive },
    { label: 'Confirmed today', value: overview?.todayConfirmed },
    { label: 'Completed today', value: overview?.todayCompleted },
    { label: 'No-show today', value: overview?.todayNoShow },
    { label: 'Cancelled today', value: overview?.todayCancelled },
    { label: 'Upcoming confirmed', value: overview?.upcomingConfirmed },
  ];

  return (
    <section
      aria-label="Doctor appointment overview"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
    >
      {cards.map((card) => (
        <div key={card.label} className="rounded-lg border border-border bg-surface px-4 py-3">
          <p className="text-xs font-medium text-text-secondary">{card.label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-text-primary">
            {isLoading && card.value === undefined ? '—' : (card.value ?? 0)}
          </p>
        </div>
      ))}
    </section>
  );
}
