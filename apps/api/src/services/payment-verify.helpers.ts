import {
  verifyBookingPaymentResponseSchema,
  type VerifiedBooking,
  type VerifyBookingPaymentResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import type { BookingConfirmationEmailJob } from './booking-confirmation-email';
import type { VerifiedHoldContext } from './booking-hold.helpers';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
  OtpRequiredError,
} from './booking.errors';
import { loadLockedVerifyRecords, type VerifyApptRow } from './payment-verify.persistence';
import {
  PaymentNotCapturedError,
  PaymentOrderMismatchError,
  PaymentVerificationMismatchError,
} from './payment.errors';
import type { FetchedRazorpayPayment } from './razorpay-client';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

export type VerifyOutcomeErrorKind =
  | 'not_found'
  | 'expired'
  | 'not_active'
  | 'already_confirmed'
  | 'otp_required'
  | 'payment_mismatch';

export function assertProviderPaymentMatches(
  providerPayment: FetchedRazorpayPayment,
  expected: { paymentId: string; orderId: string; amountPaise: number },
): void {
  if (
    providerPayment.id !== expected.paymentId ||
    providerPayment.orderId !== expected.orderId ||
    providerPayment.currency !== 'INR' ||
    providerPayment.amountPaise !== expected.amountPaise
  ) {
    throw new PaymentVerificationMismatchError();
  }
  if (providerPayment.status !== 'captured') {
    throw new PaymentNotCapturedError();
  }
}

export function isAlreadyConfirmedPayment(
  appt: { status: string; paymentStatus: string },
  payment: { status: string; providerPaymentId: string | null },
  paymentId: string,
): boolean {
  return (
    appt.status === 'confirmed' &&
    appt.paymentStatus === 'paid' &&
    payment.status === 'paid' &&
    payment.providerPaymentId === paymentId
  );
}

export function buildVerifiedBooking(appt: VerifyApptRow, manageToken?: string): VerifiedBooking {
  return {
    appointmentId: appt.id,
    status: 'confirmed',
    branchId: appt.branchId,
    doctorId: appt.doctorId,
    serviceId: appt.serviceId,
    visitType: appt.visitType,
    startsAt: appt.startsAt.toISOString(),
    endsAt: appt.endsAt.toISOString(),
    pricePaise: appt.pricePaise,
    currency: 'INR',
    paymentMode: 'online_test',
    paymentStatus: 'paid',
    ...(manageToken !== undefined ? { manageToken } : {}),
  };
}

export function buildOnlineEmailJob(
  ctx: VerifiedHoldContext,
  appt: VerifyApptRow,
  recipientEmail: string,
): BookingConfirmationEmailJob {
  return {
    clinicId: ctx.clinicId,
    appointmentId: appt.id,
    recipientEmail,
    clinicName: ctx.clinicName,
    clinicTimezone: ctx.clinicTimezone,
    doctorLabel: appt.doctor.user.name ?? appt.doctor.specialty,
    serviceName: appt.service.name,
    visitType: appt.visitType,
    branchName: appt.branch.name,
    branchAddress: appt.branch.address,
    branchCity: appt.branch.city,
    startsAt: appt.startsAt,
    endsAt: appt.endsAt,
    pricePaise: appt.pricePaise,
    paymentStatus: 'paid',
  };
}

export function buildAlreadyConfirmedResponse(appt: VerifyApptRow): VerifyBookingPaymentResponse {
  return verifyBookingPaymentResponseSchema.parse({
    booking: buildVerifiedBooking(appt),
    alreadyConfirmed: true,
  });
}

export async function runVerifyPhase1(
  prisma: PrismaClient,
  ctx: VerifiedHoldContext,
  params: { holdId: string; holdToken: string; orderId: string; paymentId: string },
) {
  return prisma.$transaction(async (tx) => {
    const records = await loadLockedVerifyRecords(tx, {
      clinicId: ctx.clinicId,
      doctorId: ctx.doctorId,
      holdId: params.holdId,
      holdToken: params.holdToken,
      orderId: params.orderId,
    });
    if (!records) return { kind: 'error' as const, error: 'not_found' as const };
    const { appt, payment } = records;
    if (payment.providerPaymentId && payment.providerPaymentId !== params.paymentId) {
      return { kind: 'error' as const, error: 'payment_mismatch' as const };
    }
    if (isAlreadyConfirmedPayment(appt, payment, params.paymentId)) {
      // Still require independent Razorpay verification before returning alreadyConfirmed.
      return { kind: 'fetch' as const, paymentId: payment.id, amountPaise: payment.amountPaise };
    }
    if (appt.status === 'confirmed') {
      return { kind: 'error' as const, error: 'already_confirmed' as const };
    }
    if (payment.status !== 'pending') {
      return { kind: 'error' as const, error: 'not_active' as const };
    }
    return { kind: 'fetch' as const, paymentId: payment.id, amountPaise: payment.amountPaise };
  });
}

export function throwVerifyOutcomeError(error: VerifyOutcomeErrorKind): never {
  switch (error) {
    case 'not_found':
      throw new PublicResourceNotFoundError('Hold not found.');
    case 'expired':
      throw new HoldExpiredError();
    case 'not_active':
      throw new HoldNotActiveError();
    case 'already_confirmed':
      throw new BookingAlreadyConfirmedError();
    case 'otp_required':
      throw new OtpRequiredError();
    case 'payment_mismatch':
      throw new PaymentOrderMismatchError();
  }
}
