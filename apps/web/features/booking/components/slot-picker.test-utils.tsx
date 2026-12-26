import type { PublicSlotResponse, PublicSlotsResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { BookingSelectionState } from '../utils/booking-wizard.types';

export const slotClinicSlug = 'sunrise-health';

export const fullSlotSelection: BookingSelectionState = {
  branchId: '110e8400-e29b-41d4-a716-446655440000',
  serviceId: 'aa0e8400-e29b-41d4-a716-446655440000',
  visitType: 'in_clinic',
  doctorId: '330e8400-e29b-41d4-a716-446655440000',
};

export const slotDay1Morning: PublicSlotResponse = {
  branchId: fullSlotSelection.branchId,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  localDate: '2026-06-15',
  localStartTime: '09:30',
  localEndTime: '10:00',
};

export const slotDay2Afternoon: PublicSlotResponse = {
  branchId: fullSlotSelection.branchId,
  startsAt: '2026-06-16T09:30:00.000Z',
  endsAt: '2026-06-16T10:00:00.000Z',
  localDate: '2026-06-16',
  localStartTime: '15:00',
  localEndTime: '15:30',
};

export const twoDaySlotsResponse: PublicSlotsResponse = {
  clinicTimezone: 'Asia/Kolkata',
  slotMinutes: 30,
  bufferMinutes: 0,
  slots: [slotDay2Afternoon, slotDay1Morning],
};

export function createSlotPickerQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
}

export function renderWithSlotQuery(ui: ReactNode, client = createSlotPickerQueryClient()) {
  return {
    client,
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
  };
}
