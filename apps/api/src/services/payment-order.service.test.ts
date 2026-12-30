import { beforeEach, describe, expect, it } from 'vitest';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
  OtpRequiredError,
} from './booking.errors';
import { generateHoldToken } from './hold-token';
import {
  baseAppt,
  baseInput,
  clinicId,
  doctorId,
  holdId,
  makePaymentOrderService,
  mocks,
  now,
  paymentId,
  razorpayConfig,
  resetPaymentOrderMocks,
} from './payment-order.test-utils';
import {
  HoldExpiringSoonError,
  InvalidPaymentModeError,
  MinimumPaymentAmountError,
} from './payment.errors';
import { RazorpayConfigurationError } from './razorpay-http';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

beforeEach(() => {
  resetPaymentOrderMocks('order_Test123');
});

describe('createPaymentOrderService validation and reuse', () => {
  it('rejects malformed input and missing or live Razorpay configuration before DB work', async () => {
    const badInput = { ...baseInput, amountPaise: 100 } as unknown as typeof baseInput;
    await expect(makePaymentOrderService().createPaymentOrder(badInput)).rejects.toThrow();
    await expect(
      makePaymentOrderService({ keyId: undefined, keySecret: 'secret' }).createPaymentOrder(
        baseInput,
      ),
    ).rejects.toBeInstanceOf(RazorpayConfigurationError);
    await expect(
      makePaymentOrderService({ keyId: 'rzp_live_1234', keySecret: 'secret' }).createPaymentOrder(
        baseInput,
      ),
    ).rejects.toBeInstanceOf(RazorpayConfigurationError);
    expect(mocks.clinicFindUnique).not.toHaveBeenCalled();
  });

  it('rejects invalid hold ownership, unverified OTP, email mismatch, wrong mode, and < 100 paise', async () => {
    await expect(
      makePaymentOrderService().createPaymentOrder({
        ...baseInput,
        holdToken: generateHoldToken(),
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    for (const [override, err] of [
      [{ otpVerifiedAt: null, otpVerifiedEmail: null }, OtpRequiredError],
      [{ otpVerifiedEmail: 'other@clivora.test' }, OtpRequiredError],
      [{ paymentMode: 'pay_at_clinic' }, InvalidPaymentModeError],
      [{ pricePaise: 99 }, MinimumPaymentAmountError],
      [{ status: 'confirmed' }, BookingAlreadyConfirmedError],
      [{ status: 'cancelled' }, HoldNotActiveError],
    ] as const) {
      mocks.apptFindUnique
        .mockResolvedValueOnce(baseAppt)
        .mockResolvedValueOnce({ ...baseAppt, ...override });
      await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
        err,
      );
    }
    expect(mocks.patientUpsert).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it('commits expired status before throwing for expired or missing-expiry holds', async () => {
    for (const holdExpiresAt of [now, null]) {
      mocks.apptFindUnique
        .mockResolvedValueOnce(baseAppt)
        .mockResolvedValueOnce({ ...baseAppt, holdExpiresAt });
      await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
        HoldExpiredError,
      );
      expect(mocks.apptUpdateMany).toHaveBeenCalledWith({
        where: { id: holdId, clinicId, status: 'held' },
        data: { status: 'expired' },
      });
    }
    expect(mocks.patientUpsert).not.toHaveBeenCalled();
  });

  it('returns HoldExpiredError without updating DB when hold is already expired', async () => {
    mocks.apptFindUnique
      .mockResolvedValueOnce(baseAppt)
      .mockResolvedValueOnce({ ...baseAppt, status: 'expired', holdExpiresAt: now });
    await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
      HoldExpiredError,
    );
    expect(mocks.apptUpdateMany).not.toHaveBeenCalled();
    expect(mocks.patientUpsert).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it('rejects new order creation with < 90s left, but reuses matching pending order', async () => {
    const soonAppt = { ...baseAppt, holdExpiresAt: new Date(now.getTime() + 89_000) };
    mocks.apptFindUnique.mockResolvedValueOnce(baseAppt).mockResolvedValueOnce(soonAppt);
    await expect(makePaymentOrderService().createPaymentOrder(baseInput)).rejects.toBeInstanceOf(
      HoldExpiringSoonError,
    );
    expect(mocks.createOrder).not.toHaveBeenCalled();
    expect(mocks.patientUpsert).not.toHaveBeenCalled();

    mocks.apptFindUnique.mockResolvedValueOnce(baseAppt).mockResolvedValueOnce(soonAppt);
    mocks.paymentFindFirst.mockResolvedValueOnce({
      providerOrderId: 'order_Existing',
      amountPaise: 50000,
      currency: 'INR',
    });
    const reused = await makePaymentOrderService().createPaymentOrder(baseInput);
    expect(reused).toEqual({
      orderId: 'order_Existing',
      provider: 'razorpay',
      amountPaise: 50000,
      currency: 'INR',
      keyId: razorpayConfig.keyId,
    });
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it('creates order in two phases with clinic->doctor lock, tenant scope, and audit log', async () => {
    const result = await makePaymentOrderService().createPaymentOrder(baseInput);

    expect(result).toEqual({
      orderId: 'order_Test123',
      provider: 'razorpay',
      amountPaise: 50000,
      currency: 'INR',
      keyId: razorpayConfig.keyId,
    });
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
    expect(mocks.paymentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          clinicId,
          appointmentId: holdId,
          provider: 'razorpay',
          providerOrderId: 'order_Test123',
          currency: 'INR',
          amountPaise: 50000,
          status: 'pending',
        }),
      }),
    );
    expect(mocks.auditCreate).toHaveBeenCalledWith({
      data: {
        clinicId,
        actorUserId: null,
        action: 'payment.order_created',
        entity: 'payment',
        entityId: paymentId,
        details: {
          appointmentId: holdId,
          provider: 'razorpay',
          amountPaise: 50000,
          currency: 'INR',
        },
      },
    });
  });
});
