import type { PublicClinicSummary } from '@clivora/shared';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { getPaymentModeLabel } from '../utils/booking-selection.utils';
import { getClinicPlaceholderImage } from '../utils/clinic-placeholder-images';

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

type ClinicDirectoryCardProps = {
  clinic: PublicClinicSummary;
  index?: number;
};

export function ClinicDirectoryCard({ clinic, index = 0 }: ClinicDirectoryCardProps) {
  return (
    <li className="group flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-brand">
      <div className="grid h-full grid-cols-1 sm:grid-cols-12">
        <div className="overflow-hidden bg-surface-muted sm:col-span-5">
          <img
            src={getClinicPlaceholderImage(index)}
            alt={`${clinic.name} reception and consultation room`}
            className="h-48 w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02] sm:h-full"
          />
        </div>

        <div className="flex flex-col justify-between gap-4 p-5 sm:col-span-7">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {clinic.isDemo ? (
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-semibold text-text-primary">
                  Demo clinic
                </span>
              ) : (
                <span className="text-xs font-medium text-text-muted">Clinic</span>
              )}
              <span className="font-mono text-xs text-text-secondary tabular-nums">
                {clinic.timezone}
              </span>
            </div>

            <h2 className="font-display text-lg font-semibold text-text-primary">{clinic.name}</h2>

            <dl className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary sm:text-sm">
              <div>
                <dt className="sr-only">Availability</dt>
                <dd>
                  {pluralize(clinic.branchCount, 'branch', 'branches')} ·{' '}
                  {pluralize(clinic.doctorCount, 'doctor')}
                </dd>
              </div>
              <span aria-hidden="true">·</span>
              <div>
                <dt className="sr-only">Services</dt>
                <dd>{pluralize(clinic.serviceCount, 'service')}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-text-primary">
                {getPaymentModeLabel(clinic.paymentMode)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border/60 pt-3">
            <Link
              href={`/book/${encodeURIComponent(clinic.slug)}`}
              aria-label={`Select clinic ${clinic.name}`}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-4 py-2 text-xs font-semibold text-brand-foreground transition-all hover:bg-brand-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <span>Select clinic</span>
              <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}
