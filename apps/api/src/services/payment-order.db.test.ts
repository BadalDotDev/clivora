import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HoldNotActiveError } from './booking.errors';
import { createPaymentOrderService } from './payment-order.service';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { PublicResourceNotFoundError } from './slot-hold.serialization';
import { createSlotHoldService } from './slot-hold.service';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const razorpayConfig = { keyId: 'rzp_test_DbTest1234', keySecret: 'db_test_secret_value' };

/**
 * Payment order PostgreSQL integration test:
 * persistence, tenant isolation, payment status guards, and concurrent winner reuse.
 */
describe.skipIf(!testDatabaseUrl)('payment order PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  let otherFx: SlotHoldDbFixture;
  const now = new Date('2026-12-28T00:00:00.000Z');
  const patient = {
    name: 'Asha Rao',
    email: 'payment-order@clivora.test',
    phone: '+91 9876543210',
  };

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

  async function createVerifiedHold(startsAt: string) {
    const holdService = createSlotHoldService({ prisma: fx.prisma, now: () => now });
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
      data: { otpVerifiedAt: now, otpVerifiedEmail: patient.email },
    });
    return created;
  }

  function makeService(orderIdFactory: () => string) {
    return createPaymentOrderService({
      prisma: fx.prisma,
      razorpayConfig,
      razorpayClient: {
        createOrder: vi.fn(async ({ amountPaise }) => ({
          orderId: orderIdFactory(),
          amountPaise,
          currency: 'INR' as const,
          status: 'created',
          keyId: razorpayConfig.keyId,
        })),
      },
      now: () => now,
    });
  }

  const inputFor = (holdId: string, holdToken: string, clinicSlug = fx.clinicSlug) => ({
    clinicSlug,
    holdId,
    holdToken,
    patient,
  });
  const setStatus = (id: string, paymentStatus: 'failed' | 'paid') =>
    fx.prisma.appointment.update({
      where: { id_clinicId: { id, clinicId: fx.clinicId } },
      data: { paymentStatus },
    });
  const getStatus = async (id: string) =>
    (await fx.prisma.appointment.findUniqueOrThrow({ where: { id } })).paymentStatus;
  const countPayments = (id: string, clinicId = fx.clinicId) =>
    fx.prisma.payment.count({ where: { clinicId, appointmentId: id } });
  const countAudits = (entityId: string | undefined) =>
    fx.prisma.auditLog.count({
      where: {
        clinicId: fx.clinicId,
        action: 'payment.order_created',
        entity: 'payment',
        entityId,
      },
    });

  it('persists order, links patient, records audit log, and blocks cross-tenant access', async () => {
    const { hold, holdToken } = await createVerifiedHold('2026-12-28T03:30:00.000Z');
    const order = await makeService(() => 'order_DbPersist1').createPaymentOrder(
      inputFor(hold.id, holdToken),
    );
    expect(order).toEqual({
      orderId: 'order_DbPersist1',
      provider: 'razorpay',
      amountPaise: 50000,
      currency: 'INR',
      keyId: razorpayConfig.keyId,
    });

    const appt = await fx.prisma.appointment.findUniqueOrThrow({ where: { id: hold.id } });
    const payments = await fx.prisma.payment.findMany({
      where: { clinicId: fx.clinicId, appointmentId: hold.id },
    });
    expect(appt.paymentStatus).toBe('pending');
    expect(appt.patientId).not.toBeNull();
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      clinicId: fx.clinicId,
      appointmentId: hold.id,
      providerOrderId: 'order_DbPersist1',
      status: 'pending',
    });
    expect(await countAudits(payments[0]?.id)).toBe(1);

    await expect(
      makeService(() => 'order_WrongTenant').createPaymentOrder(
        inputFor(hold.id, holdToken, otherFx.clinicSlug),
      ),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    expect(await countPayments(hold.id, otherFx.clinicId)).toBe(0);
  });

  it('transitions failed to pending and rejects protected payment states', async () => {
    const failedHold = await createVerifiedHold('2026-12-28T04:00:00.000Z');
    await setStatus(failedHold.hold.id, 'failed');
    await makeService(() => 'order_RetryFailed').createPaymentOrder(
      inputFor(failedHold.hold.id, failedHold.holdToken),
    );
    expect(await getStatus(failedHold.hold.id)).toBe('pending');

    const protectedHold = await createVerifiedHold('2026-12-28T04:30:00.000Z');
    await setStatus(protectedHold.hold.id, 'paid');
    await expect(
      makeService(() => 'order_ShouldFail').createPaymentOrder(
        inputFor(protectedHold.hold.id, protectedHold.holdToken),
      ),
    ).rejects.toBeInstanceOf(HoldNotActiveError);
    expect(await getStatus(protectedHold.hold.id)).toBe('paid');
    expect(await countPayments(protectedHold.hold.id)).toBe(0);
  });

  it('reuses the winning order under concurrent requests without duplicate rows', async () => {
    const { hold, holdToken } = await createVerifiedHold('2026-12-28T05:00:00.000Z');
    let counter = 0;
    const service = makeService(() => `order_Concurrent_${++counter}`);
    const input = inputFor(hold.id, holdToken);

    const [r1, r2] = await Promise.all([
      service.createPaymentOrder(input),
      service.createPaymentOrder(input),
    ]);
    expect(r1.orderId).toBe(r2.orderId);

    const payments = await fx.prisma.payment.findMany({
      where: { clinicId: fx.clinicId, appointmentId: hold.id },
    });
    expect(payments).toHaveLength(1);
    expect(payments[0]?.providerOrderId).toBe(r1.orderId);
    expect(await countAudits(payments[0]?.id)).toBe(1);
  });
});
