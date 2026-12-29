import type { Prisma } from '../../generated/prisma/client';
import { RAZORPAY_PROVIDER } from './payment-order.helpers';
import { isAlreadyConfirmedPayment } from './payment-verify.helpers';
import {
  VERIFY_APPT_SELECT,
  VERIFY_PAYMENT_SELECT,
  type VerifyApptRow,
  type VerifyPaymentRow,
} from './payment-verify.persistence';
import type { RefundBoundary } from './time-off.helpers';

export async function persistCapturedPaymentIdIfMissing(
  tx: Pick<Prisma.TransactionClient, 'payment'>,
  params: { clinicId: string; paymentId: string; razorpayPaymentId: string; currentTime: Date },
): Promise<void> {
  await tx.payment.updateMany({
    where: {
      id: params.paymentId,
      clinicId: params.clinicId,
      provider: RAZORPAY_PROVIDER,
      providerPaymentId: null,
      status: { in: ['pending', 'failed'] },
    },
    data: { providerPaymentId: params.razorpayPaymentId, paidAt: params.currentTime },
  });
}

export async function recordLatePaymentRefundIfPending(
  tx: Pick<Prisma.TransactionClient, 'payment' | 'auditLog'>,
  refundBoundary: RefundBoundary,
  params: {
    clinicId: string;
    appt: VerifyApptRow;
    payment: VerifyPaymentRow;
    reason: string;
    razorpayPaymentId?: string;
    currentTime?: Date;
  },
): Promise<void> {
  if (params.payment.status !== 'pending' && params.payment.status !== 'failed') return;
  if (params.razorpayPaymentId && params.currentTime) {
    if (
      params.payment.providerPaymentId &&
      params.payment.providerPaymentId !== params.razorpayPaymentId
    ) {
      await tx.auditLog.create({
        data: {
          clinicId: params.clinicId,
          actorUserId: null,
          action: 'payment.duplicate_capture_conflict',
          entity: 'payment',
          entityId: params.payment.id,
          details: { appointmentId: params.appt.id, reason: params.reason },
        },
      });
    } else {
      await persistCapturedPaymentIdIfMissing(tx, {
        clinicId: params.clinicId,
        paymentId: params.payment.id,
        razorpayPaymentId: params.razorpayPaymentId,
        currentTime: params.currentTime,
      });
    }
  }
  await refundBoundary.recordRefundRequired(tx, {
    clinicId: params.clinicId,
    actorUserId: null,
    appointmentId: params.appt.id,
    paymentId: params.payment.id,
    amountPaise: params.payment.amountPaise,
    reason: params.reason,
  });
}

export type ExpiredHoldOutcome =
  | { kind: 'expired' }
  | { kind: 'not_found' }
  | { kind: 'recheck'; appt: VerifyApptRow; payment: VerifyPaymentRow };

/**
 * Conditionally expires a held appointment and records a refund requirement only when
 * this transaction actually establishes the expired state. On zero affected rows,
 * re-reads current DB state without recording a refund from stale data.
 */
export async function handleExpiredHoldInTx(
  tx: Pick<Prisma.TransactionClient, 'appointment' | 'payment' | 'auditLog'>,
  refundBoundary: RefundBoundary,
  params: {
    clinicId: string;
    appt: VerifyApptRow;
    payment: VerifyPaymentRow;
    razorpayPaymentId?: string;
    currentTime: Date;
  },
): Promise<ExpiredHoldOutcome> {
  const expired = await tx.appointment.updateMany({
    where: {
      id: params.appt.id,
      clinicId: params.clinicId,
      status: 'held',
      OR: [{ holdExpiresAt: null }, { holdExpiresAt: { lte: params.currentTime } }],
    },
    data: { status: 'expired' },
  });

  if (expired.count === 1) {
    await recordLatePaymentRefundIfPending(tx, refundBoundary, {
      clinicId: params.clinicId,
      appt: params.appt,
      payment: params.payment,
      reason: 'late_payment_after_hold_expiry',
      razorpayPaymentId: params.razorpayPaymentId,
      currentTime: params.currentTime,
    });
    return { kind: 'expired' };
  }

  const [latestAppt, latestPayment] = await Promise.all([
    tx.appointment.findUnique({
      where: { id_clinicId: { id: params.appt.id, clinicId: params.clinicId } },
      select: VERIFY_APPT_SELECT,
    }),
    tx.payment.findFirst({
      where: {
        id: params.payment.id,
        clinicId: params.clinicId,
        appointmentId: params.appt.id,
        provider: RAZORPAY_PROVIDER,
        providerOrderId: params.payment.providerOrderId,
      },
      select: VERIFY_PAYMENT_SELECT,
    }),
  ]);

  if (!latestAppt || !latestPayment) return { kind: 'not_found' };
  return { kind: 'recheck', appt: latestAppt, payment: latestPayment };
}

export async function resolveExpiredHoldOutcome(
  tx: Pick<Prisma.TransactionClient, 'appointment' | 'payment' | 'auditLog'>,
  refundBoundary: RefundBoundary,
  params: {
    clinicId: string;
    appt: VerifyApptRow;
    payment: VerifyPaymentRow;
    razorpayPaymentId: string;
    currentTime: Date;
  },
): Promise<
  | { kind: 'already_confirmed'; appt: VerifyApptRow }
  | { kind: 'error'; error: 'expired' | 'not_active' | 'not_found' | 'already_confirmed' }
> {
  const outcome = await handleExpiredHoldInTx(tx, refundBoundary, params);
  if (outcome.kind !== 'recheck') return { kind: 'error', error: outcome.kind };
  if (isAlreadyConfirmedPayment(outcome.appt, outcome.payment, params.razorpayPaymentId)) {
    return { kind: 'already_confirmed', appt: outcome.appt };
  }
  if (outcome.appt.status === 'confirmed') return { kind: 'error', error: 'already_confirmed' };
  return { kind: 'error', error: outcome.appt.status === 'expired' ? 'expired' : 'not_active' };
}

export async function resolveInactiveHoldOutcome(
  tx: Pick<Prisma.TransactionClient, 'payment' | 'auditLog'>,
  refundBoundary: RefundBoundary,
  params: {
    clinicId: string;
    appt: VerifyApptRow;
    payment: VerifyPaymentRow;
    razorpayPaymentId: string;
    currentTime: Date;
  },
): Promise<{ kind: 'error'; error: 'expired' | 'not_active' }> {
  const isExpired = params.appt.status === 'expired';
  await recordLatePaymentRefundIfPending(tx, refundBoundary, {
    ...params,
    reason: isExpired ? 'late_payment_after_hold_expiry' : 'payment_captured_for_inactive_hold',
  });
  return { kind: 'error', error: isExpired ? 'expired' : 'not_active' };
}
