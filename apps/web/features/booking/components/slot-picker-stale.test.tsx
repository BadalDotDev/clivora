// @vitest-environment jsdom
import type { PublicSlotResponse } from '@clivora/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingKeys } from '../queries/booking-keys';
import { listPublicSlots } from '../services/booking.service';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
import { SlotPicker } from './slot-picker';
import {
  createSlotPickerQueryClient,
  fullSlotSelection,
  renderWithSlotQuery,
  slotClinicSlug,
  slotDay1Morning,
  slotDay2Afternoon,
  twoDaySlotsResponse,
} from './slot-picker.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, listPublicSlots: vi.fn() };
});

const listSlotsMock = vi.mocked(listPublicSlots);
const doctorB = '440e8400-e29b-41d4-a716-446655440000';

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

function StatefulSlotPickerHost({
  initialSlot,
  selection = fullSlotSelection,
  onUnavailable,
}: {
  initialSlot: PublicSlotResponse | null;
  selection?: BookingSelectionState;
  onUnavailable?: () => void;
}) {
  const [slot, setSlot] = useState<PublicSlotResponse | null>(initialSlot);
  return (
    <SlotPicker
      clinicSlug={slotClinicSlug}
      selection={selection}
      selectedSlot={slot}
      onSelectSlot={(next) => setSlot(next)}
      onSelectedSlotUnavailable={() => {
        onUnavailable?.();
        setSlot(null);
      }}
    />
  );
}

describe('SlotPicker stale-slot idempotency and warning persistence', () => {
  it('fires once despite unstable callback identity and repeated refetches, then resets on recovery', async () => {
    const calls = vi.fn();
    const client = createSlotPickerQueryClient();
    listSlotsMock
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [slotDay1Morning] })
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [slotDay1Morning] })
      .mockResolvedValueOnce(twoDaySlotsResponse)
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [slotDay1Morning] });

    const { rerender } = renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={slotDay2Afternoon}
        onSelectSlot={vi.fn()}
        onSelectedSlotUnavailable={() => calls('first')}
      />,
      client,
    );

    await waitFor(() => expect(calls).toHaveBeenCalledTimes(1));

    rerender(
      <QueryClientProvider client={client}>
        <SlotPicker
          clinicSlug={slotClinicSlug}
          selection={fullSlotSelection}
          selectedSlot={slotDay2Afternoon}
          onSelectSlot={vi.fn()}
          onSelectedSlotUnavailable={() => calls('second')}
        />
      </QueryClientProvider>,
    );
    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => {
      expect(listSlotsMock).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/previously selected time is no longer available/i)).toBeTruthy();
    });
    expect(calls).toHaveBeenCalledTimes(1);

    // Slot reappears then disappears again -> notification latch resets and fires once more.
    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => {
      expect(listSlotsMock).toHaveBeenCalledTimes(3);
      expect(screen.queryByText(/previously selected time is no longer available/i)).toBeNull();
    });
    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => expect(calls).toHaveBeenCalledTimes(2));
  });

  it('keeps warning visible after parent clears slot, then clears on new selection or criteria change', async () => {
    const onUnavailable = vi.fn();
    const client = createSlotPickerQueryClient();
    listSlotsMock
      .mockResolvedValueOnce(twoDaySlotsResponse)
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [slotDay1Morning] });

    const { rerender } = renderWithSlotQuery(
      <StatefulSlotPickerHost initialSlot={slotDay2Afternoon} onUnavailable={onUnavailable} />,
      client,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Mon, 15 Jun' })).toBeTruthy());
    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => {
      expect(onUnavailable).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/previously selected time is no longer available/i)).toBeTruthy();
    });

    // Picking a valid slot clears the warning.
    await userEvent.click(screen.getByRole('button', { name: '09:30 – 10:00' }));
    expect(screen.queryByText(/previously selected time is no longer available/i)).toBeNull();
    expect(screen.getByRole('button', { name: '09:30 – 10:00' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    // Trigger stale warning again, then change criteria -> warning clears.
    listSlotsMock.mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [] });
    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() =>
      expect(screen.getByText(/previously selected time is no longer available/i)).toBeTruthy(),
    );
    rerender(
      <QueryClientProvider client={client}>
        <StatefulSlotPickerHost
          initialSlot={null}
          selection={{ ...fullSlotSelection, doctorId: doctorB }}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByText(/previously selected time is no longer available/i)).toBeNull();
  });
});
