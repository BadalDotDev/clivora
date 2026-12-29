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

export async function recordLatePaymentRefundIfPending(
  tx: Pick<Prisma.TransactionClient, 'auditLog'>,
  refundBoundary: RefundBoundary,
  params: { clinicId: string; appt: VerifyApptRow; payment: VerifyPaymentRow; reason: string },
): Promise<void> {
  if (params.payment.status !== 'pending') return;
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
