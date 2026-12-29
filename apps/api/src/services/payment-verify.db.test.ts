import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HoldExpiredError } from './booking.errors';
import type { EmailMessage } from './email.service';
import { createPaymentOrderService } from './payment-order.service';
import { createPaymentVerifyService } from './payment-verify.service';
import { expectConfirmedBookingEmails } from './payment-verify.test-utils';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { PublicResourceNotFoundError } from './slot-hold.serialization';
import { createSlotHoldService } from './slot-hold.service';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const razorpayConfig = { keyId: 'rzp_test_VerifyDb12', keySecret: 'verify_db_secret_key' };
const sign = (orderId: string, payId: string) =>
  createHmac('sha256', razorpayConfig.keySecret).update(`${orderId}|${payId}`).digest('hex');

/**
 * Payment verification PostgreSQL integration test:
 * capture confirm, idempotency, tenant isolation, concurrency, and late-payment handling.
 */
describe.skipIf(!testDatabaseUrl)('payment verification PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  let otherFx: SlotHoldDbFixture;
  const now = new Date('2026-12-28T00:00:00.000Z');
  const patient = { name: 'Asha Rao', email: 'verify-db@clivora.test', phone: '+91 9876543210' };

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
    otherFx = await setupSlotHoldDbFixture(testDatabaseUrl!);
    const data = { paymentMode: 'online_test' as const };
    await Promise.all([
      fx.prisma.clinic.update({ where: { id: fx.clinicId }, data }),
      otherFx.prisma.clinic.update({ where: { id: otherFx.clinicId }, data }),
    ]);
  });

  afterAll(async () => {
    for (const fixture of [fx, otherFx]) {
      if (fixture?.prisma) {
        await fixture.prisma.payment.deleteMany({ where: { clinicId: fixture.clinicId } });
        await fixture.prisma.auditLog.deleteMany({ where: { clinicId: fixture.clinicId } });
      }
      await cleanupSlotHoldDbFixture(fixture);
    }
  });

  async function createOrderedHold(startsAt: string, orderId: string, holdNow = now) {
    const holdService = createSlotHoldService({ prisma: fx.prisma, now: () => holdNow });
    const created = await holdService.createTemporaryHold({
      clinicSlug: fx.clinicSlug,
      branchId: fx.branchAId,
      doctorId: fx.doctorId,
      serviceId: fx.serviceId,
      visitType: 'in_clinic',
      startsAt,
    });
    await fx.prisma.appointment.update({
      where: { id_clinicId: { id: created.hold.id, clinicId: fx.clinicId } },
      data: { otpVerifiedAt: holdNow, otpVerifiedEmail: patient.email },
    });
    const orderService = createPaymentOrderService({
      prisma: fx.prisma,
      razorpayConfig,
      razorpayClient: {
        createOrder: vi.fn(async ({ amountPaise }) => ({
          orderId,
          amountPaise,
          currency: 'INR' as const,
          status: 'created',
          keyId: razorpayConfig.keyId,
        })),
      },
      now: () => holdNow,
    });
    await orderService.createPaymentOrder({
      clinicSlug: fx.clinicSlug,
      holdId: created.hold.id,
      holdToken: created.holdToken,
      patient,
    });
    return created;
  }

  function makeVerifier(
    orderId: string,
    payId: string,
    sendEmail = vi.fn(async () => {}),
    at = now,
  ) {
    const fetchPayment = vi.fn(async () => ({
      id: payId,
      orderId,
      amountPaise: 50000,
      currency: 'INR' as const,
      status: 'captured',
    }));
    return {
      fetchPayment,
      service: createPaymentVerifyService({
        prisma: fx.prisma,
        emailService: { sendEmail },
        razorpayConfig,
        razorpayClient: { fetchPayment },
        now: () => at,
      }),
    };
  }
  const verifyInput = (holdId: string, holdToken: string, orderId: string, payId: string) => ({
    clinicSlug: fx.clinicSlug,
    holdId,
    holdToken,
    razorpayOrderId: orderId,
    razorpayPaymentId: payId,
    razorpaySignature: sign(orderId, payId),
  });
  const countAudit = (action: string, entityId?: string) =>
    fx.prisma.auditLog.count({
      where: { clinicId: fx.clinicId, action, ...(entityId ? { entityId } : {}) },
    });

  it('verifies payment, confirms once under concurrency, and re-verifies repeat requests', async () => {
    const [orderId, payId] = ['order_DbVerify1', 'pay_DbVerify1'];
    const { hold, holdToken } = await createOrderedHold('2026-12-28T03:30:00.000Z', orderId);
    const sendEmail = vi.fn<(msg: EmailMessage) => Promise<void>>(async () => {});
    const { service, fetchPayment } = makeVerifier(orderId, payId, sendEmail);
    const input = verifyInput(hold.id, holdToken, orderId, payId);

    const [r1, r2] = await Promise.all([
      service.verifyAndConfirmPayment(input),
      service.verifyAndConfirmPayment(input),
    ]);
    expect([r1, r2].filter((r) => !r.alreadyConfirmed && r.booking.manageToken)).toHaveLength(1);
    expect([r1, r2].filter((r) => r.alreadyConfirmed && !r.booking.manageToken)).toHaveLength(1);
    expectConfirmedBookingEmails(
      sendEmail.mock.calls,
      patient.email,
      `${fx.clinicSlug}@clivora.test`,
    );

    const appt = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: hold.id } });
    const payment = await fx.prisma.payment.findFirstOrThrow({
      where: { clinicId: fx.clinicId, providerOrderId: orderId },
    });
    expect(appt).toMatchObject({ status: 'confirmed', paymentStatus: 'paid', holdExpiresAt: null });
    expect(payment).toMatchObject({ status: 'paid', providerPaymentId: payId });
    expect(await countAudit('booking.confirmed_online_test', hold.id)).toBe(1);

    const callsBeforeRepeat = fetchPayment.mock.calls.length;
    const repeat = await service.verifyAndConfirmPayment(input);
    expect(repeat.alreadyConfirmed).toBe(true);
    expect(repeat.booking.manageToken).toBeUndefined();
    expect(fetchPayment).toHaveBeenCalledTimes(callsBeforeRepeat + 1);
    await expect(
      service.verifyAndConfirmPayment({ ...input, clinicSlug: otherFx.clinicSlug }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
  });

  it('expires hold and deduplicates refund_required on concurrent and repeated late capture', async () => {
    const [orderId, payId] = ['order_DbLate1', 'pay_DbLate1'];
    const { hold, holdToken } = await createOrderedHold('2026-12-28T04:00:00.000Z', orderId);
    const expiredAt = new Date(now.getTime() + 15 * 60_000);
    const { service } = makeVerifier(
      orderId,
      payId,
      vi.fn(async () => {}),
      expiredAt,
    );
    const input = verifyInput(hold.id, holdToken, orderId, payId);

    const [l1, l2] = await Promise.allSettled([
      service.verifyAndConfirmPayment(input),
      service.verifyAndConfirmPayment(input),
    ]);
    expect(l1.status === 'rejected' && l1.reason instanceof HoldExpiredError).toBe(true);
    expect(l2.status === 'rejected' && l2.reason instanceof HoldExpiredError).toBe(true);
    await expect(service.verifyAndConfirmPayment(input)).rejects.toBeInstanceOf(HoldExpiredError);

    const appt = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: hold.id } });
    const latePayment = await fx.prisma.payment.findFirstOrThrow({
      where: { clinicId: fx.clinicId, providerOrderId: orderId },
    });
    expect(appt).toMatchObject({ status: 'expired', paymentStatus: 'pending' });
    expect(latePayment).toMatchObject({
      status: 'pending',
      providerPaymentId: payId,
      paidAt: expiredAt,
    });
    expect(await countAudit('appointment.refund_required')).toBe(1);
  });
});
