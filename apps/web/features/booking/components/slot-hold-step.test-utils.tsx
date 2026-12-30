import type { PublicHoldWithTokenResponse } from '@clivora/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { expect } from 'vitest';
import {
  selectionTestClinic,
  testBranchA,
  testDoctorA,
  testServiceGeneral,
} from './selection-step.test-utils';
import { slotDay1Morning } from './slot-picker.test-utils';

export const fakeHoldToken = 'a1b2c3d4'.repeat(8);
export const fakeHoldId = '990e8400-e29b-41d4-a716-446655440000';
export const fakeHoldId2 = '880e8400-e29b-41d4-a716-446655440000';

export const holdTestClinic = selectionTestClinic;
export const holdTestSlot = { ...slotDay1Morning, branchId: testBranchA };

export function buildTestHoldResponse(
  holdExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  id = fakeHoldId,
): PublicHoldWithTokenResponse {
  return {
    hold: {
      id,
      doctorId: testDoctorA,
      branchId: testBranchA,
      serviceId: testServiceGeneral,
      visitType: 'in_clinic',
      startsAt: holdTestSlot.startsAt,
      endsAt: holdTestSlot.endsAt,
      status: 'held',
      holdExpiresAt,
      pricePaise: 50000,
      paymentMode: 'pay_at_clinic',
    },
    holdToken: fakeHoldToken,
  };
}

export function createHoldTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: 0 },
    },
  });
}

export function wrapWithQueryClient(ui: ReactNode, client = createHoldTestClient()) {
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

export async function selectFullBookingAndSlot() {
  await userEvent.click(screen.getByRole('radio', { name: /Main Branch/i }));
  await userEvent.click(screen.getByRole('radio', { name: /General Consultation/i }));
  const visitGroup = screen.getByRole('radiogroup', { name: 'Visit type' });
  await userEvent.click(within(visitGroup).getByRole('radio', { name: /In-clinic visit/i }));
  await userEvent.click(screen.getByRole('button', { name: /Dr\. Asha/i }));
  await waitFor(() => {
    expect(screen.getByRole('button', { name: '09:30 – 10:00' })).toBeTruthy();
  });
  await userEvent.click(screen.getByRole('button', { name: '09:30 – 10:00' }));
}
