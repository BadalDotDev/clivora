import { beforeEach, describe, expect, it } from 'vitest';
import { hashHoldToken } from './hold-token';
import {
  baseAppt,
  baseInput,
  basePayment,
  capturedProviderPayment,
  clinicId,
  doctorId,
  expectConfirmedBookingEmails,
  holdId,
  makeVerifyService,
  mocks,
  paymentId,
  razorpayOrderId,
  razorpayPaymentId,
  resetVerifyMocks,
  signCheckout,
} from './payment-verify.test-utils';
import {
  InvalidPaymentSignatureError,
  PaymentNotCapturedError,
  PaymentOrderMismatchError,
  PaymentVerificationMismatchError,
} from './payment.errors';

beforeEach(() => {
  resetVerifyMocks();
});

describe('createPaymentVerifyService validation and happy path', () => {
  it('rejects client-controlled fields and invalid checkout signatures before DB or HTTP work', async () => {
    const tampered = { ...baseInput, amountPaise: 100 } as unknown as typeof baseInput;
    await expect(makeVerifyService().verifyAndConfirmPayment(tampered)).rejects.toThrow();

    await expect(
      makeVerifyService().verifyAndConfirmPayment({
        ...baseInput,
        razorpaySignature: signCheckout(razorpayOrderId, razorpayPaymentId, 'wrong_secret'),
      }),
    ).rejects.toBeInstanceOf(InvalidPaymentSignatureError);

    expect(mocks.clinicFindUnique).not.toHaveBeenCalled();
    expect(mocks.fetchPayment).not.toHaveBeenCalled();
  });

  it('rejects missing orders and mismatched payment IDs', async () => {
    mocks.paymentFindFirst.mockResolvedValueOnce(null);
    await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
      PaymentOrderMismatchError,
    );

    mocks.paymentFindFirst.mockResolvedValueOnce({
      ...basePayment,
      providerPaymentId: 'pay_Other999',
    });
    await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
      PaymentOrderMismatchError,
    );
    expect(mocks.fetchPayment).not.toHaveBeenCalled();
  });

  it('rejects authorized, created, mismatched amount/currency/order/id provider payments', async () => {
    for (const badStatus of ['authorized', 'created', 'failed']) {
      mocks.fetchPayment.mockResolvedValueOnce({ ...capturedProviderPayment, status: badStatus });
      await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
        PaymentNotCapturedError,
      );
    }

    for (const badField of [
      { id: 'pay_Different' },
      { orderId: 'order_Different' },
      { amountPaise: 49999 },
      { currency: 'USD' as unknown as 'INR' },
    ]) {
      mocks.fetchPayment.mockResolvedValueOnce({ ...capturedProviderPayment, ...badField });
      await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
        PaymentVerificationMismatchError,
      );
    }
    expect(mocks.paymentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
  });

  it('atomically marks payment paid, confirms appointment, writes audit log, and sends .ics email', async () => {
    const result = await makeVerifyService().verifyAndConfirmPayment(baseInput);

    expect(result.alreadyConfirmed).toBe(false);
    expect(result.booking).toMatchObject({
      appointmentId: holdId,
      status: 'confirmed',
      paymentMode: 'online_test',
      paymentStatus: 'paid',
      currency: 'INR',
      pricePaise: 50000,
    });
    expect(result.booking.manageToken).toMatch(/^[a-f0-9]{64}$/);
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
    expect(mocks.queryRaw).toHaveBeenNthCalledWith(
      1,
      expect.arrayContaining([expect.stringContaining('FOR SHARE')]),
      clinicId,
    );
    expect(mocks.queryRaw).toHaveBeenNthCalledWith(
      2,
      expect.arrayContaining([expect.stringContaining('FOR UPDATE')]),
      doctorId,
      clinicId,
    );
    expect(mocks.paymentUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: paymentId,
          clinicId,
          appointmentId: holdId,
          status: { in: ['pending', 'failed'] },
          amountPaise: 50000,
          currency: 'INR',
        }),
        data: expect.objectContaining({ status: 'paid', providerPaymentId: razorpayPaymentId }),
      }),
    );
    expect(mocks.apptUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: holdId, clinicId, status: 'held' }),
        data: expect.objectContaining({
          status: 'confirmed',
          paymentStatus: 'paid',
          holdExpiresAt: null,
          manageTokenHash: hashHoldToken(result.booking.manageToken!),
        }),
      }),
    );
    expect(mocks.auditCreate).toHaveBeenCalledWith({
      data: {
        clinicId,
        actorUserId: null,
        action: 'booking.confirmed_online_test',
        entity: 'appointment',
        entityId: holdId,
        details: {
          paymentId,
          provider: 'razorpay',
          paymentMode: 'online_test',
          paymentStatus: 'paid',
          amountPaise: 50000,
          currency: 'INR',
          visitType: 'in_clinic',
        },
      },
    });
    expectConfirmedBookingEmails(
      mocks.sendEmail.mock.calls,
      'asha@clivora.test',
      'dr.asha@clivora.test',
    );
  });

  it('still verifies with Razorpay on repeat confirm and omits manageToken, email, and audit', async () => {
    mocks.apptFindUnique.mockResolvedValue({
      ...baseAppt,
      status: 'confirmed',
      paymentStatus: 'paid',
      holdExpiresAt: null,
    });
    mocks.paymentFindFirst.mockResolvedValue({
      ...basePayment,
      status: 'paid',
      providerPaymentId: razorpayPaymentId,
    });

    const result = await makeVerifyService().verifyAndConfirmPayment(baseInput);
    expect(result.alreadyConfirmed).toBe(true);
    expect(result.booking.manageToken).toBeUndefined();
    expect(mocks.fetchPayment).toHaveBeenCalledTimes(1);
    expect(mocks.fetchPayment).toHaveBeenCalledWith(razorpayPaymentId);
    expect(mocks.paymentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();

    mocks.fetchPayment.mockResolvedValueOnce({ ...capturedProviderPayment, amountPaise: 49999 });
    await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
      PaymentVerificationMismatchError,
    );

    mocks.fetchPayment.mockResolvedValueOnce({ ...capturedProviderPayment, status: 'authorized' });
    await expect(makeVerifyService().verifyAndConfirmPayment(baseInput)).rejects.toBeInstanceOf(
      PaymentNotCapturedError,
    );
    expect(mocks.paymentUpdateMany).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
