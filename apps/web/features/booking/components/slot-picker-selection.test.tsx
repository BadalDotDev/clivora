// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingKeys } from '../queries/booking-keys';
import { listPublicSlots } from '../services/booking.service';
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

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('SlotPicker selection reset and stale-slot handling', () => {
  it('resets active date to the first available date when booking criteria change', async () => {
    listSlotsMock.mockResolvedValue(twoDaySlotsResponse);
    const { client, rerender } = renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={null}
        onSelectSlot={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tue, 16 Jun' })).toBeTruthy();
    });
    await userEvent.click(screen.getByRole('button', { name: 'Tue, 16 Jun' }));
    expect(screen.getByRole('button', { name: 'Tue, 16 Jun' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    // Switch doctor while keeping the same two-day response: active date must reset to Mon, 15 Jun.
    rerender(
      <QueryClientProvider client={client}>
        <SlotPicker
          clinicSlug={slotClinicSlug}
          selection={{ ...fullSlotSelection, doctorId: doctorB }}
          selectedSlot={null}
          onSelectSlot={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(listSlotsMock).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('button', { name: 'Mon, 15 Jun' }).getAttribute('aria-pressed')).toBe(
        'true',
      );
    });
    expect(screen.getByRole('button', { name: 'Tue, 16 Jun' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('notifies parent and warns when selected slot disappears after a successful refetch', async () => {
    const onSelectedSlotUnavailable = vi.fn();
    const client = createSlotPickerQueryClient();
    listSlotsMock
      .mockResolvedValueOnce(twoDaySlotsResponse)
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [slotDay1Morning] });

    renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={slotDay2Afternoon}
        onSelectSlot={vi.fn()}
        onSelectedSlotUnavailable={onSelectedSlotUnavailable}
      />,
      client,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mon, 15 Jun' })).toBeTruthy();
    });
    expect(onSelectedSlotUnavailable).not.toHaveBeenCalled();

    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => {
      expect(onSelectedSlotUnavailable).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText(/previously selected time is no longer available/i)).toBeTruthy();
  });

  it('does not invalidate selected slot on transient refetch error or when slot remains', async () => {
    const onSelectedSlotUnavailable = vi.fn();
    const client = createSlotPickerQueryClient();
    listSlotsMock
      .mockResolvedValueOnce(twoDaySlotsResponse)
      .mockRejectedValueOnce(new Error('network blip'))
      .mockResolvedValueOnce(twoDaySlotsResponse);

    renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={slotDay2Afternoon}
        onSelectSlot={vi.fn()}
        onSelectedSlotUnavailable={onSelectedSlotUnavailable}
      />,
      client,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tue, 16 Jun' })).toBeTruthy();
    });

    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => {
      expect(screen.getByText(/Unable to refresh time slots/i)).toBeTruthy();
    });
    expect(onSelectedSlotUnavailable).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.queryByText(/Unable to refresh time slots/i)).toBeNull();
    });
    expect(onSelectedSlotUnavailable).not.toHaveBeenCalled();
  });

  it('notifies parent and shows empty state when refetch returns no slots', async () => {
    const onSelectedSlotUnavailable = vi.fn();
    const client = createSlotPickerQueryClient();
    listSlotsMock
      .mockResolvedValueOnce(twoDaySlotsResponse)
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [] });

    renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={slotDay2Afternoon}
        onSelectSlot={vi.fn()}
        onSelectedSlotUnavailable={onSelectedSlotUnavailable}
      />,
      client,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tue, 16 Jun' })).toBeTruthy();
    });

    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => {
      expect(onSelectedSlotUnavailable).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/No available time slots right now/i)).toBeTruthy();
    });
    expect(screen.getByText(/previously selected time is no longer available/i)).toBeTruthy();
  });
});
