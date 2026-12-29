import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPaymentWebhookService } from './payment-webhook.service';
import {
  makePaymentPayload,
  makeRawBody,
  makeWebhookApptRow,
  makeWebhookPaymentRow,
  makeWebhookPrismaMock,
  now,
  paymentId,
  signWebhook,
  WEBHOOK_SECRET,
} from './payment-webhook.test-utils';

beforeEach(() => {
  vi.restoreAllMocks();
});

function makeService(mock: ReturnType<typeof makeWebhookPrismaMock>) {
  return createPaymentWebhookService({
    prisma: mock.prisma,
    emailService: { sendEmail: mock.sendEmail },
    razorpayConfig: { webhookSecret: WEBHOOK_SECRET },
    now: () => now,
  });
}

describe('paymentWebhookService outcomes', () => {
  it('records refund_required on late capture without sending confirmation emails', async () => {
    const expiredAt = new Date(now.getTime() - 1000);
    const lateMock = makeWebhookPrismaMock(makeWebhookApptRow({ holdExpiresAt: expiredAt }));
    const raw = makeRawBody(makePaymentPayload('payment.captured'));

    const res = await makeService(lateMock).processRazorpayWebhook({
      rawBody: raw,
      signature: signWebhook(raw),
      eventId: 'ev_late',
    });

    expect(res.outcome).toBe('refund_required');
    expect(lateMock.tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'appointment.refund_required' }),
      }),
    );
    expect(lateMock.sendEmail).not.toHaveBeenCalled();
  });

  it('records conflict without overwriting a different captured payment ID', async () => {
    const mock = makeWebhookPrismaMock(
      makeWebhookApptRow(),
      makeWebhookPaymentRow({ providerPaymentId: 'pay_Other' }),
    );
    const raw = makeRawBody(makePaymentPayload('payment.captured'));

    const res = await makeService(mock).processRazorpayWebhook({
      rawBody: raw,
      signature: signWebhook(raw),
      eventId: 'ev_conf',
    });

    expect(res.outcome).toBe('conflict');
    expect(mock.tx.payment.updateMany).not.toHaveBeenCalled();
    expect(mock.tx.auditLog.create).toHaveBeenCalledTimes(1);
    expect(mock.tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'payment.duplicate_capture_conflict' }),
      }),
    );
  });

  it('ignores amount/currency mismatches and already-refunded payments without refund_required', async () => {
    const svc = makeService(makeWebhookPrismaMock());
    for (const override of [{ amount: 49999 }, { currency: 'USD' }]) {
      const raw = makeRawBody(makePaymentPayload('payment.captured', override));
      const res = await svc.processRazorpayWebhook({
        rawBody: raw,
        signature: signWebhook(raw),
        eventId: `ev_mismatch_${JSON.stringify(override)}`,
      });
      expect(res.outcome).toBe('ignored');
    }

    const refundedMock = makeWebhookPrismaMock(
      makeWebhookApptRow({ status: 'cancelled', paymentStatus: 'refunded' }),
      makeWebhookPaymentRow({ status: 'refunded', providerPaymentId: paymentId }),
    );
    const raw = makeRawBody(makePaymentPayload('payment.captured'));
    const refunded = await makeService(refundedMock).processRazorpayWebhook({
      rawBody: raw,
      signature: signWebhook(raw),
      eventId: 'ev_refunded',
    });
    expect(refunded.outcome).toBe('ignored');
    expect(refundedMock.tx.auditLog.create).not.toHaveBeenCalled();
    expect(refundedMock.tx.payment.updateMany).not.toHaveBeenCalled();
  });

  it('flags refund_required for cancelled appointments and holds missing OTP verification', async () => {
    const raw = makeRawBody(makePaymentPayload('payment.captured'));
    for (const [label, apptOverride] of [
      ['ev_cancelled', { status: 'cancelled' as const }],
      ['ev_no_otp', { otpVerifiedAt: null, otpVerifiedEmail: null }],
    ] as const) {
      const mock = makeWebhookPrismaMock(makeWebhookApptRow(apptOverride));
      const res = await makeService(mock).processRazorpayWebhook({
        rawBody: raw,
        signature: signWebhook(raw),
        eventId: label,
      });
      expect(res.outcome).toBe('refund_required');
      expect(mock.tx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'appointment.refund_required' }),
        }),
      );
      expect(mock.sendEmail).not.toHaveBeenCalled();
    }
  });

  it('allows failed->captured retry when the hold remains eligible', async () => {
    const mock = makeWebhookPrismaMock(
      makeWebhookApptRow({ paymentStatus: 'failed' }),
      makeWebhookPaymentRow({ status: 'failed' }),
    );
    const raw = makeRawBody(makePaymentPayload('payment.captured'));

    const res = await makeService(mock).processRazorpayWebhook({
      rawBody: raw,
      signature: signWebhook(raw),
      eventId: 'ev_retry',
    });

    expect(res.outcome).toBe('confirmed');
    expect(mock.sendEmail).toHaveBeenCalledTimes(2);
  });

  it('records payment.failed without providerPaymentId and never downgrades paid rows', async () => {
    const mock = makeWebhookPrismaMock();
    const failRaw = makeRawBody(
      makePaymentPayload('payment.failed', { error_code: 'BAD_REQUEST_ERROR' }),
    );

    const res = await makeService(mock).processRazorpayWebhook({
      rawBody: failRaw,
      signature: signWebhook(failRaw),
      eventId: 'ev_fail1',
    });

    expect(res.outcome).toBe('failed');
    expect(mock.tx.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'failed', failureReason: 'BAD_REQUEST_ERROR' }),
      }),
    );
    expect(JSON.stringify(mock.tx.payment.updateMany.mock.calls)).not.toContain(
      'providerPaymentId',
    );

    const paidMock = makeWebhookPrismaMock(
      makeWebhookApptRow({ status: 'confirmed', paymentStatus: 'paid' }),
      makeWebhookPaymentRow({ status: 'paid', providerPaymentId: paymentId }),
    );
    const ignored = await makeService(paidMock).processRazorpayWebhook({
      rawBody: failRaw,
      signature: signWebhook(failRaw),
      eventId: 'ev_fail_late',
    });

    expect(ignored.outcome).toBe('ignored');
    expect(paidMock.tx.payment.updateMany).not.toHaveBeenCalled();
  });
});
