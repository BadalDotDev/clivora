'use client';

import { useEffect, useState } from 'react';
import {
  EXPIRED_HOLD_COUNTDOWN,
  getHoldCountdown,
  parseHoldExpiryMs,
  type HoldCountdownState,
} from '../utils/hold-countdown.utils';

export type UseHoldCountdownOptions = {
  active?: boolean;
  intervalMs?: number;
};

const DEFAULT_INTERVAL_MS = 1000;

const PENDING_HOLD_COUNTDOWN: HoldCountdownState = {
  remainingMs: 0,
  remainingSeconds: 0,
  formatted: '--:--',
  isExpired: false,
  isPaymentOrderCutoff: false,
};

/**
 * Tracks remaining hold time from an expiry timestamp on a one-second interval.
 * Initializes `nowMs` as `null` for hydration safety, synchronizes in `useEffect`,
 * computes from `Date.now()` instead of decrementing a counter, validates `intervalMs`,
 * stops when expired or inactive, and cleans up timers on unmount or expiry changes.
 */
export function useHoldCountdown(
  expiresAt: string | Date | null | undefined,
  options: UseHoldCountdownOptions = {},
): HoldCountdownState {
  const { active = true, intervalMs = DEFAULT_INTERVAL_MS } = options;
  const safeIntervalMs =
    Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : DEFAULT_INTERVAL_MS;
  const expiryMs = parseHoldExpiryMs(expiresAt);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (!active || expiryMs === null) {
      return;
    }

    const syncNow = () => {
      const current = Date.now();
      setNowMs((prev) =>
        prev !== null && prev >= expiryMs && current >= expiryMs ? prev : current,
      );
      return current;
    };

    if (syncNow() >= expiryMs) {
      return;
    }

    const timerId = setInterval(() => {
      if (syncNow() >= expiryMs) {
        clearInterval(timerId);
      }
    }, safeIntervalMs);

    return () => {
      clearInterval(timerId);
    };
  }, [active, expiryMs, safeIntervalMs]);

  if (!active || expiryMs === null) {
    return EXPIRED_HOLD_COUNTDOWN;
  }

  if (nowMs === null) {
    return PENDING_HOLD_COUNTDOWN;
  }

  return getHoldCountdown(expiresAt, nowMs);
}
