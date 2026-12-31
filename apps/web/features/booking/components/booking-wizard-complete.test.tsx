// @vitest-environment jsdom
import type { ConfirmBookingResponse } from '@clivora/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmPayAtClinicBooking,
  createPublicHold,
  getPublicClinicBySlug,
  listPublicSlots,
  releasePublicHold,
  requestBookingOtp,
  verifyBookingOtp,
} from '../services/booking.service';
import { BookingWizard } from './booking-wizard';
import { testDoctorA, testServiceGeneral } from './selection-step.test-utils';
import {
  buildTestHoldResponse,
  createHoldTestClient,
  fakeHoldToken,
  holdTestClinic,
  holdTestSlot,
  selectFullBookingAndSlot,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';
import { twoDaySlotsResponse } from './slot-picker.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return {
    ...actual,
    getPublicClinicBySlug: vi.fn(),
    listPublicSlots: vi.fn(),
    createPublicHold: vi.fn(),
    releasePublicHold: vi.fn(),
    requestBookingOtp: vi.fn(),
    verifyBookingOtp: vi.fn(),
    confirmPayAtClinicBooking: vi.fn(),
  };
});

const getClinicMock = vi.mocked(getPublicClinicBySlug);
const listSlotsMock = vi.mocked(listPublicSlots);
const createHoldMock = vi.mocked(createPublicHold);
const requestOtpMock = vi.mocked(requestBookingOtp);
const verifyOtpMock = vi.mocked(verifyBookingOtp);
const confirmMock = vi.mocked(confirmPayAtClinicBooking);

const fakeOtp = '482913';
const fakeManageToken = 'c4d5e6f7'.repeat(8);
const fakeAppointmentId = '770e8400-e29b-41d4-a716-446655440000';

function buildConfirmed(): ConfirmBookingResponse {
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

async function advanceThroughOtp() {
  await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy());
  await selectFullBookingAndSlot();
  fireEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
  await waitFor(() => expect(screen.getByLabelText('Full name')).toBeTruthy());
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Priya Nair' } });
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'priya@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Phone number'), {
    target: { value: '+91 98765 43210' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
  await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
  fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: fakeOtp } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify code' }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: /Review & confirm booking/i })).toBeTruthy(),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  getClinicMock.mockResolvedValue({ clinic: holdTestClinic });
  listSlotsMock.mockResolvedValue({ ...twoDaySlotsResponse, slots: [holdTestSlot] });
  vi.mocked(releasePublicHold).mockResolvedValue({ status: 'released' });
  createHoldMock.mockResolvedValue(buildTestHoldResponse());
  requestOtpMock.mockResolvedValue({
    message: 'otp_sent',
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  });
  verifyOtpMock.mockResolvedValue({
    message: 'otp_verified',
    email: 'priya@example.com',
    verifiedAt: new Date().toISOString(),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('BookingWizard end-to-end integration', () => {
  it('completes pay-at-clinic flow, hides stepper and HoldBanner on done, and leaks no secrets', async () => {
    const client = createHoldTestClient();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    confirmMock.mockResolvedValueOnce(buildConfirmed());

    const { container } = render(
      wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />, client),
    );
    await advanceThroughOtp();
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Confirm');

    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Appointment confirmed' })).toBeTruthy();
    });
    expect(screen.queryByRole('navigation', { name: 'Booking progress' })).toBeNull();
    expect(screen.queryByTestId('hold-countdown')).toBeNull();
    expect(screen.getByText('770E8400')).toBeTruthy();
    expect(screen.getByText(/Due at clinic/i)).toBeTruthy();
    expect(container.textContent).not.toMatch(/email (has been|was) sent/i);
    for (const secret of [fakeHoldToken, fakeOtp, fakeManageToken]) {
      expect(container.textContent).not.toContain(secret);
      expect(container.innerHTML).not.toContain(secret);
      expect(window.location.href).not.toContain(secret);
      expect(document.cookie).not.toContain(secret);
      expect(
        JSON.stringify(
          client
            .getQueryCache()
            .getAll()
            .map((q) => q.queryKey),
        ),
      ).not.toContain(secret);
      for (const spy of [logSpy, warnSpy, errSpy]) {
        expect(JSON.stringify(spy.mock.calls)).not.toContain(secret);
      }
    }
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('keeps online_test handoff separate and never calls pay-at-clinic confirm', async () => {
    const baseHold = buildTestHoldResponse();
    getClinicMock.mockResolvedValueOnce({
      clinic: { ...holdTestClinic, paymentMode: 'online_test' },
    });
    createHoldMock.mockResolvedValueOnce({
      ...baseHold,
      hold: { ...baseHold.hold, paymentMode: 'online_test' },
    });

    render(wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />));
    await advanceThroughOtp();

    expect(screen.getByText(/Online test payment \(Razorpay test mode\)/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pay & confirm' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm booking' })).toBeNull();
    expect(confirmMock).not.toHaveBeenCalled();
  });
});
