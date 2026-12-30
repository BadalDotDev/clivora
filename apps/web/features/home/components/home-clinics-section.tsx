'use client';

import { ArrowRight, Check, Copy } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { usePublicClinicsQuery } from '@/features/booking/hooks/use-public-booking-queries';
import { getBookingErrorMessage } from '@/features/booking/services/booking-errors';
import { getPaymentModeLabel } from '@/features/booking/utils/booking-selection.utils';

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function HomeClinicsSection() {
  const clinicsQuery = usePublicClinicsQuery();
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const clinics = clinicsQuery.data?.clinics ?? [];

  async function copyBookingLink(slug: string) {
    const path = `/book/${encodeURIComponent(slug)}`;
    const fullUrl = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSlug(slug);
      notify.success('Booking link copied');
      window.setTimeout(() => setCopiedSlug(null), 2200);
    } catch {
      setCopiedSlug(null);
      notify.error('Could not copy booking link');
    }
  }

  return (
    <section id="clinics" className="border-t border-border bg-background py-14 md:py-20">
      <div className="mx-auto max-w-7xl px-5 md:px-8 lg:px-12">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">
              Public clinic directory
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-text-primary md:text-4xl">
              Explore clinics open for booking.
            </h2>
          </div>
          <Link
            href="/book"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-brand hover:underline"
          >
            View all clinics <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>

        {clinicsQuery.isPending && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3" aria-live="polite">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-44 rounded-xl border border-border bg-surface p-5 shadow-sm"
              >
                <div className="h-5 w-2/3 rounded bg-surface-muted" />
                <div className="mt-3 h-4 w-1/2 rounded bg-surface-muted" />
                <div className="mt-10 h-9 w-28 rounded-full bg-surface-muted" />
              </div>
            ))}
          </div>
        )}

        {clinicsQuery.isError && clinics.length === 0 && (
          <Alert variant="danger" className="flex flex-wrap items-center justify-between gap-3">
            <span>{getBookingErrorMessage(clinicsQuery.error)}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={clinicsQuery.isFetching}
              onClick={() => void clinicsQuery.refetch()}
            >
              {clinicsQuery.isFetching ? 'Retrying…' : 'Try again'}
            </Button>
          </Alert>
        )}

        {!clinicsQuery.isPending && !clinicsQuery.isError && clinics.length === 0 && (
          <div className="rounded-xl border border-border bg-surface p-8 text-center shadow-sm">
            <p className="text-sm font-medium text-text-primary">
              No clinics are currently open for booking.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => void clinicsQuery.refetch()}
            >
              Refresh
            </Button>
          </div>
        )}

        {clinics.length > 0 && (
          <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 lg:grid-cols-3">
            {clinics.slice(0, 6).map((clinic) => (
              <article
                key={clinic.slug}
                className="flex w-[86%] shrink-0 snap-start flex-col justify-between gap-5 rounded-xl border border-border bg-surface p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md md:w-auto"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    {clinic.isDemo ? (
                      <span className="inline-flex items-center rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-semibold text-text-primary">
                        Demo clinic
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-text-muted">Public clinic</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyBookingLink(clinic.slug)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border px-2.5 py-1 text-xs font-medium text-text-secondary transition-colors hover:border-brand hover:text-brand"
                    >
                      {copiedSlug === clinic.slug ? (
                        <Check size={12} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <Copy size={12} strokeWidth={1.75} aria-hidden="true" />
                      )}
                      {copiedSlug === clinic.slug ? 'Copied' : 'Copy link'}
                    </button>
                  </div>

                  <div>
                    <h3 className="font-display text-xl font-semibold text-text-primary">
                      {clinic.name}
                    </h3>
                    <p className="mt-1 font-mono text-xs text-text-secondary">{clinic.timezone}</p>
                  </div>

                  <p className="text-sm text-text-secondary">
                    {pluralize(clinic.branchCount, 'branch', 'branches')} ·{' '}
                    {pluralize(clinic.doctorCount, 'doctor')} ·{' '}
                    {pluralize(clinic.serviceCount, 'service')}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3.5">
                  <span className="text-xs font-semibold text-text-primary">
                    {getPaymentModeLabel(clinic.paymentMode)}
                  </span>
                  <Link
                    href={`/book/${encodeURIComponent(clinic.slug)}`}
                    className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-brand px-4 py-2 text-xs font-semibold text-brand-foreground transition-colors hover:bg-brand-hover"
                  >
                    Select clinic →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
