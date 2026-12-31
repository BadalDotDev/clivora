// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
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
import {
  buildTestHoldResponse,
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

async function advanceThroughOtp() {
  await waitFor(() => expect(screen.getByRole('radiogroup', { name: 'Branch' })).toBeTruthy());
  await selectFullBookingAndSlot();
  await userEvent.click(screen.getByRole('button', { name: /Hold slot & continue/i }));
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

afterEach(() => cleanup());

describe('BookingWizard verification invalidation and hold reset', () => {
  it('clears verification on email edit and resets wizard on hold_expired during confirm', async () => {
    confirmMock.mockRejectedValueOnce(new ApiError(409, 'hold_expired'));
    render(wrapWithQueryClient(<BookingWizard clinicSlug={holdTestClinic.slug} />));
    await advanceThroughOtp();

    fireEvent.click(screen.getByRole('button', { name: 'Back to verification' }));
    expect(screen.getByRole('button', { name: 'Continue to confirmation' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'priya@example.com.in' },
    });
    expect(screen.queryByRole('button', { name: 'Continue to confirmation' })).toBeNull();

    verifyOtpMock.mockResolvedValueOnce({
      message: 'otp_verified',
      email: 'priya@example.com.in',
      verifiedAt: new Date().toISOString(),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    await waitFor(() => expect(screen.getByLabelText('Verification code')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: fakeOtp } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify code' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeTruthy(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => {
      expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain('Select');
      expect(screen.getByText(/temporary hold has expired/i)).toBeTruthy();
    });
    expect(screen.queryByTestId('hold-countdown')).toBeNull();
  });
});
