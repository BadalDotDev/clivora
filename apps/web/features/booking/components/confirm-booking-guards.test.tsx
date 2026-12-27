// @vitest-environment jsdom
import type { ConfirmBookingResponse, GuestPatientInput } from '@clivora/shared';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmPayAtClinicBooking } from '../services/booking.service';
import { ConfirmBookingStep } from './confirm-booking-step';
import { testDoctorA, testServiceGeneral } from './selection-step.test-utils';
import {
  buildTestHoldResponse,
  holdTestClinic,
  holdTestSlot,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, confirmPayAtClinicBooking: vi.fn() };
});

const confirmMock = vi.mocked(confirmPayAtClinicBooking);
const testPatient: GuestPatientInput = {
  name: 'Priya Nair',
  email: 'priya@example.com',
  phone: '+91 98765 43210',
};

function buildConfirmResponse(): ConfirmBookingResponse {
  return {
    booking: {
      appointmentId: '770e8400-e29b-41d4-a716-446655440000',
      status: 'confirmed',
      branchId: holdTestSlot.branchId,
      doctorId: testDoctorA,
      serviceId: testServiceGeneral,
      visitType: 'in_clinic',
      startsAt: holdTestSlot.startsAt,
      endsAt: holdTestSlot.endsAt,
      pricePaise: 50000,
      currency: 'INR',
      paymentMode: 'pay_at_clinic',
      paymentStatus: 'due_at_clinic',
      manageToken: 'f0e1d2c3'.repeat(8),
    },
  };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ConfirmBookingStep guards', () => {
  it('shows online payment handoff without calling confirm endpoint for online_test holds', () => {
    const baseHold = buildTestHoldResponse();
    const onlineHold = {
      ...baseHold,
      hold: { ...baseHold.hold, paymentMode: 'online_test' as const },
    };

    render(
      wrapWithQueryClient(
        <ConfirmBookingStep
          clinic={{ ...holdTestClinic, paymentMode: 'online_test' }}
          activeHold={onlineHold}
          patient={testPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={vi.fn()}
        />,
      ),
    );

    expect(screen.getByText(/Online test payment \(Razorpay test mode\)/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pay & confirm' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm booking' })).toBeNull();
    expect(confirmMock).not.toHaveBeenCalled();
  });

  it('disables confirmation when hold is expired and ignores completion after unmount', async () => {
    const onConfirmed = vi.fn();
    let resolveConfirm!: (value: ConfirmBookingResponse) => void;
    confirmMock.mockReturnValueOnce(
      new Promise<ConfirmBookingResponse>((resolve) => {
        resolveConfirm = resolve;
      }),
    );

    const { rerender, unmount } = render(
      wrapWithQueryClient(
        <ConfirmBookingStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          patient={testPatient}
          isHoldExpired
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );
    expect(screen.getByText(/Your slot hold has expired/i)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Confirm booking' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    rerender(
      wrapWithQueryClient(
        <ConfirmBookingStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          patient={testPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    unmount();
    resolveConfirm(buildConfirmResponse());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onConfirmed).not.toHaveBeenCalled();
  });
});
