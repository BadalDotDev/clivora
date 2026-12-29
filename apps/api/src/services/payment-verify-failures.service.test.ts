import { beforeEach, describe, expect, it } from 'vitest';
import { HoldExpiredError, HoldNotActiveError } from './booking.errors';
import {
  baseAppt,
  baseInput,
  basePayment,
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

describe('createPaymentVerifyService failure paths', () => {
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

  it('throws HoldExpiredError when another request already expired the hold and recorded capture', async () => {
    mocks.apptFindUnique
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce({ ...baseAppt, status: 'expired' });
    mocks.paymentFindFirst
      .mockResolvedValueOnce({ ...basePayment, providerPaymentId: razorpayPaymentId })
      .mockResolvedValueOnce({ ...basePayment, providerPaymentId: razorpayPaymentId });
    mocks.paymentUpdateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      makeVerifyService({
        recordRefundRequired: mocks.recordRefundRequired,
      }).verifyAndConfirmPayment(baseInput),
    ).rejects.toBeInstanceOf(HoldExpiredError);

    expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
    expect(mocks.paymentUpdateMany).toHaveBeenCalledWith({
      where: {
        id: paymentId,
        clinicId,
        provider: 'razorpay',
        providerPaymentId: null,
        status: { in: ['pending', 'failed'] },
      },
      data: { providerPaymentId: razorpayPaymentId, paidAt: now },
    });
    expect(mocks.recordRefundRequired).toHaveBeenCalledWith(expect.anything(), {
      clinicId,
      actorUserId: null,
      appointmentId: holdId,
      paymentId,
      amountPaise: 50000,
      reason: 'late_payment_after_hold_expiry',
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('throws HoldExpiredError and persists late capture when hold was already expired without payment id', async () => {
    mocks.apptFindUnique
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce({ ...baseAppt, status: 'expired' });

    await expect(
      makeVerifyService({
        recordRefundRequired: mocks.recordRefundRequired,
      }).verifyAndConfirmPayment(baseInput),
    ).rejects.toBeInstanceOf(HoldExpiredError);

    expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
    expect(mocks.paymentUpdateMany).toHaveBeenCalledWith({
      where: {
        id: paymentId,
        clinicId,
        provider: 'razorpay',
        providerPaymentId: null,
        status: { in: ['pending', 'failed'] },
      },
      data: { providerPaymentId: razorpayPaymentId, paidAt: now },
    });
    expect(mocks.recordRefundRequired).toHaveBeenCalledWith(expect.anything(), {
      clinicId,
      actorUserId: null,
      appointmentId: holdId,
      paymentId,
      amountPaise: 50000,
      reason: 'late_payment_after_hold_expiry',
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
