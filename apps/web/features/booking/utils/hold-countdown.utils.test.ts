import { describe, expect, it } from 'vitest';
import {
  EXPIRED_HOLD_COUNTDOWN,
  formatCountdownSeconds,
  getHoldCountdown,
  parseHoldExpiryMs,
} from './hold-countdown.utils';

const expiryIso = '2026-06-15T10:10:00.000Z';
const expiryMs = Date.parse(expiryIso);

describe('hold-countdown.utils', () => {
  it('formats countdown boundaries including zero, single digits, one minute, and over one hour', () => {
    expect(formatCountdownSeconds(-5)).toBe('00:00');
    expect(formatCountdownSeconds(0)).toBe('00:00');
    expect(formatCountdownSeconds(9)).toBe('00:09');
    expect(formatCountdownSeconds(60)).toBe('01:00');
    expect(formatCountdownSeconds(3600)).toBe('60:00');
    expect(formatCountdownSeconds(3665)).toBe('61:05');
    expect(formatCountdownSeconds(Number.NaN)).toBe('00:00');
  });

  it('computes remaining time before expiry, at expiry, and after expiry without negatives', () => {
    expect(getHoldCountdown(expiryIso, expiryMs - 125_000)).toEqual({
      remainingMs: 125_000,
      remainingSeconds: 125,
      formatted: '02:05',
      isExpired: false,
      isPaymentOrderCutoff: false,
    });

    // Sub-second positive remaining time rounds up to 00:01 and flags the < 90s payment cutoff.
    expect(getHoldCountdown(expiryIso, expiryMs - 400)).toEqual({
      remainingMs: 400,
      remainingSeconds: 1,
      formatted: '00:01',
      isExpired: false,
      isPaymentOrderCutoff: true,
    });

    expect(getHoldCountdown(expiryIso, expiryMs - 89_500).isPaymentOrderCutoff).toBe(true);
    expect(getHoldCountdown(expiryIso, expiryMs - 90_000).isPaymentOrderCutoff).toBe(false);
    expect(getHoldCountdown(expiryIso, expiryMs)).toEqual(EXPIRED_HOLD_COUNTDOWN);
    expect(getHoldCountdown(expiryIso, expiryMs + 30_000)).toEqual(EXPIRED_HOLD_COUNTDOWN);
  });

  it('accepts Date instances and handles invalid expiry or clock inputs safely', () => {
    expect(getHoldCountdown(new Date(expiryMs), new Date(expiryMs - 9_000))).toMatchObject({
      remainingSeconds: 9,
      formatted: '00:09',
      isExpired: false,
    });

    for (const invalid of [null, undefined, '', '   ', 'not-a-date', new Date('invalid')]) {
      expect(parseHoldExpiryMs(invalid)).toBeNull();
      expect(getHoldCountdown(invalid, expiryMs)).toEqual(EXPIRED_HOLD_COUNTDOWN);
    }

    expect(getHoldCountdown(expiryIso, Number.NaN)).toEqual(EXPIRED_HOLD_COUNTDOWN);
    expect(getHoldCountdown(expiryIso, new Date('invalid'))).toEqual(EXPIRED_HOLD_COUNTDOWN);
  });
});
