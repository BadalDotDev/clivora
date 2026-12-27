// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  fakeManageToken,
  fakeOrderId,
  fakePaymentId,
  fakeSignature,
  onlineTestClinic,
  onlineTestPatient,
} from './online-payment.test-utils';
import {
  createHoldTestClient,
  fakeHoldId,
  fakeHoldToken,
  wrapWithQueryClient,
} from './slot-hold-step.test-utils';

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

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('OnlinePaymentPanel checkout and verification', () => {
  it('runs order -> SDK -> checkout -> verify -> onConfirmed and leaks no secrets', async () => {
    const mockRzp = createMockRazorpay();
    const client = createHoldTestClient();
    const onConfirmed = vi.fn();
    const onBusyChange = vi.fn();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const order = buildPaymentOrder();
    const verified = buildVerifyResponse(false);
    createOrderMock.mockResolvedValueOnce(order);
    loadSdkMock.mockResolvedValueOnce(mockRzp.ctor);
    verifyPaymentMock.mockResolvedValueOnce(verified);

    const { container } = render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={buildOnlineHold()}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
          onBusyChange={onBusyChange}
        />,
        client,
      ),
    );

    const payBtn = await waitFor(() => {
      const btn = screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
      return btn;
    });
    await userEvent.click(payBtn);

    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));
    expect(createOrderMock).toHaveBeenCalledWith({
      clinicSlug: onlineTestClinic.slug,
      holdId: fakeHoldId,
      holdToken: fakeHoldToken,
      patient: onlineTestPatient,
    });
    expect(onBusyChange).toHaveBeenCalledWith(true);
    expect(onConfirmed).not.toHaveBeenCalled();

    mockRzp.triggerSuccess();
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith(verified));
    expect(verifyPaymentMock).toHaveBeenCalledWith({
      clinicSlug: onlineTestClinic.slug,
      holdId: fakeHoldId,
      holdToken: fakeHoldToken,
      razorpayOrderId: fakeOrderId,
      razorpayPaymentId: fakePaymentId,
      razorpaySignature: fakeSignature,
    });
    expect(onBusyChange).toHaveBeenLastCalledWith(false);

    for (const secret of [
      fakeHoldToken,
      fakeSignature,
      fakeManageToken,
      fakeOrderId,
      fakePaymentId,
    ]) {
      expect(container.textContent).not.toContain(secret);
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

  it('handles alreadyConfirmed: true without manageToken', async () => {
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    const already = buildVerifyResponse(true);
    createOrderMock.mockResolvedValueOnce(buildPaymentOrder());
    loadSdkMock.mockResolvedValueOnce(mockRzp.ctor);
    verifyPaymentMock.mockResolvedValueOnce(already);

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

    const payBtn = await waitFor(() => {
      const btn = screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
      return btn;
    });
    await userEvent.click(payBtn);
    await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));
    mockRzp.triggerSuccess();

    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith(already));
    expect(already.booking.manageToken).toBeUndefined();
  });
});
