// @vitest-environment jsdom
import type { VerifyBookingPaymentResponse } from '@clivora/shared';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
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
  onlineTestClinic,
  onlineTestPatient,
} from './online-payment.test-utils';
import {
  createHoldTestClient,
  fakeHoldId2,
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

async function startAndOpenCheckout(mockRzp: ReturnType<typeof createMockRazorpay>) {
  createOrderMock.mockResolvedValueOnce(buildPaymentOrder());
  loadSdkMock.mockResolvedValueOnce(mockRzp.ctor);
  const btn = await waitFor(() => {
    const el = screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement;
    expect(el.disabled).toBe(false);
    return el;
  });
  await userEvent.click(btn);
  await waitFor(() => expect(mockRzp.open).toHaveBeenCalledTimes(1));
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('OnlinePaymentPanel expiry vs hold-change lifecycle', () => {
  it('allows an already-submitted verification to succeed even if the hold expires mid-flight', async () => {
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    const verified = buildVerifyResponse(false);
    let resolveVerify!: (value: VerifyBookingPaymentResponse) => void;
    verifyPaymentMock.mockReturnValueOnce(
      new Promise<VerifyBookingPaymentResponse>((resolve) => {
        resolveVerify = resolve;
      }),
    );

    const hold = buildOnlineHold();
    const client = createHoldTestClient();
    const { rerender } = render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={hold}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
        client,
      ),
    );
    await startAndOpenCheckout(mockRzp);
    act(() => mockRzp.triggerSuccess());
    await waitFor(() => expect(verifyPaymentMock).toHaveBeenCalledTimes(1));

    // Hold expires locally while backend verification is still in flight.
    rerender(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={hold}
          patient={onlineTestPatient}
          isHoldExpired
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
        client,
      ),
    );

    resolveVerify(verified);
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith(verified));
  });

  it('closes checkout and blocks further checkout activity when the hold expires before verify', async () => {
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    const hold = buildOnlineHold();
    const { rerender } = render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={hold}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );
    await startAndOpenCheckout(mockRzp);

    rerender(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={hold}
          patient={onlineTestPatient}
          isHoldExpired
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
        />,
      ),
    );

    await waitFor(() => expect(mockRzp.close).toHaveBeenCalledTimes(1));
    act(() => mockRzp.triggerSuccess());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(verifyPaymentMock).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(
      (screen.getByRole('button', { name: 'Pay & confirm' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('invalidates an in-flight verification when the hold ID changes', async () => {
    const mockRzp = createMockRazorpay();
    const onConfirmed = vi.fn();
    const onBusyChange = vi.fn();
    let resolveVerify!: (value: VerifyBookingPaymentResponse) => void;
    verifyPaymentMock.mockReturnValueOnce(
      new Promise<VerifyBookingPaymentResponse>((resolve) => {
        resolveVerify = resolve;
      }),
    );

    const holdA = buildOnlineHold();
    const holdB = { ...holdA, hold: { ...holdA.hold, id: fakeHoldId2 } };
    const { rerender } = render(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={holdA}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
          onBusyChange={onBusyChange}
        />,
      ),
    );
    await startAndOpenCheckout(mockRzp);
    act(() => mockRzp.triggerSuccess());
    await waitFor(() => expect(verifyPaymentMock).toHaveBeenCalledTimes(1));

    rerender(
      wrapWithQueryClient(
        <OnlinePaymentPanel
          clinic={onlineTestClinic}
          activeHold={holdB}
          patient={onlineTestPatient}
          onBack={vi.fn()}
          onHoldCleared={vi.fn()}
          onConfirmed={onConfirmed}
          onBusyChange={onBusyChange}
        />,
      ),
    );

    resolveVerify(buildVerifyResponse(false));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });
});
