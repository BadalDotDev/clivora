import { beforeEach, describe, expect, it } from 'vitest';
import { HoldExpiredError, HoldNotActiveError } from './booking.errors';
import {
  baseAppt,
  baseInput,
  basePayment,
  buildTxClient,
  capturedProviderPayment,
  clinicId,
  holdId,
  makeVerifyService,
  mocks,
  now,
  paymentId,
  razorpayPaymentId,
  resetVerifyMocks,
} from './payment-verify.test-utils';

beforeEach(() => {
  resetVerifyMocks();
});

describe('createPaymentVerifyService concurrency and protection rules', () => {
  it('calls fetchPayment strictly outside both database transactions', async () => {
    let activeTx = 0;
    let txActiveDuringFetch = false;
    mocks.transaction.mockImplementation(async (cb) => {
      activeTx += 1;
      try {
        return await cb(buildTxClient());
      } finally {
        activeTx -= 1;
      }
    });
    mocks.fetchPayment.mockImplementationOnce(async () => {
      txActiveDuringFetch = activeTx > 0;
      return capturedProviderPayment;
    });

    await makeVerifyService().verifyAndConfirmPayment(baseInput);
    expect(txActiveDuringFetch).toBe(false);
  });

  it('returns alreadyConfirmed without manageToken or duplicate email if another request confirmed first', async () => {
    mocks.apptFindUnique
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce({
        ...baseAppt,
        status: 'confirmed',
        paymentStatus: 'paid',
        holdExpiresAt: null,
      });
    mocks.paymentFindFirst.mockResolvedValueOnce(basePayment).mockResolvedValueOnce({
      ...basePayment,
      status: 'paid',
      providerPaymentId: razorpayPaymentId,
    });

    const result = await makeVerifyService().verifyAndConfirmPayment(baseInput);
    expect(result.alreadyConfirmed).toBe(true);
    expect(result.booking.manageToken).toBeUndefined();
    expect(mocks.paymentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('marks expired hold and records refund_required without confirming late captured payment', async () => {
    mocks.apptFindUnique
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce({ ...baseAppt, holdExpiresAt: now });

    await expect(
      makeVerifyService({
        recordRefundRequired: mocks.recordRefundRequired,
      }).verifyAndConfirmPayment(baseInput),
    ).rejects.toBeInstanceOf(HoldExpiredError);

    expect(mocks.apptUpdateMany).toHaveBeenCalledWith({
      where: {
        id: holdId,
        clinicId,
        status: 'held',
        OR: [{ holdExpiresAt: null }, { holdExpiresAt: { lte: now } }],
      },
      data: { status: 'expired' },
    });
    expect(mocks.recordRefundRequired).toHaveBeenCalledWith(expect.anything(), {
      clinicId,
      actorUserId: null,
      appointmentId: holdId,
      paymentId,
      amountPaise: 50000,
      reason: 'late_payment_after_hold_expiry',
    });
    expect(mocks.paymentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('skips refund recording when expiry update affects zero rows and re-reads current state', async () => {
    const confirmedAppt = {
      ...baseAppt,
      status: 'confirmed',
      paymentStatus: 'paid',
      holdExpiresAt: null,
    };
    const paidPayment = { ...basePayment, status: 'paid', providerPaymentId: razorpayPaymentId };
    const refundBoundary = { recordRefundRequired: mocks.recordRefundRequired };

    for (const [rereadAppt, rereadPayment, expected] of [
      [confirmedAppt, paidPayment, 'already_confirmed'],
      [{ ...baseAppt, status: 'expired' }, basePayment, HoldExpiredError],
      [{ ...baseAppt, status: 'cancelled' }, basePayment, HoldNotActiveError],
    ] as const) {
      mocks.recordRefundRequired.mockClear();
      mocks.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
      mocks.apptFindUnique
        .mockResolvedValueOnce(baseAppt)
        .mockResolvedValueOnce(baseAppt)
        .mockResolvedValueOnce({ ...baseAppt, holdExpiresAt: now })
        .mockResolvedValueOnce(rereadAppt);
      mocks.paymentFindFirst
        .mockResolvedValueOnce(basePayment)
        .mockResolvedValueOnce(basePayment)
        .mockResolvedValueOnce(rereadPayment);

      const call = makeVerifyService(refundBoundary).verifyAndConfirmPayment(baseInput);
      if (expected === 'already_confirmed') {
        const res = await call;
        expect(res.alreadyConfirmed).toBe(true);
        expect(res.booking.manageToken).toBeUndefined();
      } else {
        await expect(call).rejects.toBeInstanceOf(expected);
      }
      expect(mocks.recordRefundRequired).not.toHaveBeenCalled();
    }
  });

  it('does not overwrite cancelled or refunded states', async () => {
    mocks.apptFindUnique
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce({ ...baseAppt, status: 'cancelled' });

    await expect(
      makeVerifyService({
        recordRefundRequired: mocks.recordRefundRequired,
      }).verifyAndConfirmPayment(baseInput),
    ).rejects.toBeInstanceOf(HoldNotActiveError);
    expect(mocks.paymentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.recordRefundRequired).toHaveBeenCalledTimes(1);

    mocks.paymentUpdateMany.mockClear();
    mocks.recordRefundRequired.mockClear();
    mocks.paymentFindFirst.mockResolvedValue({ ...basePayment, status: 'refunded' });
    await expect(
      makeVerifyService({
        recordRefundRequired: mocks.recordRefundRequired,
      }).verifyAndConfirmPayment(baseInput),
    ).rejects.toBeInstanceOf(HoldNotActiveError);
    expect(mocks.paymentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.recordRefundRequired).not.toHaveBeenCalled();
  });

  it('aborts transaction without audit or email when payment or appointment update affects zero rows', async () => {
    mocks.paymentUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
      HoldNotActiveError,
    );
    expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();

    mocks.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
      HoldNotActiveError,
    );
    expect(mocks.auditCreate).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('keeps booking confirmed even when post-commit email delivery fails', async () => {
    mocks.sendEmail.mockRejectedValueOnce(new Error('Brevo timeout'));
    const result = await makeVerifyService().verifyAndConfirmPayment(baseInput);
    expect(result.alreadyConfirmed).toBe(false);
    expect(result.booking.status).toBe('confirmed');
    expect(mocks.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'booking.confirmation_email_failed' }),
      }),
    );
  });
});
