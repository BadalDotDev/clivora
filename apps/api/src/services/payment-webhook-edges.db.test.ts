import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EmailMessage } from './email.service';
import {
  createDbOrderedHold,
  dbRazorpayConfig,
  makeDbWebhookRaw,
  signDbWebhook,
} from './payment-webhook.db.test-utils';
import { createPaymentWebhookService } from './payment-webhook.service';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const RUN_ID = randomUUID().slice(0, 8);
const EV_ROLLBACK = `ev_edge_rollback_${RUN_ID}`;
const EV_CAP_A = `ev_edge_cap_a_${RUN_ID}`;
const EV_CAP_B = `ev_edge_cap_b_${RUN_ID}`;
const EDGE_EVENT_IDS = [EV_ROLLBACK, EV_CAP_A, EV_CAP_B];

describe.skipIf(!testDatabaseUrl)('Razorpay webhook edge-case PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-28T00:00:00.000Z');

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
    await fx.prisma.clinic.update({
      where: { id: fx.clinicId },
      data: { paymentMode: 'online_test' },
    });
  });

  afterAll(async () => {
    if (fx?.prisma) {
      await fx.prisma.paymentWebhookEvent.deleteMany({
        where: { provider: 'razorpay', eventId: { in: EDGE_EVENT_IDS } },
      });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  it('rolls back event claim when transition throws so Razorpay retry succeeds', async () => {
    const [ord, pay] = [`order_WhRb_${RUN_ID}`, `pay_WhRb_${RUN_ID}`];
    // Branch A fixture window on Monday 2026-12-28 is 09:00-11:00 Asia/Kolkata (03:30-05:30 UTC).
    await createDbOrderedHold(fx, now, '2026-12-28T03:30:00.000Z', ord);
    const sendEmail = vi.fn<(msg: EmailMessage) => Promise<void>>(async () => {});
    const raw = makeDbWebhookRaw('payment.captured', ord, pay);

    const failing = createPaymentWebhookService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      razorpayConfig: dbRazorpayConfig,
      refundBoundary: {
        recordRefundRequired: async () => {
          throw new Error('simulated_tx_failure');
        },
      },
      now: () => new Date(now.getTime() + 15 * 60_000),
    });

    await expect(
      failing.processRazorpayWebhook({
        rawBody: raw,
        signature: signDbWebhook(raw),
        eventId: EV_ROLLBACK,
      }),
    ).rejects.toThrow('simulated_tx_failure');

    const storedEvent = await fx.prisma.paymentWebhookEvent.findFirst({
      where: { provider: 'razorpay', eventId: EV_ROLLBACK },
    });
    expect(storedEvent).toBeNull();

    const retry = createPaymentWebhookService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      razorpayConfig: dbRazorpayConfig,
      now: () => new Date(now.getTime() + 15 * 60_000),
    });
    const res = await retry.processRazorpayWebhook({
      rawBody: raw,
      signature: signDbWebhook(raw),
      eventId: EV_ROLLBACK,
    });
    expect(res.outcome).toBe('refund_required');
  });

  it('handles concurrent different event IDs and different captured payment IDs safely', async () => {
    const [ord, payA, payB] = [`order_WhCf_${RUN_ID}`, `pay_CfA_${RUN_ID}`, `pay_CfB_${RUN_ID}`];
    await createDbOrderedHold(fx, now, '2026-12-28T04:00:00.000Z', ord);
    const sendEmail = vi.fn<(msg: EmailMessage) => Promise<void>>(async () => {});
    const wh = createPaymentWebhookService({
      prisma: fx.prisma,
      emailService: { sendEmail },
      razorpayConfig: dbRazorpayConfig,
      now: () => now,
    });
    const rawA = makeDbWebhookRaw('payment.captured', ord, payA);
    const rawB = makeDbWebhookRaw('payment.captured', ord, payB);

    const [rA, rB] = await Promise.all([
      wh.processRazorpayWebhook({
        rawBody: rawA,
        signature: signDbWebhook(rawA),
        eventId: EV_CAP_A,
      }),
      wh.processRazorpayWebhook({
        rawBody: rawB,
        signature: signDbWebhook(rawB),
        eventId: EV_CAP_B,
      }),
    ]);

    expect([rA.outcome, rB.outcome].sort()).toEqual(['confirmed', 'conflict']);
    expect(sendEmail).toHaveBeenCalledTimes(2);
    const saved = await fx.prisma.payment.findFirstOrThrow({ where: { providerOrderId: ord } });
    expect(saved.status).toBe('paid');
    expect([payA, payB]).toContain(saved.providerPaymentId);
    const conflictCount = await fx.prisma.auditLog.count({
      where: {
        clinicId: fx.clinicId,
        action: 'payment.duplicate_capture_conflict',
        entityId: saved.id,
      },
    });
    const refundCount = await fx.prisma.auditLog.count({
      where: { clinicId: fx.clinicId, action: 'appointment.refund_required', entityId: saved.id },
    });
    expect(conflictCount).toBe(1);
    expect(refundCount).toBe(0);
  });
});
