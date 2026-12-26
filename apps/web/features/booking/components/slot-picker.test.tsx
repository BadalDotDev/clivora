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

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('SlotPicker', () => {
  it('stays disabled and does not fetch when selection is incomplete', () => {
    renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={{ ...fullSlotSelection, doctorId: '' }}
        selectedSlot={null}
        onSelectSlot={vi.fn()}
      />,
    );

    expect(screen.getByText(/Select a branch, service, visit type, and doctor/i)).toBeTruthy();
    expect(listSlotsMock).not.toHaveBeenCalled();
  });

  it('fetches exact params, displays timezone/duration, switches dates, and returns exact slot object', async () => {
    const onSelectSlot = vi.fn();
    listSlotsMock.mockResolvedValueOnce(twoDaySlotsResponse);

    const { client, rerender } = renderWithSlotQuery(
      <SlotPicker
        clinicSlug="Sunrise-Health"
        selection={fullSlotSelection}
        selectedSlot={slotDay1Morning}
        onSelectSlot={onSelectSlot}
      />,
    );

    expect(screen.getByRole('status').textContent).toContain('Loading available time slots');
    await waitFor(() => {
      expect(screen.getByText('Times shown in Asia/Kolkata · 30 min slot')).toBeTruthy();
    });
    expect(listSlotsMock).toHaveBeenCalledWith(
      {
        clinicSlug: slotClinicSlug,
        branchId: fullSlotSelection.branchId,
        doctorId: fullSlotSelection.doctorId,
        serviceId: fullSlotSelection.serviceId,
        visitType: fullSlotSelection.visitType,
      },
      expect.any(AbortSignal),
    );

    const day1Btn = screen.getByRole('button', { name: 'Mon, 15 Jun' });
    const day2Btn = screen.getByRole('button', { name: 'Tue, 16 Jun' });
    expect(day1Btn.getAttribute('aria-pressed')).toBe('true');

    const selectedSlotBtn = screen.getByRole('button', { name: '09:30 – 10:00' });
    expect(selectedSlotBtn.getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(selectedSlotBtn);
    expect(onSelectSlot).not.toHaveBeenCalled();

    await userEvent.click(day2Btn);
    expect(day2Btn.getAttribute('aria-pressed')).toBe('true');
    const day2SlotBtn = screen.getByRole('button', { name: '15:00 – 15:30' });
    await userEvent.click(day2SlotBtn);
    expect(onSelectSlot).toHaveBeenCalledTimes(1);
    expect(onSelectSlot.mock.calls[0]?.[0]).toBe(slotDay2Afternoon);

    rerender(
      <QueryClientProvider client={client}>
        <SlotPicker
          clinicSlug="Sunrise-Health"
          selection={fullSlotSelection}
          selectedSlot={slotDay2Afternoon}
          onSelectSlot={onSelectSlot}
          disabled
        />
      </QueryClientProvider>,
    );
    expect(
      (screen.getByRole('button', { name: 'Mon, 15 Jun' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: '15:00 – 15:30' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('handles initial error retry, empty refresh, background warning, and disappearing active date', async () => {
    const client = createSlotPickerQueryClient();
    const secret = 'db_secret_error_xyz';
    listSlotsMock
      .mockRejectedValueOnce(new Error(secret))
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [] })
      .mockResolvedValueOnce(twoDaySlotsResponse)
      .mockRejectedValueOnce(new Error(secret))
      .mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [slotDay1Morning] });

    renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={null}
        onSelectSlot={vi.fn()}
      />,
      client,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Something went wrong');
    });
    expect(screen.getByRole('alert').textContent).not.toContain(secret);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.getByText('No available time slots right now.')).toBeTruthy();
    });

    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tue, 16 Jun' })).toBeTruthy();
    });
    await userEvent.click(screen.getByRole('button', { name: 'Tue, 16 Jun' }));

    await client.invalidateQueries({ queryKey: bookingKeys.slotsAll(slotClinicSlug) });
    await waitFor(() => {
      expect(screen.getByText(/Unable to refresh time slots/i)).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: '15:00 – 15:30' })).toBeTruthy();
    expect(screen.getByText(/Unable to refresh time slots/i).textContent).not.toContain(secret);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Tue, 16 Jun' })).toBeNull();
    });
    expect(screen.getByRole('button', { name: 'Mon, 15 Jun' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: '09:30 – 10:00' })).toBeTruthy();
  });
});
