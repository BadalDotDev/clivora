import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getBookingErrorMessage } from '../services/booking-errors';

export const BOOKING_BACK_LINK_CLASS =
  'inline-flex h-9 items-center justify-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

export function BookingWizardLoading() {
  return (
    <section
      role="status"
      aria-live="polite"
      className="rounded-lg border border-border bg-surface p-6 text-sm text-text-secondary shadow-sm"
    >
      Loading clinic details…
    </section>
  );
}

export function BookingWizardError({
  error,
  isRefreshing,
  onRetry,
}: {
  error: unknown;
  isRefreshing: boolean;
  onRetry: () => void;
}) {
  return (
    <section className="space-y-4 rounded-lg border border-border bg-surface p-6 shadow-sm">
      <Alert variant="danger">{getBookingErrorMessage(error)}</Alert>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" disabled={isRefreshing} onClick={onRetry}>
          {isRefreshing ? 'Retrying…' : 'Try again'}
        </Button>
        <Link href="/book" className={BOOKING_BACK_LINK_CLASS}>
          Back to clinics
        </Link>
      </div>
    </section>
  );
}

export function BookingWizardUnavailable({
  clinicName,
  isRefreshing,
  onRefresh,
}: {
  clinicName?: string;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <section
      role="status"
      className="space-y-4 rounded-lg border border-border bg-surface p-6 shadow-sm"
    >
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-text-primary">
          {clinicName ?? 'Clinic unavailable'}
        </h1>
        <p className="text-sm text-text-secondary">
          This clinic currently has no bookable appointments available.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" disabled={isRefreshing} onClick={onRefresh}>
          {isRefreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
        <Link href="/book" className={BOOKING_BACK_LINK_CLASS}>
          Back to clinics
        </Link>
      </div>
    </section>
  );
}
