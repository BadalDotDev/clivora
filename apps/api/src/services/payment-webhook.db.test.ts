import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EmailMessage } from './email.service';
import { createPaymentVerifyService } from './payment-verify.service';
import {
  createDbOrderedHold,
  dbRazorpayConfig,
  makeDbWebhookRaw,
  signDbCheckout,
  signDbWebhook,
} from './payment-webhook.db.test-utils';
import { createPaymentWebhookService } from './payment-webhook.service';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const TEST_EVENT_IDS = ['ev_race', 'ev_late_fail', 'ev_fail', 'ev_retry_cap', 'ev_late'];

describe.skipIf(!testDatabaseUrl)('Razorpay webhook PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-28T00:00:00.000Z');

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
    await fx.prisma.paymentWebhookEvent.deleteMany({
      where: { provider: 'razorpay', eventId: { in: TEST_EVENT_IDS } },
    });
    await fx.prisma.clinic.update({
      where: { id: fx.clinicId },
      data: { paymentMode: 'online_test' },
    });
  });

  afterAll(async () => {
    if (fx?.prisma) {
      await fx.prisma.paymentWebhookEvent.deleteMany({
        where: { provider: 'razorpay', eventId: { in: TEST_EVENT_IDS } },
      });
      await fx.prisma.payment.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.auditLog.deleteMany({ where: { clinicId: fx.clinicId } });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  it('deduplicates concurrent webhooks and races safely with frontend verify', async () => {
    const [ord, pay] = ['order_WhRace1', 'pay_WhRace1'];
    const { hold, holdToken } = await createDbOrderedHold(fx, now, '2026-12-28T05:00:00.000Z', ord);
    const sendEmail = vi.fn<(msg: EmailMessage) => Promise<void>>(async () => {});
    const wh = createPaymentWebhookService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      razorpayConfig: dbRazorpayConfig,
      now: () => now,
    });
    const fetchPayment = vi.fn(async () => ({
      id: pay,
      orderId: ord,
      amountPaise: 50000,
      currency: 'INR' as const,
      status: 'captured',
    }));
    const verify = createPaymentVerifyService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      razorpayConfig: dbRazorpayConfig,
      razorpayClient: { fetchPayment },
      now: () => now,
    });
    const raw = makeDbWebhookRaw('payment.captured', ord, pay);

    await Promise.all([
      wh.processRazorpayWebhook({
        rawBody: raw,
        signature: signDbWebhook(raw),
        eventId: 'ev_race',
      }),
      wh.processRazorpayWebhook({
        rawBody: raw,
        signature: signDbWebhook(raw),
        eventId: 'ev_race',
      }),
      verify.verifyAndConfirmPayment({
        clinicSlug: fx.clinicSlug,
        holdId: hold.id,
        holdToken,
        razorpayOrderId: ord,
        razorpayPaymentId: pay,
        razorpaySignature: signDbCheckout(ord, pay),
      }),
    ]);

    expect(sendEmail).toHaveBeenCalledTimes(2);
    const confirmedCount = await fx.prisma.auditLog.count({
      where: { clinicId: fx.clinicId, action: 'booking.confirmed_online_test', entityId: hold.id },
    });
    expect(confirmedCount).toBe(1);

    const failRaw = makeDbWebhookRaw('payment.failed', ord, pay, { error_code: 'GATEWAY_ERROR' });
    const lateFail = await wh.processRazorpayWebhook({
      rawBody: failRaw,
      signature: signDbWebhook(failRaw),
      eventId: 'ev_late_fail',
    });
    expect(lateFail.outcome).toBe('ignored');
    const saved = await fx.prisma.payment.findFirstOrThrow({ where: { providerOrderId: ord } });
    expect(saved.status).toBe('paid');
  });

  it('handles failed->captured retry and late capture persisting providerPaymentId', async () => {
    const [ordRetry, payRetry] = ['order_WhRetry1', 'pay_WhRetry1'];
    // Branch A fixture window on Monday 2026-12-28 is 09:00-11:00 Asia/Kolkata (03:30-05:30 UTC).
    await createDbOrderedHold(fx, now, '2026-12-28T03:30:00.000Z', ordRetry);
    const sendEmail = vi.fn<(msg: EmailMessage) => Promise<void>>(async () => {});
    const wh = createPaymentWebhookService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      razorpayConfig: dbRazorpayConfig,
      now: () => now,
    });
    const failRaw = makeDbWebhookRaw('payment.failed', ordRetry, 'pay_Failed', {
      error_code: 'BAD_REQUEST_ERROR',
    });
    const failed = await wh.processRazorpayWebhook({
      rawBody: failRaw,
      signature: signDbWebhook(failRaw),
      eventId: 'ev_fail',
    });
    expect(failed.outcome).toBe('failed');

    const capRaw = makeDbWebhookRaw('payment.captured', ordRetry, payRetry);
    const retried = await wh.processRazorpayWebhook({
      rawBody: capRaw,
      signature: signDbWebhook(capRaw),
      eventId: 'ev_retry_cap',
    });
    expect(retried.outcome).toBe('confirmed');
    const retryRow = await fx.prisma.payment.findFirstOrThrow({
      where: { providerOrderId: ordRetry },
    });
    expect(retryRow).toMatchObject({ status: 'paid', providerPaymentId: payRetry });

    const [ordLate, payLate] = ['order_WhLate1', 'pay_WhLate1'];
    const lateTime = new Date(now.getTime() + 15 * 60_000);
    await createDbOrderedHold(fx, now, '2026-12-28T04:00:00.000Z', ordLate);
    const lateWh = createPaymentWebhookService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      razorpayConfig: dbRazorpayConfig,
      now: () => lateTime,
    });
    const lateRaw = makeDbWebhookRaw('payment.captured', ordLate, payLate);
    const late = await lateWh.processRazorpayWebhook({
      rawBody: lateRaw,
      signature: signDbWebhook(lateRaw),
      eventId: 'ev_late',
    });
    expect(late.outcome).toBe('refund_required');
    const lateRow = await fx.prisma.payment.findFirstOrThrow({
      where: { providerOrderId: ordLate },
    });
    expect(lateRow).toMatchObject({
      status: 'pending',
      providerPaymentId: payLate,
      paidAt: lateTime,
    });
  });
});
