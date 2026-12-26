// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHoldCountdown } from './use-hold-countdown';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T10:00:00.000Z'));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('useHoldCountdown', () => {
  it('ticks from the actual expiry timestamp and performs no further updates after expiry', () => {
    const expiresAt = '2026-06-15T10:00:03.000Z';
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    const { result } = renderHook(() => useHoldCountdown(expiresAt));

    expect(result.current).toMatchObject({
      remainingSeconds: 3,
      formatted: '00:03',
      isExpired: false,
      isPaymentOrderCutoff: true,
    });

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.formatted).toBe('00:02');

    // Simulate a throttled tab jumping straight past expiry rather than decrementing by 1.
    act(() => {
      vi.setSystemTime(new Date('2026-06-15T10:00:05.000Z'));
      vi.advanceTimersByTime(1000);
    });
    const expiredSnapshot = result.current;
    expect(expiredSnapshot).toMatchObject({
      remainingSeconds: 0,
      formatted: '00:00',
      isExpired: true,
    });
    expect(clearSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current).toBe(expiredSnapshot);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('creates no timers when inactive, missing, invalid, or already expired', () => {
    const setSpy = vi.spyOn(globalThis, 'setInterval');
    const future = '2026-06-15T10:05:00.000Z';

    expect(
      renderHook(() => useHoldCountdown(future, { active: false })).result.current.isExpired,
    ).toBe(true);
    expect(renderHook(() => useHoldCountdown(null)).result.current.formatted).toBe('00:00');
    expect(renderHook(() => useHoldCountdown('not-a-timestamp')).result.current.isExpired).toBe(
      true,
    );
    expect(
      renderHook(() => useHoldCountdown('2026-06-15T09:59:00.000Z')).result.current.isExpired,
    ).toBe(true);

    expect(setSpy).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops timers and clears stale values when active becomes false or expiresAt becomes null', () => {
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    let expiresAt: string | null = '2026-06-15T10:02:00.000Z';
    let active = true;

    const { result, rerender } = renderHook(() => useHoldCountdown(expiresAt, { active }));
    expect(result.current.formatted).toBe('02:00');
    expect(vi.getTimerCount()).toBe(1);

    active = false;
    rerender();
    expect(result.current).toMatchObject({
      remainingSeconds: 0,
      formatted: '00:00',
      isExpired: true,
    });
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    active = true;
    rerender();
    expect(result.current.formatted).toBe('02:00');
    expect(vi.getTimerCount()).toBe(1);

    expiresAt = null;
    rerender();
    expect(result.current).toMatchObject({
      remainingSeconds: 0,
      formatted: '00:00',
      isExpired: true,
    });
    expect(clearSpy).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resets timer on expiresAt change, sanitizes invalid intervalMs, and cleans up on unmount', () => {
    const setSpy = vi.spyOn(globalThis, 'setInterval');
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    let expiresAt = '2026-06-15T10:02:00.000Z';

    const { result, rerender, unmount } = renderHook(() =>
      useHoldCountdown(expiresAt, { intervalMs: 0 }),
    );
    expect(setSpy).toHaveBeenLastCalledWith(expect.any(Function), 1000);
    expect(result.current.formatted).toBe('02:00');

    expiresAt = '2026-06-15T10:00:10.000Z';
    rerender();
    expect(result.current.formatted).toBe('00:10');
    expect(clearSpy).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.formatted).toBe('00:09');

    unmount();
    expect(clearSpy).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});
