// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingKeys } from '../queries/booking-keys';
import {
  createBookingPaymentOrder,
  verifyBookingPayment,
} from '../services/booking-payment.service';
import {
  confirmPayAtClinicBooking,
  createPublicHold,
  releasePublicHold,
  requestBookingOtp,
  verifyBookingOtp,
} from '../services/booking.service';
import {
  bookingTestClinicDetail,
  bookingTestClinicSummary,
  bookingTestConfirmedBooking,
  bookingTestHold,
  bookingTestIds as ids,
  bookingTestToken as token,
} from '../services/booking.service.test-utils';
import {
  useConfirmPayAtClinicMutation,
  useCreatePaymentOrderMutation,
  useCreatePublicHoldMutation,
  useReleasePublicHoldMutation,
  useRequestBookingOtpMutation,
  useVerifyBookingOtpMutation,
  useVerifyPaymentMutation,
} from './use-booking-mutations';
import {
  confirmInput,
  createQueryWrapper,
  createTestQueryClient,
  holdInput,
  normalizedSlug,
  orderResponse,
  otpRequestInput,
  otpVerifyInput,
  releaseVariables,
  signature,
  verifiedResponse,
  verifyInput,
} from './use-booking-mutations.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return {
    ...actual,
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

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createPublicHold).mockResolvedValue({ hold: bookingTestHold, holdToken: token });
  vi.mocked(releasePublicHold).mockResolvedValue({ status: 'released' });
  vi.mocked(requestBookingOtp).mockResolvedValue({
    message: 'otp_sent',
    expiresAt: '2026-06-15T00:12:00.000Z',
  });
  vi.mocked(verifyBookingOtp).mockResolvedValue({
    message: 'otp_verified',
    email: otpVerifyInput.email,
    verifiedAt: '2026-06-15T00:05:00.000Z',
  });
  vi.mocked(confirmPayAtClinicBooking).mockResolvedValue({ booking: bookingTestConfirmedBooking });
  vi.mocked(createBookingPaymentOrder).mockResolvedValue(orderResponse);
  vi.mocked(verifyBookingPayment).mockResolvedValue(verifiedResponse);
});

afterEach(() => cleanup());

const FORBIDDEN_VALUES = [token, signature, otpVerifyInput.code, otpVerifyInput.email];

describe('booking mutation hooks (no AuthProvider)', () => {
  it('invokes services and invalidates only slotsAll while leaving catalog queries untouched', async () => {
    const client = createTestQueryClient();
    client.setQueryData(bookingKeys.clinics(), { clinics: [bookingTestClinicSummary] });
    client.setQueryData(bookingKeys.clinic(normalizedSlug), { clinic: bookingTestClinicDetail });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    const wrapper = createQueryWrapper(client);
    const expectedKey = bookingKeys.slotsAll(normalizedSlug);

    const holdHook = renderHook(() => useCreatePublicHoldMutation(), { wrapper });
    await act(async () => {
      expect(await holdHook.result.current.mutateAsync(holdInput)).toEqual({
        hold: bookingTestHold,
        holdToken: token,
      });
    });
    expect(createPublicHold).toHaveBeenCalledWith(holdInput);

    const releaseHook = renderHook(() => useReleasePublicHoldMutation(), { wrapper });
    await act(async () => {
      expect(await releaseHook.result.current.mutateAsync(releaseVariables)).toEqual({
        status: 'released',
      });
    });
    expect(releasePublicHold).toHaveBeenCalledWith(ids.holdId, { holdToken: token });

    const confirmHook = renderHook(() => useConfirmPayAtClinicMutation(), { wrapper });
    await act(async () => {
      expect(await confirmHook.result.current.mutateAsync(confirmInput)).toEqual({
        booking: bookingTestConfirmedBooking,
      });
    });
    expect(confirmPayAtClinicBooking).toHaveBeenCalledWith(confirmInput);

    const verifyHook = renderHook(() => useVerifyPaymentMutation(), { wrapper });
    await act(async () => {
      expect(await verifyHook.result.current.mutateAsync(verifyInput)).toEqual(verifiedResponse);
    });
    expect(verifyBookingPayment).toHaveBeenCalledWith(verifyInput);

    expect(invalidateSpy).toHaveBeenCalledTimes(4);
    for (const [filters] of invalidateSpy.mock.calls) {
      expect(filters).toEqual({ queryKey: expectedKey });
    }
    expect(client.getQueryState(bookingKeys.clinics())?.isInvalidated).toBe(false);
    expect(client.getQueryState(bookingKeys.clinic(normalizedSlug))?.isInvalidated).toBe(false);

    const serializedKeysAndArgs = JSON.stringify({
      keys: client
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey),
      invalidations: invalidateSpy.mock.calls,
    });
    for (const sensitive of FORBIDDEN_VALUES) {
      expect(serializedKeysAndArgs).not.toContain(sensitive);
    }
  });

  it('does not invalidate queries for OTP request, OTP verify, or payment order creation', async () => {
    const client = createTestQueryClient();
    client.setQueryData(bookingKeys.clinics(), { clinics: [bookingTestClinicSummary] });
    client.setQueryData(bookingKeys.clinic(normalizedSlug), { clinic: bookingTestClinicDetail });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
    const wrapper = createQueryWrapper(client);

    const otpReq = renderHook(() => useRequestBookingOtpMutation(), { wrapper });
    await act(async () => {
      expect(await otpReq.result.current.mutateAsync(otpRequestInput)).toMatchObject({
        message: 'otp_sent',
      });
    });
    expect(requestBookingOtp).toHaveBeenCalledWith(otpRequestInput);

    const otpVer = renderHook(() => useVerifyBookingOtpMutation(), { wrapper });
    await act(async () => {
      expect(await otpVer.result.current.mutateAsync(otpVerifyInput)).toMatchObject({
        message: 'otp_verified',
      });
    });
    expect(verifyBookingOtp).toHaveBeenCalledWith(otpVerifyInput);

    const orderHook = renderHook(() => useCreatePaymentOrderMutation(), { wrapper });
    await act(async () => {
      expect(await orderHook.result.current.mutateAsync(confirmInput)).toEqual(orderResponse);
    });
    expect(createBookingPaymentOrder).toHaveBeenCalledWith(confirmInput);
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(client.getQueryState(bookingKeys.clinics())?.isInvalidated).toBe(false);
    expect(client.getQueryState(bookingKeys.clinic(normalizedSlug))?.isInvalidated).toBe(false);
  });
});
