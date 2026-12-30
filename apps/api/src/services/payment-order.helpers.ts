import {
  bookingPaymentOrderResponseSchema,
  MIN_ONLINE_PAYMENT_PAISE,
  type BookingPaymentOrderResponse,
} from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { HoldNotActiveError } from './booking.errors';
import { verifyHoldTokenHash } from './hold-token';
import type { OrderErrorOutcomeKind } from './payment.errors';

export const RAZORPAY_PROVIDER = 'razorpay';

const HOLD_ORDER_SELECT = {
  id: true,
  patientId: true,
  status: true,
  pricePaise: true,
  paymentMode: true,
  paymentStatus: true,
  holdExpiresAt: true,
  holdTokenHash: true,
  otpVerifiedAt: true,
  otpVerifiedEmail: true,
} as const;

type OrderHoldRow = {
  id: string;
  patientId: string | null;
  status: string;
  pricePaise: number;
  paymentMode: string;
  paymentStatus: string;
  holdExpiresAt: Date | null;
  holdTokenHash: string | null;
  otpVerifiedAt: Date | null;
  otpVerifiedEmail: string | null;
};

export type ValidHoldForOrder = OrderHoldRow & { holdExpiresAt: Date };

export async function loadAndValidateOrderHold(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | 'appointment'>,
  params: {
    clinicId: string;
    doctorId: string;
    holdId: string;
    holdToken: string;
    email: string;
    currentTime: Date;
    expectedAmountPaise?: number;
  },
): Promise<{ ok: true; appt: ValidHoldForOrder } | { ok: false; kind: OrderErrorOutcomeKind }> {
  await lockClinicAndDoctorByIds(tx, params.clinicId, params.doctorId);

  const appt = await tx.appointment.findUnique({
    where: { id_clinicId: { id: params.holdId, clinicId: params.clinicId } },
    select: HOLD_ORDER_SELECT,
  });

  if (!appt || !verifyHoldTokenHash(params.holdToken, appt.holdTokenHash)) {
    return { ok: false, kind: 'not_found' };
  }
  if (appt.status === 'confirmed') {
    return { ok: false, kind: 'already_confirmed' };
  }
  if (appt.status === 'held' && (!appt.holdExpiresAt || appt.holdExpiresAt <= params.currentTime)) {
    await tx.appointment.updateMany({
      where: { id: appt.id, clinicId: params.clinicId, status: 'held' },
      data: { status: 'expired' },
    });
    return { ok: false, kind: 'expired' };
  }
  if (appt.status === 'expired') return { ok: false, kind: 'expired' };
  if (appt.status !== 'held' || !appt.holdExpiresAt) {
    return { ok: false, kind: 'not_active' };
  }
  if (appt.paymentMode !== 'online_test') {
    return { ok: false, kind: 'invalid_mode' };
  }
  if (appt.paymentStatus !== 'pending' && appt.paymentStatus !== 'failed') {
    return { ok: false, kind: 'not_active' };
  }
  if (appt.pricePaise < MIN_ONLINE_PAYMENT_PAISE) {
    return { ok: false, kind: 'min_amount' };
  }
  if (params.expectedAmountPaise !== undefined && appt.pricePaise !== params.expectedAmountPaise) {
    return { ok: false, kind: 'amount_changed' };
  }
  if (!appt.otpVerifiedAt || !appt.otpVerifiedEmail || appt.otpVerifiedEmail !== params.email) {
    return { ok: false, kind: 'otp_required' };
  }
  return { ok: true, appt: { ...appt, holdExpiresAt: appt.holdExpiresAt } };
}

export async function findReusablePendingOrder(
  tx: Pick<Prisma.TransactionClient, 'payment'>,
  clinicId: string,
  appointmentId: string,
  amountPaise: number,
  keyId: string,
): Promise<BookingPaymentOrderResponse | null> {
  const existing = await tx.payment.findFirst({
    where: {
      clinicId,
      appointmentId,
      provider: RAZORPAY_PROVIDER,
      status: 'pending',
      providerOrderId: { not: null },
      currency: 'INR',
      amountPaise,
    },
    orderBy: { createdAt: 'desc' },
    select: { providerOrderId: true, amountPaise: true, currency: true },
  });

  if (!existing || !existing.providerOrderId) {
    return null;
  }

  return bookingPaymentOrderResponseSchema.parse({
    orderId: existing.providerOrderId,
    provider: RAZORPAY_PROVIDER,
    amountPaise: existing.amountPaise,
    currency: existing.currency,
    keyId,
  });
}

export async function recordNewPaymentOrder(
  tx: Pick<Prisma.TransactionClient, 'payment' | 'appointment' | 'auditLog'>,
  params: {
    clinicId: string;
    appt: ValidHoldForOrder;
    amountPaise: number;
    remoteOrderId: string;
    keyId: string;
  },
): Promise<BookingPaymentOrderResponse> {
  const updated = await tx.appointment.updateMany({
    where: {
      id: params.appt.id,
      clinicId: params.clinicId,
      status: 'held',
      paymentStatus: { in: ['pending', 'failed'] },
    },
    data: { paymentStatus: 'pending' },
  });
  if (updated.count !== 1) {
    throw new HoldNotActiveError();
  }

  const created = await tx.payment.create({
    data: {
      clinicId: params.clinicId,
      appointmentId: params.appt.id,
      provider: RAZORPAY_PROVIDER,
      providerOrderId: params.remoteOrderId,
      currency: 'INR',
      amountPaise: params.amountPaise,
      status: 'pending',
    },
    select: { id: true },
  });

  await tx.auditLog.create({
    data: {
      clinicId: params.clinicId,
      actorUserId: null,
      action: 'payment.order_created',
      entity: 'payment',
      entityId: created.id,
      details: {
        appointmentId: params.appt.id,
        provider: RAZORPAY_PROVIDER,
        amountPaise: params.amountPaise,
        currency: 'INR',
      },
    },
  });

  return bookingPaymentOrderResponseSchema.parse({
    orderId: params.remoteOrderId,
    provider: RAZORPAY_PROVIDER,
    amountPaise: params.amountPaise,
    currency: 'INR',
    keyId: params.keyId,
  });
}
