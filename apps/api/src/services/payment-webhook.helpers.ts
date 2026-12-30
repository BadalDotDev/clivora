import { MIN_ONLINE_PAYMENT_PAISE } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import type { BookingConfirmationEmailJob } from './booking-confirmation-email';
import type { DoctorNotificationEmailJob } from './doctor-notification-email';
import { buildConfirmedOnlineEmails } from './payment-verify.emails';
import { isAlreadyConfirmedPayment } from './payment-verify.helpers';
import {
  handleExpiredHoldInTx,
  recordLatePaymentRefundIfPending,
} from './payment-verify.late-payment';
import {
  markPaymentAndConfirmAppointment,
  type VerifyApptRow,
  type VerifyPaymentRow,
} from './payment-verify.persistence';
import type { WebhookApptRow } from './payment-webhook-records';
import type { CapturedOrFailedEntity } from './payment-webhook.parse';
import type { RefundBoundary } from './time-off.helpers';

export type WebhookTxOutcome =
  | {
      kind:
        'duplicate' | 'ignored' | 'already_confirmed' | 'conflict' | 'refund_required' | 'failed';
    }
  | {
      kind: 'confirmed';
      emailJob: BookingConfirmationEmailJob;
      doctorJob: DoctorNotificationEmailJob;
      committedAt: Date;
    };

export async function handleWebhookCaptured(
  tx: Pick<Prisma.TransactionClient, 'payment' | 'appointment' | 'auditLog'>,
  refundBoundary: RefundBoundary,
  params: {
    clinicId: string;
    appt: WebhookApptRow;
    payment: VerifyPaymentRow;
    entity: CapturedOrFailedEntity;
    currentTime: Date;
  },
): Promise<WebhookTxOutcome> {
  const { clinicId, appt, payment, entity, currentTime } = params;
  if (
    appt.paymentMode !== 'online_test' ||
    payment.currency !== 'INR' ||
    entity.currency !== 'INR' ||
    entity.amount !== payment.amountPaise ||
    payment.amountPaise < MIN_ONLINE_PAYMENT_PAISE
  ) {
    return { kind: 'ignored' };
  }
  if (isAlreadyConfirmedPayment(appt, payment, entity.id)) {
    return { kind: 'already_confirmed' };
  }
  if (payment.providerPaymentId && payment.providerPaymentId !== entity.id) {
    await tx.auditLog.create({
      data: {
        clinicId,
        actorUserId: null,
        action: 'payment.duplicate_capture_conflict',
        entity: 'payment',
        entityId: payment.id,
        details: { appointmentId: appt.id, reason: 'webhook_payment_id_conflict' },
      },
    });
    return { kind: 'conflict' };
  }
  if (payment.status === 'refunded' || payment.status === 'paid') {
    return { kind: 'ignored' };
  }
  if (appt.status === 'held' && (!appt.holdExpiresAt || appt.holdExpiresAt <= currentTime)) {
    const expired = await handleExpiredHoldInTx(tx, refundBoundary, {
      clinicId,
      appt,
      payment,
      razorpayPaymentId: entity.id,
      currentTime,
    });
    if (
      expired.kind === 'recheck' &&
      isAlreadyConfirmedPayment(expired.appt, expired.payment, entity.id)
    ) {
      return { kind: 'already_confirmed' };
    }
    return { kind: 'refund_required' };
  }
  const email = appt.patient?.email;
  const otpValid = Boolean(
    appt.patientId && email && appt.otpVerifiedAt && appt.otpVerifiedEmail === email,
  );
  if (
    appt.status !== 'held' ||
    !otpValid ||
    (payment.status !== 'pending' && payment.status !== 'failed') ||
    (appt.paymentStatus !== 'pending' && appt.paymentStatus !== 'failed')
  ) {
    await recordLatePaymentRefundIfPending(tx, refundBoundary, {
      clinicId,
      appt,
      payment,
      reason:
        appt.status === 'expired'
          ? 'late_payment_after_hold_expiry'
          : appt.status !== 'held'
            ? 'payment_captured_for_inactive_hold'
            : 'payment_captured_without_otp',
      razorpayPaymentId: entity.id,
      currentTime,
    });
    return { kind: 'refund_required' };
  }
  await markPaymentAndConfirmAppointment(tx, {
    clinicId,
    appt: appt as VerifyApptRow,
    payment,
    razorpayOrderId: entity.order_id,
    razorpayPaymentId: entity.id,
    amountPaise: entity.amount,
    currentTime,
  });
  const ctx = {
    clinicId,
    clinicName: appt.clinic.name,
    clinicTimezone: appt.clinic.timezone,
    doctorId: appt.doctorId,
  };
  const { emailJob, doctorJob } = buildConfirmedOnlineEmails(ctx, appt as VerifyApptRow, email!);
  return { kind: 'confirmed', emailJob, doctorJob, committedAt: currentTime };
}
