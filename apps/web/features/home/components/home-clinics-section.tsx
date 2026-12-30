'use client';

import { ArrowRight, Check, Link2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { usePublicClinicsQuery } from '@/features/booking/hooks/use-public-booking-queries';
import { getBookingErrorMessage } from '@/features/booking/services/booking-errors';
import { getPaymentModeLabel } from '@/features/booking/utils/booking-selection.utils';
import { getClinicPlaceholderImage } from '@/features/booking/utils/clinic-placeholder-images';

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
    <section id="clinics" className="border-t border-border bg-background py-12 md:py-16">
      <div className="mx-auto max-w-7xl px-5 md:px-8 lg:px-12">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">
              Clinic Directory
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-text-primary md:text-5xl">
              Explore clinics &amp; open visit types.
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
                className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
              >
                <div className="aspect-[4/3] w-full bg-surface-muted" />
                <div className="space-y-3 p-5">
                  <div className="h-3.5 w-1/3 rounded bg-surface-muted" />
                  <div className="h-5 w-2/3 rounded bg-surface-muted" />
                  <div className="h-4 w-1/2 rounded bg-surface-muted" />
                </div>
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
              className="mt-4 rounded-full"
              onClick={() => void clinicsQuery.refetch()}
            >
              Refresh
            </Button>
          </div>
        )}

        {clinics.length > 0 && (
          <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 lg:grid-cols-3">
            {clinics.slice(0, 6).map((clinic, index) => (
              <article
                key={clinic.slug}
                className="group flex w-[85%] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface transition-all hover:-translate-y-0.5 hover:border-brand sm:w-[68%] md:w-auto"
              >
                <div>
                  <div className="overflow-hidden bg-surface-muted">
                    <img
                      src={getClinicPlaceholderImage(index)}
                      alt={`${clinic.name} reception and consultation area`}
                      className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                  <div className="flex flex-col gap-2.5 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-brand">
                        {clinic.isDemo ? 'Demo Clinic' : 'Public Clinic'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyBookingLink(clinic.slug)}
                        aria-label={`Copy link for ${clinic.name}`}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-muted hover:text-brand"
                      >
                        {copiedSlug === clinic.slug ? (
                          <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                        ) : (
                          <Link2 size={13} strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{copiedSlug === clinic.slug ? 'Copied' : 'Copy link'}</span>
                      </button>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-text-primary">
                      {clinic.name}
                    </h3>
                    <p className="text-sm text-text-secondary">
                      {pluralize(clinic.branchCount, 'branch', 'branches')} ·{' '}
                      {pluralize(clinic.doctorCount, 'doctor')} ·{' '}
                      {pluralize(clinic.serviceCount, 'service')}
                    </p>
                    <p className="font-mono text-xs text-text-muted tabular-nums">
                      {clinic.timezone}
                    </p>
                  </div>
                </div>

                <footer className="flex items-center justify-between gap-3 border-t border-border/60 bg-surface-muted px-5 py-3.5">
                  <div className="flex flex-col">
                    <span className="text-[11px] font-medium text-text-secondary">Payment</span>
                    <span className="font-mono text-xs font-medium text-text-primary">
                      {getPaymentModeLabel(clinic.paymentMode)}
                    </span>
                  </div>
                  <Link
                    href={`/book/${encodeURIComponent(clinic.slug)}`}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-4 py-2 text-xs font-semibold text-brand-foreground transition-all hover:bg-brand-hover active:scale-[0.98]"
                  >
                    <span>Browse Slots</span>
                    <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </footer>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
