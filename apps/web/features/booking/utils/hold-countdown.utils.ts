import { MIN_PAYMENT_HOLD_REMAINING_SECONDS } from '@clivora/shared';

export type HoldCountdownState = {
  remainingMs: number;
  remainingSeconds: number;
  formatted: string;
  isExpired: boolean;
  isPaymentOrderCutoff: boolean;
};

const PAYMENT_ORDER_CUTOFF_MS = MIN_PAYMENT_HOLD_REMAINING_SECONDS * 1000;

export const EXPIRED_HOLD_COUNTDOWN: HoldCountdownState = {
  remainingMs: 0,
  remainingSeconds: 0,
  formatted: '00:00',
  isExpired: true,
  isPaymentOrderCutoff: false,
};

/**
 * Parses a hold expiry timestamp into epoch milliseconds.
 * Returns `null` for missing, empty, or invalid timestamps.
 */
export function parseHoldExpiryMs(expiresAt: string | Date | null | undefined): number | null {
  if (expiresAt === null || expiresAt === undefined) {
    return null;
  }

  if (expiresAt instanceof Date) {
    const ms = expiresAt.getTime();
    return Number.isFinite(ms) ? ms : null;
  }

  if (typeof expiresAt !== 'string' || expiresAt.trim() === '') {
    return null;
  }

  const ms = Date.parse(expiresAt);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Formats a non-negative integer second count as `MM:SS` (keeps full minutes above one hour).
 */
export function formatCountdownSeconds(totalSeconds: number): string {
  const safeSeconds =
    Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Computes remaining hold time from an expiry timestamp and an injectable clock value.
 * Never creates timers, never stores hold tokens, and clamps expired/invalid inputs to zero.
 */
export function getHoldCountdown(
  expiresAt: string | Date | null | undefined,
  now: number | Date = Date.now(),
): HoldCountdownState {
  const expiryMs = parseHoldExpiryMs(expiresAt);
  const nowMs = now instanceof Date ? now.getTime() : now;

  if (expiryMs === null || !Number.isFinite(nowMs)) {
    return EXPIRED_HOLD_COUNTDOWN;
  }

  const remainingMs = Math.max(0, expiryMs - nowMs);
  if (remainingMs === 0) {
    return EXPIRED_HOLD_COUNTDOWN;
  }

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  return {
    remainingMs,
    remainingSeconds,
    formatted: formatCountdownSeconds(remainingSeconds),
    isExpired: false,
    isPaymentOrderCutoff: remainingMs < PAYMENT_ORDER_CUTOFF_MS,
  };
}
