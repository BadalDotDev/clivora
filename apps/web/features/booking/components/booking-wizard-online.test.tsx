// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createBookingPaymentOrder,
  verifyBookingPayment,
} from '../services/booking-payment.service';
import {
  confirmPayAtClinicBooking,
  createPublicHold,
  getPublicClinicBySlug,
  listPublicSlots,
  releasePublicHold,
  requestBookingOtp,
  verifyBookingOtp,
} from '../services/booking.service';
import { loadRazorpayCheckoutSdk } from '../services/razorpay-sdk-loader';
import { BookingWizard } from './booking-wizard';
import {
  buildOnlineHold,
  buildPaymentOrder,
  buildVerifyResponse,
  createMockRazorpay,
  fakeManageToken,
  fakeSignature,
  onlineTestClinic,
} from './online-payment.test-utils';
import {
  createHoldTestClient,
  fakeHoldToken,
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

vi.mock('../services/booking-payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking-payment.service')>();
  return { ...actual, createBookingPaymentOrder: vi.fn(), verifyBookingPayment: vi.fn() };
});

vi.mock('../services/razorpay-sdk-loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/razorpay-sdk-loader')>();
  return { ...actual, loadRazorpayCheckoutSdk: vi.fn() };
});

const getClinicMock = vi.mocked(getPublicClinicBySlug);
const listSlotsMock = vi.mocked(listPublicSlots);
const createHoldMock = vi.mocked(createPublicHold);
const requestOtpMock = vi.mocked(requestBookingOtp);
const verifyOtpMock = vi.mocked(verifyBookingOtp);
const confirmMock = vi.mocked(confirmPayAtClinicBooking);
const createOrderMock = vi.mocked(createBookingPaymentOrder);
const verifyPaymentMock = vi.mocked(verifyBookingPayment);
const loadSdkMock = vi.mocked(loadRazorpayCheckoutSdk);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  getClinicMock.mockResolvedValue({ clinic: onlineTestClinic });
  listSlotsMock.mockResolvedValue({ ...twoDaySlotsResponse, slots: [holdTestSlot] });
  vi.mocked(releasePublicHold).mockResolvedValue({ status: 'released' });
  createHoldMock.mockResolvedValue(buildOnlineHold());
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

describe('BookingWizard online Razorpay checkout integration', () => {
  it('locks Change slot while payment is busy and completes to paid done view without leaking secrets', async () => {
    const mockRzp = createMockRazorpay();
    const client = createHoldTestClient();
    createOrderMock.mockResolvedValueOnce(buildPaymentOrder());
    loadSdkMock.mockResolvedValueOnce(mockRzp.ctor);
    verifyPaymentMock.mockResolvedValueOnce(buildVerifyResponse(false));

    const { container } = render(
      wrapWithQueryClient(<BookingWizard clinicSlug={onlineTestClinic.slug} />, client),
    );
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
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify code' }));

    const payBtn = await waitFor(() => {
      const btn = screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
      return btn;
    });
    fireEvent.click(payBtn);

    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));
    expect(
      (screen.getByRole('button', { name: 'Change slot' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();

    mockRzp.triggerSuccess();
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Appointment confirmed' })).toBeTruthy();
    });
    expect(screen.getByText(/Paid \(test mode\)/i)).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Booking progress' })).toBeNull();
    expect(screen.queryByTestId('hold-countdown')).toBeNull();
    for (const secret of [fakeHoldToken, fakeSignature, fakeManageToken]) {
      expect(container.textContent).not.toContain(secret);
      expect(container.innerHTML).not.toContain(secret);
    }
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
