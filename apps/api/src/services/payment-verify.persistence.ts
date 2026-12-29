import { MIN_ONLINE_PAYMENT_PAISE } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { HoldNotActiveError } from './booking.errors';
import { DOCTOR_NOTIFICATION_USER_SELECT } from './doctor-notification-email';
import {
  computeManageTokenExpiresAt,
  generateHoldToken,
  hashHoldToken,
  verifyHoldTokenHash,
} from './hold-token';
import { RAZORPAY_PROVIDER } from './payment-order.helpers';
import { PaymentOrderMismatchError, PaymentVerificationMismatchError } from './payment.errors';

export const VERIFY_APPT_SELECT = {
  id: true,
  clinicId: true,
  branchId: true,
  doctorId: true,
  serviceId: true,
  patientId: true,
  visitType: true,
  startsAt: true,
  endsAt: true,
  status: true,
  pricePaise: true,
  paymentMode: true,
  paymentStatus: true,
  holdExpiresAt: true,
  holdTokenHash: true,
  otpVerifiedAt: true,
  otpVerifiedEmail: true,
  patient: { select: { email: true } },
  branch: { select: { name: true, address: true, city: true } },
  doctor: {
    select: {
      isActive: true,
      specialty: true,
      user: { select: DOCTOR_NOTIFICATION_USER_SELECT },
    },
  },
  service: { select: { name: true } },
} as const;

export const VERIFY_PAYMENT_SELECT = {
  id: true,
  clinicId: true,
  appointmentId: true,
  providerOrderId: true,
  providerPaymentId: true,
  amountPaise: true,
  currency: true,
  status: true,
} as const;

export type VerifyApptRow = Prisma.AppointmentGetPayload<{ select: typeof VERIFY_APPT_SELECT }>;
export type VerifyPaymentRow = Prisma.PaymentGetPayload<{ select: typeof VERIFY_PAYMENT_SELECT }>;

export async function loadLockedVerifyRecords(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | 'appointment' | 'payment'>,
  params: {
    clinicId: string;
    doctorId: string;
    holdId: string;
    holdToken: string;
    orderId: string;
  },
): Promise<{ appt: VerifyApptRow; payment: VerifyPaymentRow } | null> {
  await lockClinicAndDoctorByIds(tx, params.clinicId, params.doctorId);

  const appt = await tx.appointment.findUnique({
    where: { id_clinicId: { id: params.holdId, clinicId: params.clinicId } },
    select: VERIFY_APPT_SELECT,
  });
  if (!appt || !verifyHoldTokenHash(params.holdToken, appt.holdTokenHash)) {
    return null;
  }
  if (appt.doctorId !== params.doctorId) {
    throw new PaymentVerificationMismatchError();
  }

  const payment = await tx.payment.findFirst({
    where: {
      clinicId: params.clinicId,
      appointmentId: appt.id,
      provider: RAZORPAY_PROVIDER,
      providerOrderId: params.orderId,
    },
    select: VERIFY_PAYMENT_SELECT,
  });
  if (!payment) throw new PaymentOrderMismatchError();
  if (
    appt.paymentMode !== 'online_test' ||
    payment.currency !== 'INR' ||
    payment.amountPaise !== appt.pricePaise ||
    payment.amountPaise < MIN_ONLINE_PAYMENT_PAISE
  ) {
    throw new PaymentVerificationMismatchError();
  }
  return { appt, payment };
}

export async function markPaymentAndConfirmAppointment(
  tx: Pick<Prisma.TransactionClient, 'payment' | 'appointment' | 'auditLog'>,
  params: {
    clinicId: string;
    appt: VerifyApptRow;
    payment: VerifyPaymentRow;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    amountPaise: number;
    currentTime: Date;
  },
): Promise<{ manageToken: string }> {
  const updatedPayment = await tx.payment.updateMany({
    where: {
      id: params.payment.id,
      clinicId: params.clinicId,
      appointmentId: params.appt.id,
      provider: RAZORPAY_PROVIDER,
      providerOrderId: params.razorpayOrderId,
      status: { in: ['pending', 'failed'] },
      amountPaise: params.amountPaise,
      currency: 'INR',
      OR: [{ providerPaymentId: null }, { providerPaymentId: params.razorpayPaymentId }],
    },
    data: {
      status: 'paid',
      providerPaymentId: params.razorpayPaymentId,
      paidAt: params.currentTime,
      failureReason: null,
      failedAt: null,
    },
  });
  if (updatedPayment.count !== 1) throw new HoldNotActiveError();

  const manageToken = generateHoldToken();
  const updatedAppt = await tx.appointment.updateMany({
    where: {
      id: params.appt.id,
      clinicId: params.clinicId,
      status: 'held',
      paymentMode: 'online_test',
      paymentStatus: { in: ['pending', 'failed'] },
      patientId: params.appt.patientId,
      holdExpiresAt: { gt: params.currentTime },
    },
    data: {
      status: 'confirmed',
      paymentStatus: 'paid',
      holdExpiresAt: null,
      manageTokenHash: hashHoldToken(manageToken),
      manageTokenExpiresAt: computeManageTokenExpiresAt(params.appt.endsAt),
      confirmationEmailSentAt: null,
    },
  });
  if (updatedAppt.count !== 1) throw new HoldNotActiveError();

  await tx.auditLog.create({
    data: {
      clinicId: params.clinicId,
      actorUserId: null,
      action: 'booking.confirmed_online_test',
      entity: 'appointment',
      entityId: params.appt.id,
      details: {
        paymentId: params.payment.id,
        provider: RAZORPAY_PROVIDER,
        paymentMode: 'online_test',
        paymentStatus: 'paid',
        amountPaise: params.amountPaise,
        currency: 'INR',
        visitType: params.appt.visitType,
      },
    },
  });
  return { manageToken };
}
