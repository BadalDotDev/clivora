'use client';

import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { usePublicClinicsQuery } from '../hooks/use-public-booking-queries';
import { getBookingErrorMessage } from '../services/booking-errors';
import { getPaymentModeLabel } from '../utils/booking-selection.utils';

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function ClinicDirectory() {
  const clinicsQuery = usePublicClinicsQuery();
  const hasLoaded = clinicsQuery.data !== undefined;
  const clinics = clinicsQuery.data?.clinics ?? [];
  const isRefreshing = clinicsQuery.isFetching;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
          Book an appointment
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-text-secondary sm:text-base">
          Choose a clinic below to view available doctors, services, and time slots. No patient
          account is required.
        </p>
      </header>

      {clinicsQuery.isPending && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-border bg-surface p-6 text-sm text-text-secondary shadow-sm"
        >
          Loading available clinics. The demo server may take a moment to wake up.
        </div>
      )}

      {clinicsQuery.isError && !hasLoaded && (
        <Alert variant="danger" className="flex flex-wrap items-center justify-between gap-3">
          <span>{getBookingErrorMessage(clinicsQuery.error)}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => {
              void clinicsQuery.refetch();
            }}
          >
            {isRefreshing ? 'Retrying…' : 'Try again'}
          </Button>
        </Alert>
      )}

      {clinicsQuery.isError && hasLoaded && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Unable to refresh clinics. Showing the last loaded list.{' '}
            {getBookingErrorMessage(clinicsQuery.error)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => {
              void clinicsQuery.refetch();
            }}
          >
            {isRefreshing ? 'Refreshing…' : 'Try again'}
          </Button>
        </Alert>
      )}

      {hasLoaded && clinics.length === 0 && (
        <div
          role="status"
          className="rounded-lg border border-border bg-surface p-6 text-center shadow-sm"
        >
          <p className="text-sm font-medium text-text-primary">No clinics are open for booking.</p>
          <p className="mt-1 text-sm text-text-secondary">
            Check back later or refresh to check for newly available clinics.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            disabled={isRefreshing}
            onClick={() => {
              void clinicsQuery.refetch();
            }}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      )}

      {hasLoaded && clinics.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {clinics.map((clinic) => (
            <li
              key={clinic.slug}
              className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="text-lg font-semibold text-text-primary">{clinic.name}</h2>
                  {clinic.isDemo && (
                    <span className="inline-flex items-center rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-medium text-brand">
                      Demo clinic
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-text-secondary sm:text-sm">
                  <div>
                    <dt className="sr-only">Availability</dt>
                    <dd>
                      {pluralize(clinic.branchCount, 'branch', 'branches')} ·{' '}
                      {pluralize(clinic.doctorCount, 'doctor')}
                    </dd>
                  </div>
                  <div>
                    <dt className="sr-only">Services</dt>
                    <dd>{pluralize(clinic.serviceCount, 'service')}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">Payment mode</dt>
                    <dd className="font-medium text-text-primary">
                      {getPaymentModeLabel(clinic.paymentMode)}
                    </dd>
                  </div>
                  <div>
                    <dt className="sr-only">Time zone</dt>
                    <dd>{clinic.timezone}</dd>
                  </div>
                </dl>
              </div>

              <div className="flex justify-end pt-1">
                <Link
                  href={`/book/${encodeURIComponent(clinic.slug)}`}
                  aria-label={`Select clinic ${clinic.name}`}
                  className="inline-flex h-10 items-center justify-center rounded-md bg-brand px-4 text-sm font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Select clinic
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
