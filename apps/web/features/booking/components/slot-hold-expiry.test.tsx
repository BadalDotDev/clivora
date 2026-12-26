// @vitest-environment jsdom
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPublicHold, releasePublicHold } from '../services/booking.service';
import { HoldBanner } from './hold-banner';
import { testBranchA, testDoctorA, testServiceGeneral } from './selection-step.test-utils';
import {
  buildTestHoldResponse,
  createHoldTestClient,
  fakeHoldId,
  fakeHoldId2,
  holdTestClinic,
  holdTestSlot,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';
import { useSlotHoldFlow } from './use-slot-hold-flow';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, createPublicHold: vi.fn(), releasePublicHold: vi.fn() };
});

const createHoldMock = vi.mocked(createPublicHold);
const releaseHoldMock = vi.mocked(releasePublicHold);

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function setupActiveHold(holdId: string, onHoldCleared: (reason: string) => void) {
  createHoldMock.mockResolvedValueOnce(
    buildTestHoldResponse(new Date(Date.now() + 10 * 60 * 1000).toISOString(), holdId),
  );
  const client = createHoldTestClient();
  const wrapper = ({ children }: { children: ReactNode }) => wrapWithQueryClient(children, client);

  const rendered = renderHook(() => useSlotHoldFlow({ clinic: holdTestClinic, onHoldCleared }), {
    wrapper,
  });

  act(() => {
    rendered.result.current.handleSelectionChange({
      branchId: testBranchA,
      serviceId: testServiceGeneral,
      visitType: 'in_clinic',
      doctorId: testDoctorA,
    });
    rendered.result.current.handleSelectSlot(holdTestSlot);
  });

  await act(async () => {
    await rendered.result.current.handleContinueToHold();
  });

  return rendered;
}

describe('HoldBanner and useSlotHoldFlow stale hold expiry guard', () => {
  it('expires the current hold once, clearing hold and selected slot without releasing', async () => {
    const onHoldCleared = vi.fn();
    const { result } = await setupActiveHold(fakeHoldId, onHoldCleared);

    expect(result.current.activeHold?.hold.id).toBe(fakeHoldId);
    expect(result.current.selectedSlot).toBe(holdTestSlot);

    act(() => {
      result.current.handleHoldExpired(fakeHoldId);
      result.current.handleHoldExpired(fakeHoldId);
    });

    expect(result.current.activeHold).toBeNull();
    expect(result.current.selectedSlot).toBeNull();
    expect(result.current.notice?.message).toMatch(/temporary hold has expired/i);
    expect(onHoldCleared).toHaveBeenCalledTimes(1);
    expect(onHoldCleared).toHaveBeenCalledWith('expired');
    expect(releaseHoldMock).not.toHaveBeenCalled();
  });

  it('ignores a delayed expiry callback for hold A while hold B is active', async () => {
    const onHoldCleared = vi.fn();
    const { result } = await setupActiveHold(fakeHoldId2, onHoldCleared);

    act(() => {
      result.current.handleHoldExpired(fakeHoldId);
    });

    expect(result.current.activeHold?.hold.id).toBe(fakeHoldId2);
    expect(result.current.selectedSlot).toBe(holdTestSlot);
    expect(result.current.notice).toBeNull();
    expect(onHoldCleared).not.toHaveBeenCalled();
    expect(releaseHoldMock).not.toHaveBeenCalled();

    act(() => {
      result.current.handleHoldExpired(fakeHoldId2);
    });

    expect(result.current.activeHold).toBeNull();
    expect(result.current.selectedSlot).toBeNull();
    expect(result.current.notice?.message).toMatch(/temporary hold has expired/i);
    expect(onHoldCleared).toHaveBeenCalledTimes(1);
    expect(onHoldCleared).toHaveBeenCalledWith('expired');
  });

  it('passes the expired hold.id from HoldBanner exactly once across rerenders', async () => {
    const expiredHold = buildTestHoldResponse(
      new Date(Date.now() - 1000).toISOString(),
      fakeHoldId,
    ).hold;
    const onExpired = vi.fn();
    const onRelease = vi.fn();

    const { rerender } = render(
      <HoldBanner hold={expiredHold} onRelease={onRelease} onExpired={onExpired} />,
    );

    await waitFor(() => expect(onExpired).toHaveBeenCalledTimes(1));
    expect(onExpired).toHaveBeenCalledWith(fakeHoldId);

    rerender(<HoldBanner hold={expiredHold} onRelease={onRelease} onExpired={vi.fn()} />);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(onRelease).not.toHaveBeenCalled();
  });
});
