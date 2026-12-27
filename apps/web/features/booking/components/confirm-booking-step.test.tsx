// @vitest-environment jsdom
import type { ConfirmBookingResponse, GuestPatientInput } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { confirmPayAtClinicBooking } from '../services/booking.service';
import { ConfirmBookingStep } from './confirm-booking-step';
import { testDoctorA, testServiceGeneral } from './selection-step.test-utils';
import {
  buildTestHoldResponse,
  fakeHoldId,
  fakeHoldToken,
  holdTestClinic,
  holdTestSlot,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, confirmPayAtClinicBooking: vi.fn() };
});

const confirmMock = vi.mocked(confirmPayAtClinicBooking);
const fakeManageToken = 'f0e1d2c3'.repeat(8);
const fakeAppointmentId = '770e8400-e29b-41d4-a716-446655440000';
const testPatient: GuestPatientInput = {
  name: 'Priya Nair',
  email: 'priya@example.com',
  phone: '+91 98765 43210',
};

function buildConfirmResponse(): ConfirmBookingResponse {
  return {
    booking: {
      appointmentId: fakeAppointmentId,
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
      manageToken: fakeManageToken,
    },
  };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ConfirmBookingStep pay-at-clinic submission', () => {
  it('renders summary and pay-at-clinic guidance, submits exact payload, and prevents duplicates', async () => {
    const onConfirmed = vi.fn();
    let resolveConfirm!: (value: ConfirmBookingResponse) => void;
    confirmMock.mockReturnValueOnce(
      new Promise<ConfirmBookingResponse>((resolve) => {
        resolveConfirm = resolve;
      }),
    );

    const { container } = render(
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

    expect(screen.getByText(/Sunrise Health · Main Branch/i)).toBeTruthy();
    expect(screen.getByText(/Dr\. Asha/i)).toBeTruthy();
    expect(screen.getByText(/General Consultation · In-clinic visit/i)).toBeTruthy();
    expect(screen.getByText(/Payment is due at the clinic/i)).toBeTruthy();
    expect(screen.getByText('Priya Nair')).toBeTruthy();
    expect(confirmMock).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', { name: 'Confirm booking' });
    await userEvent.click(confirmBtn);
    await userEvent.click(confirmBtn);

    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(confirmMock).toHaveBeenCalledWith({
      clinicSlug: holdTestClinic.slug,
      holdId: fakeHoldId,
      holdToken: fakeHoldToken,
      patient: testPatient,
    });
    expect(
      (screen.getByRole('button', { name: 'Confirming booking…' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    const confirmResponse = buildConfirmResponse();
    resolveConfirm(confirmResponse);
    await waitFor(() => {
      expect(onConfirmed).toHaveBeenCalledWith({
        booking: confirmResponse.booking,
        alreadyConfirmed: false,
      });
    });
    expect(container.textContent).not.toContain(fakeHoldToken);
    expect(container.textContent).not.toContain(fakeManageToken);
  });

  it('shows sanitized errors and notifies parent on hold_expired / hold_not_active', async () => {
    const onHoldCleared = vi.fn();
    const secret = 'internal_db_confirm_secret';
    confirmMock
      .mockRejectedValueOnce(new ApiError(500, 'internal_error', { _form: [secret] }))
      .mockRejectedValueOnce(new ApiError(409, 'hold_expired'))
      .mockRejectedValueOnce(new ApiError(409, 'hold_not_active'));

    render(
      wrapWithQueryClient(
        <ConfirmBookingStep
          clinic={holdTestClinic}
          activeHold={buildTestHoldResponse()}
          patient={testPatient}
          onBack={vi.fn()}
          onHoldCleared={onHoldCleared}
          onConfirmed={vi.fn()}
        />,
      ),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('temporarily unavailable');
    });
    expect(screen.getByRole('alert').textContent).not.toContain(secret);

    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(onHoldCleared).toHaveBeenCalledWith('expired'));

    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(onHoldCleared).toHaveBeenCalledWith('released'));
  });
});
