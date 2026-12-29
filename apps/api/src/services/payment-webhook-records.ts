import type { RazorpayWebhookPaymentEntity } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { RAZORPAY_PROVIDER } from './payment-order.helpers';
import {
  VERIFY_APPT_SELECT,
  VERIFY_PAYMENT_SELECT,
  type VerifyPaymentRow,
} from './payment-verify.persistence';
import type { WebhookTxOutcome } from './payment-webhook.helpers';
import { sanitizeFailureReason } from './payment-webhook.parse';

export const WEBHOOK_APPT_SELECT = {
  ...VERIFY_APPT_SELECT,
  clinic: { select: { name: true, timezone: true } },
} as const;

export type WebhookApptRow = Prisma.AppointmentGetPayload<{ select: typeof WEBHOOK_APPT_SELECT }>;

export async function loadLockedWebhookRecords(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | 'appointment' | 'payment'>,
  params: { clinicId: string; doctorId: string; appointmentId: string; orderId: string },
): Promise<{ appt: WebhookApptRow; payment: VerifyPaymentRow } | null> {
  await lockClinicAndDoctorByIds(tx, params.clinicId, params.doctorId);
  const [appt, payment] = await Promise.all([
    tx.appointment.findUnique({
      where: { id_clinicId: { id: params.appointmentId, clinicId: params.clinicId } },
      select: WEBHOOK_APPT_SELECT,
    }),
    tx.payment.findFirst({
      where: {
        clinicId: params.clinicId,
        appointmentId: params.appointmentId,
        provider: RAZORPAY_PROVIDER,
        providerOrderId: params.orderId,
      },
      select: VERIFY_PAYMENT_SELECT,
    }),
  ]);
  if (!appt || !payment || appt.doctorId !== params.doctorId) return null;
  return { appt, payment };
}

export async function handleWebhookFailed(
  tx: Pick<Prisma.TransactionClient, 'payment' | 'appointment'>,
  params: {
    clinicId: string;
    appt: WebhookApptRow;
    payment: VerifyPaymentRow;
    entity: RazorpayWebhookPaymentEntity;
    currentTime: Date;
  },
): Promise<WebhookTxOutcome> {
  const { clinicId, appt, payment, entity, currentTime } = params;
  if (
    payment.status !== 'pending' ||
    payment.currency !== 'INR' ||
    entity.currency !== 'INR' ||
    entity.amount !== payment.amountPaise
  ) {
    return { kind: 'ignored' };
  }
  const updated = await tx.payment.updateMany({
    where: { id: payment.id, clinicId, provider: RAZORPAY_PROVIDER, status: 'pending' },
    data: {
      status: 'failed',
      failedAt: currentTime,
      failureReason: sanitizeFailureReason(entity.error_code),
    },
  });
  if (updated.count !== 1) return { kind: 'ignored' };
  await tx.appointment.updateMany({
    where: { id: appt.id, clinicId, status: 'held', paymentStatus: 'pending' },
    data: { paymentStatus: 'failed' },
  });
  return { kind: 'failed' };
}
