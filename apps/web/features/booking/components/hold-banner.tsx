'use client';

import type { PublicHoldResponse } from '@clivora/shared';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import { useHoldCountdown } from '../hooks/use-hold-countdown';

export type HoldBannerProps = {
  hold: PublicHoldResponse;
  isReleasing?: boolean;
  disabled?: boolean;
  onRelease: () => void;
  onExpired: (holdId: string) => void;
};

/**
 * Displays remaining time for an active temporary hold and an explicit release action.
 * Receives only safe `PublicHoldResponse` metadata (never the raw `holdToken`).
 * Does not release holds on unmount or Strict Mode effect replay.
 */
export function HoldBanner({
  hold,
  isReleasing = false,
  disabled = false,
  onRelease,
  onExpired,
}: HoldBannerProps) {
  const countdown = useHoldCountdown(hold.holdExpiresAt, { active: true });
  const expiredNotifiedIdRef = useRef<string | null>(null);
  const onExpiredRef = useRef(onExpired);

  useEffect(() => {
    onExpiredRef.current = onExpired;
  }, [onExpired]);

  useEffect(() => {
    if (!countdown.isExpired || expiredNotifiedIdRef.current === hold.id) {
      return;
    }

    expiredNotifiedIdRef.current = hold.id;
    onExpiredRef.current(hold.id);
  }, [countdown.isExpired, hold.id]);

  const toneClass = countdown.isExpired
    ? 'border-danger/30 bg-danger-subtle text-danger'
    : countdown.isPaymentOrderCutoff
      ? 'border-warning/30 bg-warning-subtle text-warning'
      : 'border-brand/30 bg-brand-subtle/40 text-text-primary';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${toneClass}`}
    >
      <div className="space-y-0.5">
        <p className="font-semibold">
          {countdown.isExpired ? (
            'Your temporary hold has expired'
          ) : (
            <>
              Slot held for{' '}
              <span className="font-mono tabular-nums" data-testid="hold-countdown">
                {countdown.formatted}
              </span>
            </>
          )}
        </p>
        <p className="text-xs text-text-secondary">
          {countdown.isPaymentOrderCutoff && !countdown.isExpired
            ? 'Less than 90 seconds remain. Please continue soon or pick a new time.'
            : `Consultation fee: ${formatPaiseAsInr(hold.pricePaise)}`}
        </p>
      </div>

      <Button
        variant="outline"
        size="sm"
        className="rounded-full"
        disabled={disabled || isReleasing}
        onClick={onRelease}
      >
        {isReleasing ? 'Releasing…' : 'Change slot'}
      </Button>
    </div>
  );
}
