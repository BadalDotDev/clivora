import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HoldExpiredError, HoldNotActiveError } from './booking.errors';
import { recordNewPaymentOrder } from './payment-order.helpers';
import {
  baseAppt,
  baseInput,
  buildTxClient,
  clinicId,
  holdId,
  makePaymentOrderService,
  mocks,
  now,
  patientId,
  razorpayConfig,
  resetPaymentOrderMocks,
} from './payment-order.test-utils';
import { PaymentAmountChangedError } from './payment.errors';

const heldApptWithPatient = { ...baseAppt, patientId };

beforeEach(() => {
  resetPaymentOrderMocks('order_New456');
  mocks.apptFindUnique.mockResolvedValue(heldApptWithPatient);
});

describe('createPaymentOrderService concurrency and failure paths', () => {
  it('invokes Razorpay strictly outside both database transactions', async () => {
    let activeTx = 0;
    let txActiveDuringRazorpay = false;
    mocks.transaction.mockImplementation(async (cb) => {
      activeTx += 1;
      try {
        return await cb(buildTxClient());
      } finally {
        activeTx -= 1;
      }
    });
    mocks.createOrder.mockImplementationOnce(async () => {
      txActiveDuringRazorpay = activeTx > 0;
      return {
        orderId: 'order_New456',
        amountPaise: 50000,
        currency: 'INR',
        status: 'created',
        keyId: razorpayConfig.keyId,
      };
    });

    await makePaymentOrderService().createPaymentOrder(baseInput);
    expect(txActiveDuringRazorpay).toBe(false);
    expect(mocks.createOrder).toHaveBeenCalledWith({ amountPaise: 50000, receipt: holdId });
  });

  it('commits expiry when the hold expires between Phase 1 and Phase 2', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.apptFindUnique
      .mockResolvedValueOnce(heldApptWithPatient)
      .mockResolvedValueOnce(heldApptWithPatient)
      .mockResolvedValueOnce({ ...heldApptWithPatient, holdExpiresAt: now });

    await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
      HoldExpiredError,
    );
    expect(mocks.apptUpdateMany).toHaveBeenCalledWith({
      where: { id: holdId, clinicId, status: 'held' },
      data: { status: 'expired' },
    });
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith(expect.any(String), {
      appointmentId: holdId,
      outcome: 'expired',
    });
    warnSpy.mockRestore();
  });

  it('reuses a concurrent winner order in Phase 2 instead of inserting a duplicate', async () => {
    mocks.paymentFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      providerOrderId: 'order_Winner',
      amountPaise: 50000,
      currency: 'INR',
    });

    const result = await makePaymentOrderService().createPaymentOrder(baseInput);
    expect(result.orderId).toBe('order_Winner');
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it('updates paymentStatus conditionally before creating payment and rejects protected states', async () => {
    for (const status of ['pending', 'failed']) {
      mocks.apptUpdateMany.mockClear();
      mocks.paymentCreate.mockClear();
      mocks.auditCreate.mockClear();
      mocks.apptFindUnique.mockResolvedValue({ ...heldApptWithPatient, paymentStatus: status });
      await makePaymentOrderService().createPaymentOrder(baseInput);
      expect(mocks.apptUpdateMany).toHaveBeenCalledWith({
        where: {
          id: holdId,
          clinicId,
          status: 'held',
          paymentStatus: { in: ['pending', 'failed'] },
        },
        data: { paymentStatus: 'pending' },
      });
      expect(mocks.apptUpdateMany.mock.invocationCallOrder[0]!).toBeLessThan(
        mocks.paymentCreate.mock.invocationCallOrder[0]!,
      );
      expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
      expect(mocks.auditCreate).toHaveBeenCalledTimes(1);
    }

    for (const status of ['paid', 'refunded', 'due_at_clinic']) {
      mocks.apptUpdateMany.mockClear();
      mocks.paymentCreate.mockClear();
      mocks.auditCreate.mockClear();
      mocks.createOrder.mockClear();
      mocks.apptFindUnique.mockResolvedValue({ ...heldApptWithPatient, paymentStatus: status });
      await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
        HoldNotActiveError,
      );
      expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
      expect(mocks.paymentCreate).not.toHaveBeenCalled();
      expect(mocks.auditCreate).not.toHaveBeenCalled();
      expect(mocks.createOrder).not.toHaveBeenCalled();

      mocks.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
      await expect(
        recordNewPaymentOrder(
          buildTxClient() as unknown as Parameters<typeof recordNewPaymentOrder>[0],
          {
            clinicId,
            appt: { ...heldApptWithPatient, paymentStatus: status },
            amountPaise: 50000,
            remoteOrderId: 'order_Blocked',
            keyId: razorpayConfig.keyId ?? 'rzp_test_AbCd1234',
          },
        ),
      ).rejects.toBeInstanceOf(HoldNotActiveError);
      expect(mocks.paymentCreate).not.toHaveBeenCalled();
      expect(mocks.auditCreate).not.toHaveBeenCalled();
    }
  });

  it('aborts before payment and audit creation when conditional update affects zero rows', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const status of ['pending', 'failed']) {
      mocks.paymentCreate.mockClear();
      mocks.auditCreate.mockClear();
      errSpy.mockClear();
      mocks.apptFindUnique.mockResolvedValue({ ...heldApptWithPatient, paymentStatus: status });
      mocks.apptUpdateMany.mockResolvedValueOnce({ count: 0 });

      await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
        HoldNotActiveError,
      );
      expect(mocks.paymentCreate).not.toHaveBeenCalled();
      expect(mocks.auditCreate).not.toHaveBeenCalled();
      expect(errSpy).toHaveBeenCalledWith(expect.any(String), {
        appointmentId: holdId,
        errorName: 'HoldNotActiveError',
      });
    }
    errSpy.mockRestore();
  });

  it('rejects price changes between Phase 1 and Phase 2 without creating a payment', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.apptFindUnique
      .mockResolvedValueOnce(heldApptWithPatient)
      .mockResolvedValueOnce(heldApptWithPatient)
      .mockResolvedValueOnce({ ...heldApptWithPatient, pricePaise: 60000 });

    await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
      PaymentAmountChangedError,
    );
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('propagates sanitized Razorpay errors and logs Phase 2 DB failure safely', async () => {
    const providerErr = new Error('Razorpay order request failed with status 502.');
    providerErr.name = 'RazorpayHttpError';
    mocks.createOrder.mockRejectedValueOnce(providerErr);
    await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBe(providerErr);
    expect(mocks.paymentCreate).not.toHaveBeenCalled();

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.paymentCreate.mockRejectedValueOnce(new Error('DB secret connection string'));
    await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toThrow(
      'DB secret connection string',
    );
    expect(errSpy).toHaveBeenCalledWith(expect.any(String), {
      appointmentId: holdId,
      errorName: 'Error',
    });
    errSpy.mockRestore();
  });
});
