'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/page-loader';
import { usePublicClinicsQuery } from '../hooks/use-public-booking-queries';
import { getBookingErrorMessage } from '../services/booking-errors';
import { ClinicDirectoryCard } from './clinic-directory-card';
import { ClinicDirectoryFilters, type ClinicPaymentFilter } from './clinic-directory-filters';

export function ClinicDirectory() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<ClinicPaymentFilter>('all');

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);

  const clinicsQuery = usePublicClinicsQuery(
    debouncedSearch || cityFilter ? { search: debouncedSearch, city: cityFilter } : undefined,
  );
  const hasLoaded = clinicsQuery.data !== undefined;
  const clinics = clinicsQuery.data?.clinics ?? [];
  const [knownCities, setKnownCities] = useState<string[]>([]);

  useEffect(() => {
    const incoming = clinicsQuery.data?.cities;
    if (incoming && incoming.length > 0) setKnownCities(incoming);
  }, [clinicsQuery.data?.cities]);

  const availableCities = knownCities.length > 0 ? knownCities : (clinicsQuery.data?.cities ?? []);
  const isRefreshing = clinicsQuery.isFetching;
  const hasActiveQuery = Boolean(search.trim() || cityFilter || paymentFilter !== 'all');

  const filteredClinics = useMemo(
    () =>
      paymentFilter === 'all'
        ? clinics
        : clinics.filter((clinic) => clinic.paymentMode === paymentFilter),
    [clinics, paymentFilter],
  );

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

      {hasLoaded && (clinics.length > 0 || hasActiveQuery) && (
        <ClinicDirectoryFilters
          search={search}
          cityFilter={cityFilter}
          paymentFilter={paymentFilter}
          availableCities={availableCities}
          onSearchChange={setSearch}
          onCityChange={setCityFilter}
          onPaymentChange={setPaymentFilter}
        />
      )}

      {clinicsQuery.isPending && <PageLoader label="Loading available clinics…" />}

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

      {hasLoaded && clinics.length === 0 && !hasActiveQuery && (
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

      {hasLoaded && hasActiveQuery && filteredClinics.length === 0 && (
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
              setDebouncedSearch('');
              setCityFilter('');
              setPaymentFilter('all');
            }}
          >
            Clear filters
          </Button>
        </div>
      )}

      {hasLoaded && filteredClinics.length > 0 && (
        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {filteredClinics.map((clinic, index) => (
            <ClinicDirectoryCard key={clinic.slug} clinic={clinic} index={index} />
          ))}
        </ul>
      )}
    </div>
  );
}
