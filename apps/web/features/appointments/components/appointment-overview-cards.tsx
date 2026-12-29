'use client';

import type { ClinicAppointmentOverview } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { getAppointmentErrorMessage } from '../services/appointment-errors';

type AppointmentOverviewCardsProps = {
  overview: ClinicAppointmentOverview | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
};

export function AppointmentOverviewCards({
  overview,
  isLoading,
  isError,
  error,
}: AppointmentOverviewCardsProps) {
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
    {
      label: 'Refund review',
      value: overview?.pendingRefundReviews,
      accent: (overview?.pendingRefundReviews ?? 0) > 0,
    },
  ];

  return (
    <section
      aria-label="Appointment overview"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className={`rounded-lg border bg-surface px-4 py-3 ${
            card.accent ? 'border-warning/40' : 'border-border'
          }`}
        >
          <p className="text-xs font-medium text-text-secondary">{card.label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-text-primary">
            {isLoading && card.value === undefined ? '—' : (card.value ?? 0)}
          </p>
        </div>
      ))}
    </section>
  );
}
