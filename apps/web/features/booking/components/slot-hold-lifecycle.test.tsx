// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingKeys } from '../queries/booking-keys';
import { createPublicHold, listPublicSlots, releasePublicHold } from '../services/booking.service';
import { twoDaySlotsResponse } from './slot-picker.test-utils';
import { SlotHoldStep } from './slot-hold-step';
import {
  buildTestHoldResponse,
  createHoldTestClient,
  fakeHoldId,
  fakeHoldId2,
  fakeHoldToken,
  holdTestClinic,
  holdTestSlot,
  selectFullBookingAndSlot,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return {
    ...actual,
    listPublicSlots: vi.fn(),
    createPublicHold: vi.fn(),
    releasePublicHold: vi.fn(),
  };
});

const listSlotsMock = vi.mocked(listPublicSlots);
const createHoldMock = vi.mocked(createPublicHold);
const releaseHoldMock = vi.mocked(releasePublicHold);

beforeEach(() => {
  vi.clearAllMocks();
  listSlotsMock.mockResolvedValue({ ...twoDaySlotsResponse, slots: [holdTestSlot] });
  releaseHoldMock.mockResolvedValue({ status: 'released' });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('SlotHoldStep countdown, expiry, and release lifecycle', () => {
  it('displays countdown, expires hold without calling release, and shows expiry message', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const startMs = Date.parse('2026-06-15T04:00:00.000Z');
    vi.setSystemTime(startMs);
    createHoldMock.mockResolvedValueOnce(
      buildTestHoldResponse(new Date(startMs + 120_000).toISOString()),
    );
    const onHoldCleared = vi.fn();

    render(
      wrapWithQueryClient(<SlotHoldStep clinic={holdTestClinic} onHoldCleared={onHoldCleared} />),
    );
    await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy());
    fireEvent.click(screen.getByRole('radio', { name: /Main Branch/i }));
    fireEvent.click(screen.getByRole('radio', { name: /General Consultation/i }));
    const visitGroup = screen.getByRole('radiogroup', { name: 'Visit type' });
    fireEvent.click(within(visitGroup).getByRole('radio', { name: /In-clinic visit/i }));
    fireEvent.click(screen.getByRole('button', { name: /Dr\. Asha/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: '09:30 – 10:00' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: '09:30 – 10:00' }));
    fireEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));

    await waitFor(() => expect(screen.getByTestId('hold-countdown').textContent).toBe('02:00'));

    act(() => {
      vi.advanceTimersByTime(120_000);
    });

    await waitFor(() => {
      expect(onHoldCleared).toHaveBeenCalledWith('expired');
      expect(screen.getByText(/temporary hold has expired/i)).toBeTruthy();
    });
    expect(screen.queryByTestId('hold-countdown')).toBeNull();
    expect(screen.queryByRole('button', { name: /Hold slot & continue/i })).toBeNull();
    expect(releaseHoldMock).not.toHaveBeenCalled();
  });

  it('releases active hold on explicit Change slot click', async () => {
    createHoldMock.mockResolvedValueOnce(buildTestHoldResponse());
    const onHoldCleared = vi.fn();

    render(
      wrapWithQueryClient(<SlotHoldStep clinic={holdTestClinic} onHoldCleared={onHoldCleared} />),
    );
    await selectFullBookingAndSlot();
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Change slot' })).toBeTruthy());

    await userEvent.click(screen.getByRole('button', { name: 'Change slot' }));
    await waitFor(() => {
      expect(releaseHoldMock).toHaveBeenCalledWith(fakeHoldId, { holdToken: fakeHoldToken });
      expect(onHoldCleared).toHaveBeenCalledWith('released');
    });
    expect(screen.getByText(/slot hold was released/i)).toBeTruthy();
  });

  it('releases hold when booking criteria or clinic change', async () => {
    createHoldMock.mockResolvedValueOnce(buildTestHoldResponse());
    const onHoldCleared = vi.fn();
    const client = createHoldTestClient();

    const { rerender } = render(
      wrapWithQueryClient(
        <SlotHoldStep clinic={holdTestClinic} onHoldCleared={onHoldCleared} />,
        client,
      ),
    );
    await selectFullBookingAndSlot();
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
    await waitFor(() => expect(screen.getByTestId('hold-countdown')).toBeTruthy());

    await userEvent.click(screen.getByRole('button', { name: /Dermatology/i }));
    await waitFor(() => {
      expect(releaseHoldMock).toHaveBeenCalledTimes(1);
      expect(onHoldCleared).toHaveBeenCalledWith('criteria_changed');
    });

    releaseHoldMock.mockClear();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    createHoldMock.mockResolvedValueOnce(
      buildTestHoldResponse(new Date(Date.now() + 10 * 60 * 1000).toISOString(), fakeHoldId2),
    );
    await userEvent.click(screen.getByRole('button', { name: /Dr\. Asha/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: '09:30 – 10:00' })).toBeTruthy());
    await userEvent.click(screen.getByRole('button', { name: '09:30 – 10:00' }));
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
    await waitFor(() => expect(screen.getByTestId('hold-countdown')).toBeTruthy());
    invalidateSpy.mockClear();

    rerender(
      wrapWithQueryClient(
        <SlotHoldStep
          clinic={{ ...holdTestClinic, slug: 'other-clinic' }}
          onHoldCleared={onHoldCleared}
        />,
        client,
      ),
    );
    await waitFor(() => {
      expect(releaseHoldMock).toHaveBeenCalledWith(fakeHoldId2, { holdToken: fakeHoldToken });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: bookingKeys.slotsAll(holdTestClinic.slug),
      });
    });
  });

  it('does not release hold on unmount or React Strict Mode replay', async () => {
    createHoldMock.mockResolvedValueOnce(buildTestHoldResponse());

    const { unmount } = render(
      <StrictMode>{wrapWithQueryClient(<SlotHoldStep clinic={holdTestClinic} />)}</StrictMode>,
    );
    await selectFullBookingAndSlot();
    await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
    await waitFor(() => expect(screen.getByTestId('hold-countdown')).toBeTruthy());

    unmount();
    expect(releaseHoldMock).not.toHaveBeenCalled();
  });
});
