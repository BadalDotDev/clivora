import { createHmac } from 'node:crypto';
import { vi } from 'vitest';
import { createPaymentOrderService } from './payment-order.service';
import type { SlotHoldDbFixture } from './slot-hold.db.test-utils';
import { createSlotHoldService } from './slot-hold.service';

export const dbRazorpayConfig = {
  keyId: 'rzp_test_WhDb12',
  keySecret: 'wh_db_secret_key',
  webhookSecret: 'whsec_db_secret_key',
};

export const dbPatient = {
  name: 'Asha Rao',
  email: 'wh-db@clivora.test',
  phone: '+91 9876543210',
};

export const signDbCheckout = (ord: string, pay: string) =>
  createHmac('sha256', dbRazorpayConfig.keySecret).update(`${ord}|${pay}`).digest('hex');

export const signDbWebhook = (raw: Buffer) =>
  createHmac('sha256', dbRazorpayConfig.webhookSecret).update(raw).digest('hex');

export const makeDbWebhookRaw = (
  event: string,
  ord: string,
  pay: string,
  extra: Record<string, unknown> = {},
) =>
  Buffer.from(
    JSON.stringify({
      event,
      payload: {
        payment: {
          entity: {
            id: pay,
            order_id: ord,
            amount: 50000,
            currency: 'INR',
            status: event === 'payment.captured' ? 'captured' : 'failed',
            ...extra,
          },
        },
      },
    }),
    'utf8',
  );

export async function createDbOrderedHold(
  fx: SlotHoldDbFixture,
  now: Date,
  startsAt: string,
  ord: string,
) {
  const holds = createSlotHoldService({ prisma: fx.prisma, now: () => now });
  const created = await holds.createTemporaryHold({
    clinicSlug: fx.clinicSlug,
    branchId: fx.branchAId,
    doctorId: fx.doctorId,
    serviceId: fx.serviceId,
    visitType: 'in_clinic',
    startsAt,
  });
  await fx.prisma.appointment.update({
    where: { id_clinicId: { id: created.hold.id, clinicId: fx.clinicId } },
    data: { otpVerifiedAt: now, otpVerifiedEmail: dbPatient.email },
  });
  const orders = createPaymentOrderService({
    prisma: fx.prisma,
    razorpayConfig: dbRazorpayConfig,
    razorpayClient: {
      createOrder: vi.fn(async ({ amountPaise }) => ({
        orderId: ord,
        amountPaise,
        currency: 'INR' as const,
        status: 'created',
        keyId: dbRazorpayConfig.keyId,
      })),
    },
    now: () => now,
  });
  await orders.createPaymentOrder({
    clinicSlug: fx.clinicSlug,
    holdId: created.hold.id,
    holdToken: created.holdToken,
    patient: dbPatient,
  });
  return created;
}
