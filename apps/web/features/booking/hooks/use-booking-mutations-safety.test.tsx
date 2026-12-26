// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { verifyBookingPayment } from '../services/booking-payment.service';
import { confirmPayAtClinicBooking } from '../services/booking.service';
import { bookingTestConfirmedBooking } from '../services/booking.service.test-utils';
import { useConfirmPayAtClinicMutation, useVerifyPaymentMutation } from './use-booking-mutations';
import {
  confirmInput,
  createQueryWrapper,
  createTestQueryClient,
  verifyInput,
} from './use-booking-mutations.test-utils';

vi.mock('../services/booking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking.service')>();
  return { ...actual, confirmPayAtClinicBooking: vi.fn() };
});
vi.mock('../services/booking-payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking-payment.service')>();
  return { ...actual, verifyBookingPayment: vi.fn() };
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(confirmPayAtClinicBooking).mockResolvedValue({ booking: bookingTestConfirmedBooking });
});

afterEach(() => cleanup());

describe('booking mutation safety (no AuthProvider)', () => {
  it('preserves original errors, disables retry even when defaults enable it, and clears cache after unmount', async () => {
    const client = createTestQueryClient();
    const wrapper = createQueryWrapper(client);
    const serverErr = new ApiError(500, 'internal_error');
    vi.mocked(verifyBookingPayment).mockRejectedValueOnce(serverErr);

    const failing = renderHook(() => useVerifyPaymentMutation(), { wrapper });
    await act(async () => {
      await expect(failing.result.current.mutateAsync(verifyInput)).rejects.toBe(serverErr);
    });
    expect(verifyBookingPayment).toHaveBeenCalledTimes(1);

    failing.unmount();

    await waitFor(() => {
      expect(client.getMutationCache().getAll()).toHaveLength(0);
    });
  });

  it('keeps booking confirmation successful when slot invalidation rejects', async () => {
    const client = createTestQueryClient();
    const wrapper = createQueryWrapper(client);
    vi.spyOn(client, 'invalidateQueries').mockRejectedValueOnce(new Error('refetch boom'));

    const confirmHook = renderHook(() => useConfirmPayAtClinicMutation(), { wrapper });
    await act(async () => {
      expect(await confirmHook.result.current.mutateAsync(confirmInput)).toEqual({
        booking: bookingTestConfirmedBooking,
      });
    });
  });
});
