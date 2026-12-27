// @vitest-environment jsdom
import type { BookingPaymentOrderResponse } from '@clivora/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

async function clickReadyPay() {
  const btn = await waitFor(() => {
    const el = screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement;
    expect(el.disabled).toBe(false);
    return el;
  });
  await userEvent.click(btn);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('OnlinePaymentPanel guards, retry, and cutoff', () => {
  it('does not confirm on dismissal or payment.failed and enforces 90s cutoff for orders', async () => {
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    createOrderMock.mockResolvedValue(buildPaymentOrder());
    loadSdkMock.mockResolvedValue(mockRzp.ctor);

    const { rerender } = render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold()}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );
    await clickReadyPay();
    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));
    mockRzp.triggerDismiss();
    await waitFor(() => expect(screen.getByText(/cancelled before completion/i)).toBeTruthy());
    expect(onConfirmed).not.toHaveBeenCalled();

    await clickReadyPay();
    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(2));
    mockRzp.triggerFailed();
    await waitFor(() => expect(screen.getByText(/did not complete/i)).toBeTruthy());
    expect(onConfirmed).not.toHaveBeenCalled();

    rerender(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold(60_000)}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText(/Less than 90 seconds remain/i)).toBeTruthy());
    expect(
      (screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('retries recoverable verify failure without reopening checkout and hides retry on mismatch', async () => {
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    const verified = buildVerifyResponse(false);
    createOrderMock.mockResolvedValue(buildPaymentOrder());
    loadSdkMock.mockResolvedValue(mockRzp.ctor);
    verifyPaymentMock
      .mockRejectedValueOnce(new ApiError(502, 'payment_provider_error'))
      .mockResolvedValueOnce(verified);

    render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold()}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );
    await clickReadyPay();
    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));
    mockRzp.triggerSuccess();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Retry verification' })).toBeTruthy(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry verification' }));
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith(verified));
    expect(mockRzp.open).toHaveBeenCalledTimes(1);
    cleanup();

    verifyPaymentMock.mockRejectedValueOnce(new ApiError(400, 'invalid_payment_signature'));
    render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold()}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={vi.fn()}
        />,
      ),
    );
    await clickReadyPay();
    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(2));
    mockRzp.triggerSuccess();
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('could not verify'),
    );
    expect(screen.queryByRole('button', { name: 'Retry verification' })).toBeNull();
  });

  it('prevents duplicate clicks, closes checkout on unmount, and ignores stale responses', async () => {
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    let resolveOrder!: (value: BookingPaymentOrderResponse) => void;
    createOrderMock.mockReturnValueOnce(new Promise((res) => (resolveOrder = res)));
    loadSdkMock.mockResolvedValueOnce(mockRzp.ctor);

    const { unmount } = render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold()}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );
    await clickReadyPay();
    expect(createOrderMock).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole('button', { name: 'Back to verification' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    unmount();
    resolveOrder(buildPaymentOrder());
    await new Promise((res) => setTimeout(res, 0));
    expect(mockRzp.open).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();
  });
});
