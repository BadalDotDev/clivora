import type { PublicClinicSummary } from '@clivora/shared';
import Link from 'next/link';
import { getPaymentModeLabel } from '../utils/booking-selection.utils';

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function ClinicDirectoryCard({ clinic }: { clinic: PublicClinicSummary }) {
  return (
    <li className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-surface p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-text-primary">{clinic.name}</h2>
          {clinic.isDemo && (
            <span className="inline-flex items-center rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-semibold text-text-primary">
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
            <dd className="font-semibold text-text-primary">
              {getPaymentModeLabel(clinic.paymentMode)}
            </dd>
          </div>
          <div>
            <dt className="sr-only">Time zone</dt>
            <dd className="font-mono text-xs tabular-nums">{clinic.timezone}</dd>
          </div>
        </dl>
      </div>

      <div className="flex justify-end border-t border-border/70 pt-3.5">
        <Link
          href={`/book/${encodeURIComponent(clinic.slug)}`}
          aria-label={`Select clinic ${clinic.name}`}
          className="inline-flex h-10 items-center justify-center rounded-full bg-brand px-5 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Select clinic
        </Link>
      </div>
    </li>
  );
}
