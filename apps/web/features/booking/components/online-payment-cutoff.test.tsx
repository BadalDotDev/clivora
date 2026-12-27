// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import {
  createBookingPaymentOrder,
  verifyBookingPayment,
} from '../services/booking-payment.service';
import { loadRazorpayCheckoutSdk } from '../services/razorpay-sdk-loader';
import { OnlinePaymentPanel } from './online-payment-panel';
import {
  buildOnlineHold,
  buildPaymentOrder,
  buildVerifyResponse,
  createMockRazorpay,
  onlineTestClinic,
  onlineTestPatient,
} from './online-payment.test-utils';
import { wrapWithQueryClient } from './slot-hold-step.test-utils';

vi.mock('../services/booking-payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/booking-payment.service')>();
  return { ...actual, createBookingPaymentOrder: vi.fn(), verifyBookingPayment: vi.fn() };
});

vi.mock('../services/razorpay-sdk-loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/razorpay-sdk-loader')>();
  return { ...actual, loadRazorpayCheckoutSdk: vi.fn() };
});

const createOrderMock = vi.mocked(createBookingPaymentOrder);
const verifyPaymentMock = vi.mocked(verifyBookingPayment);
const loadSdkMock = vi.mocked(loadRazorpayCheckoutSdk);

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('OnlinePaymentPanel cutoff verification and hold-cleared errors', () => {
  it('still allows backend verification when hold drops below 90s after checkout opens', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const startMs = Date.parse('2026-06-15T04:00:00.000Z');
    vi.setSystemTime(startMs);
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    const verified = buildVerifyResponse(false);
    createOrderMock.mockResolvedValueOnce(buildPaymentOrder());
    loadSdkMock.mockResolvedValueOnce(mockRzp.ctor);
    verifyPaymentMock.mockResolvedValueOnce(verified);

    render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold(120_000)}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );

    const payBtn = await waitFor(() => {
      const btn = screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
      return btn;
    });
    fireEvent.click(payBtn);
    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));

    // Advance so only 45s remain (below 90s order cutoff) before Checkout returns success.
    act(() => vi.advanceTimersByTime(75_000));
    act(() => mockRzp.triggerSuccess());
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith(verified));
    expect(verifyPaymentMock).toHaveBeenCalledTimes(1);
  });

  it('forwards hold_expired and hold_not_active errors to onHoldCleared', async () => {
    const mockRzp = createMockRazorpay();
    const onHoldCleared = vi.fn();
    createOrderMock
      .mockRejectedValueOnce(new ApiError(409, 'hold_expired'))
      .mockResolvedValueOnce(buildPaymentOrder());
    loadSdkMock.mockResolvedValueOnce(mockRzp.ctor);
    verifyPaymentMock.mockRejectedValueOnce(new ApiError(409, 'hold_not_active'));

    render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold()}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={onHoldCleared}
          onConfirmed={vi.fn()}
        />,
      ),
    );

    const payBtn = await waitFor(() => {
      const btn = screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
      return btn;
    });
    fireEvent.click(payBtn);
    await waitFor(() => expect(onHoldCleared).toHaveBeenCalledWith('expired'));

    fireEvent.click(payBtn);
    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));
    act(() => mockRzp.triggerSuccess());
    await waitFor(() => expect(onHoldCleared).toHaveBeenCalledWith('released'));
  });
});
