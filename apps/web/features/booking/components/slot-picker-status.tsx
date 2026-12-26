'use client';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getBookingErrorMessage } from '../services/booking-errors';

export type SlotPickerStatusProps = {
  isPending: boolean;
  isError: boolean;
  hasLoaded: boolean;
  isRefreshing: boolean;
  isEmpty: boolean;
  showStaleWarning: boolean;
  error: unknown;
  disabled: boolean;
  onRetry: () => void;
};

export function SlotPickerStatus({
  isPending,
  isError,
  hasLoaded,
  isRefreshing,
  isEmpty,
  showStaleWarning,
  error,
  disabled,
  onRetry,
}: SlotPickerStatusProps) {
  return (
    <>
      {isPending && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-border bg-surface p-5 text-sm text-text-secondary"
        >
          Loading available time slots…
        </div>
      )}

      {isError && !hasLoaded && (
        <Alert variant="danger" className="flex flex-wrap items-center justify-between gap-3">
          <span>{getBookingErrorMessage(error)}</span>
          <Button variant="outline" size="sm" disabled={disabled || isRefreshing} onClick={onRetry}>
            {isRefreshing ? 'Retrying…' : 'Try again'}
          </Button>
        </Alert>
      )}

      {isError && hasLoaded && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Unable to refresh time slots. Showing the last loaded availability.{' '}
            {getBookingErrorMessage(error)}
          </span>
          <Button variant="outline" size="sm" disabled={disabled || isRefreshing} onClick={onRetry}>
            {isRefreshing ? 'Refreshing…' : 'Try again'}
          </Button>
        </Alert>
      )}

      {showStaleWarning && (
        <Alert variant="warning">
          Your previously selected time is no longer available. Please choose another slot.
        </Alert>
      )}

      {hasLoaded && isEmpty && (
        <div
          role="status"
          className="rounded-lg border border-border bg-surface p-5 text-center text-sm"
        >
          <p className="font-medium text-text-primary">No available time slots right now.</p>
          <p className="mt-1 text-text-secondary">
            Try another doctor or branch, or refresh to check again.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={disabled || isRefreshing}
            onClick={onRetry}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      )}
    </>
  );
}
