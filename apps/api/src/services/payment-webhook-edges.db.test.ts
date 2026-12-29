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
const EDGE_EVENT_IDS = ['ev_edge_rollback', 'ev_edge_cap_a', 'ev_edge_cap_b'];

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
      await fx.prisma.payment.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.auditLog.deleteMany({ where: { clinicId: fx.clinicId } });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  it('rolls back event claim when transition throws so Razorpay retry succeeds', async () => {
    const [ord, pay] = ['order_WhRollback1', 'pay_WhRollback1'];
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
        eventId: 'ev_edge_rollback',
      }),
    ).rejects.toThrow('simulated_tx_failure');

    const storedEvent = await fx.prisma.paymentWebhookEvent.findFirst({
      where: { provider: 'razorpay', eventId: 'ev_edge_rollback' },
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
      eventId: 'ev_edge_rollback',
    });
    expect(res.outcome).toBe('refund_required');
  });

  it('handles concurrent different event IDs and different captured payment IDs safely', async () => {
    const [ord, payA, payB] = ['order_WhConflict1', 'pay_ConflictA', 'pay_ConflictB'];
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
        eventId: 'ev_edge_cap_a',
      }),
      wh.processRazorpayWebhook({
        rawBody: rawB,
        signature: signDbWebhook(rawB),
        eventId: 'ev_edge_cap_b',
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
