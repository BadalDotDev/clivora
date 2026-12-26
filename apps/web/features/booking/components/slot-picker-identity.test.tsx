// @vitest-environment jsdom
import type { PublicSlotResponse } from '@clivora/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listPublicSlots } from '../services/booking.service';
import { SlotPicker } from './slot-picker';
import {
  fullSlotSelection,
  renderWithSlotQuery,
  slotClinicSlug,
  slotDay1Morning,
  twoDaySlotsResponse,
} from './slot-picker.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, listPublicSlots: vi.fn() };
});

const listSlotsMock = vi.mocked(listPublicSlots);
const doctorB = '440e8400-e29b-41d4-a716-446655440000';
const branchB = '220e8400-e29b-41d4-a716-446655440000';

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('SlotPicker slot identity regressions', () => {
  it('rejects a slot with the same startsAt when endsAt differs', async () => {
    const onUnavailable = vi.fn();
    const longerSlot: PublicSlotResponse = {
      ...slotDay1Morning,
      endsAt: '2026-06-15T04:45:00.000Z',
      localEndTime: '10:15',
    };
    listSlotsMock.mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [longerSlot] });

    renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={slotDay1Morning}
        onSelectSlot={vi.fn()}
        onSelectedSlotUnavailable={onUnavailable}
      />,
    );

    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: '09:30 – 10:15' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('rejects a slot with the same timestamps under a different branch', async () => {
    const onUnavailable = vi.fn();
    const otherBranchSlot: PublicSlotResponse = { ...slotDay1Morning, branchId: branchB };
    listSlotsMock.mockResolvedValueOnce({ ...twoDaySlotsResponse, slots: [otherBranchSlot] });

    renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={slotDay1Morning}
        onSelectSlot={vi.fn()}
        onSelectedSlotUnavailable={onUnavailable}
      />,
    );

    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: '09:30 – 10:00' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('does not retain a stale selected slot across criteria change even when timestamp matches', async () => {
    const onUnavailable = vi.fn();
    listSlotsMock.mockResolvedValue(twoDaySlotsResponse);

    const { client, rerender } = renderWithSlotQuery(
      <SlotPicker
        clinicSlug={slotClinicSlug}
        selection={fullSlotSelection}
        selectedSlot={slotDay1Morning}
        onSelectSlot={vi.fn()}
        onSelectedSlotUnavailable={onUnavailable}
      />,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: '09:30 – 10:00' }).getAttribute('aria-pressed'),
      ).toBe('true'),
    );

    rerender(
      <QueryClientProvider client={client}>
        <SlotPicker
          clinicSlug={slotClinicSlug}
          selection={{ ...fullSlotSelection, doctorId: doctorB }}
          selectedSlot={slotDay1Morning}
          onSelectSlot={vi.fn()}
          onSelectedSlotUnavailable={onUnavailable}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: '09:30 – 10:00' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });
});
