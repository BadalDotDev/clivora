'use client';

import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePublicClinicsQuery } from '../hooks/use-public-booking-queries';
import { getBookingErrorMessage } from '../services/booking-errors';
import { ClinicDirectoryCard } from './clinic-directory-card';

type PaymentFilter = 'all' | 'pay_at_clinic' | 'online_test';

const FILTERS: ReadonlyArray<readonly [PaymentFilter, string]> = [
  ['all', 'All'],
  ['pay_at_clinic', 'Pay at clinic'],
  ['online_test', 'Online (test)'],
];

export function ClinicDirectory() {
  const clinicsQuery = usePublicClinicsQuery();
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const hasLoaded = clinicsQuery.data !== undefined;
  const clinics = clinicsQuery.data?.clinics ?? [];
  const isRefreshing = clinicsQuery.isFetching;

  const filteredClinics = useMemo(() => {
    const query = search.trim().toLowerCase();
    return clinics.filter((clinic) => {
      if (paymentFilter !== 'all' && clinic.paymentMode !== paymentFilter) return false;
      if (!query) return true;
      return (
        clinic.name.toLowerCase().includes(query) ||
        clinic.slug.toLowerCase().includes(query) ||
        clinic.timezone.toLowerCase().includes(query)
      );
    });
  }, [clinics, search, paymentFilter]);

  return (
    <div className="space-y-6">
      <header className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">
          Guest booking · No account required
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          Book an appointment
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-text-secondary sm:text-base">
          Choose a clinic below to view available doctors, services, and time slots. No patient
          account is required.
        </p>
      </header>

      {hasLoaded && clinics.length > 1 && (
        <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search clinic name or timezone"
            aria-label="Search clinics"
            className="sm:max-w-xs"
          />
          <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-border bg-surface p-1">
            {FILTERS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setPaymentFilter(value)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  paymentFilter === value
                    ? 'bg-brand text-brand-foreground'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {clinicsQuery.isPending && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-border bg-surface p-6 text-sm text-text-secondary shadow-sm"
        >
          Loading available clinics…
        </div>
      )}

      {clinicsQuery.isError && !hasLoaded && (
        <Alert variant="danger" className="flex flex-wrap items-center justify-between gap-3">
          <span>{getBookingErrorMessage(clinicsQuery.error)}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => void clinicsQuery.refetch()}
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
            onClick={() => void clinicsQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Try again'}
          </Button>
        </Alert>
      )}

      {hasLoaded && clinics.length === 0 && (
        <div
          role="status"
          className="rounded-xl border border-border bg-surface p-8 text-center shadow-sm"
        >
          <p className="text-sm font-semibold text-text-primary">
            No clinics are open for booking.
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Check back later or refresh to check for newly available clinics.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4 rounded-full"
            disabled={isRefreshing}
            onClick={() => void clinicsQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      )}

      {hasLoaded && clinics.length > 0 && filteredClinics.length === 0 && (
        <div
          role="status"
          className="rounded-xl border border-border bg-surface p-6 text-center shadow-sm"
        >
          <p className="text-sm font-medium text-text-primary">No clinics match your filter.</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 rounded-full"
            onClick={() => {
              setSearch('');
              setPaymentFilter('all');
            }}
          >
            Clear filters
          </Button>
        </div>
      )}

      {hasLoaded && filteredClinics.length > 0 && (
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredClinics.map((clinic) => (
            <ClinicDirectoryCard key={clinic.slug} clinic={clinic} />
          ))}
        </ul>
      )}
    </div>
  );
}
