import {
  verifyBookingPaymentResponseSchema,
  verifyBookingPaymentSchema,
  type VerifyBookingPaymentInput,
  type VerifyBookingPaymentResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  deliverBookingConfirmationEmail,
  type BookingConfirmationEmailJob,
} from './booking-confirmation-email';
import { resolveVerifiedHold } from './booking-hold.helpers';
import type { EmailMessage } from './email.service';
import {
  assertProviderPaymentMatches,
  buildAlreadyConfirmedResponse,
  buildOnlineEmailJob,
  buildVerifiedBooking,
  isAlreadyConfirmedPayment,
  runVerifyPhase1,
  throwVerifyOutcomeError,
  type VerifyOutcomeErrorKind,
} from './payment-verify.helpers';
import {
  handleExpiredHoldInTx,
  recordLatePaymentRefundIfPending,
} from './payment-verify.late-payment';
import {
  loadLockedVerifyRecords,
  markPaymentAndConfirmAppointment,
} from './payment-verify.persistence';
import { InvalidPaymentSignatureError, PaymentVerificationMismatchError } from './payment.errors';
import { createRazorpayClient } from './razorpay-client';
import { resolveRazorpayCredentials, type RazorpayClientConfig } from './razorpay-http';
import { verifyRazorpayCheckoutSignature } from './razorpay-signature';
import { defaultRefundBoundary, type RefundBoundary } from './time-off.helpers';

type PaymentVerifyClient = Pick<ReturnType<typeof createRazorpayClient>, 'fetchPayment'>;
type PaymentVerifyServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  razorpayConfig: RazorpayClientConfig;
  razorpayClient?: PaymentVerifyClient;
  refundBoundary?: RefundBoundary;
  now?: () => Date;
};
type VerifyTxOutcome =
  | { kind: 'already_confirmed'; response: VerifyBookingPaymentResponse }
  | {
      kind: 'confirmed';
      response: VerifyBookingPaymentResponse;
      emailJob: BookingConfirmationEmailJob;
      committedAt: Date;
    }
  | { kind: 'error'; error: VerifyOutcomeErrorKind };

/**
 * Verifies a Razorpay checkout payment server-side and atomically confirms the booking.
 * Never calls Razorpay inside a database transaction and never recovers plaintext manage tokens.
 */
export function createPaymentVerifyService({
  prisma,
  emailService,
  razorpayConfig,
  razorpayClient,
  refundBoundary = defaultRefundBoundary,
  now = () => new Date(),
}: PaymentVerifyServiceDependencies) {
  const client = razorpayClient ?? createRazorpayClient(razorpayConfig);

  return {
    async verifyAndConfirmPayment(
      input: VerifyBookingPaymentInput,
    ): Promise<VerifyBookingPaymentResponse> {
      const parsed = verifyBookingPaymentSchema.parse(input);
      const credentials = resolveRazorpayCredentials(razorpayConfig);
      const sigOk = verifyRazorpayCheckoutSignature({
        keySecret: credentials.keySecret,
        orderId: parsed.razorpayOrderId,
        paymentId: parsed.razorpayPaymentId,
        signature: parsed.razorpaySignature,
      });
      if (!sigOk) throw new InvalidPaymentSignatureError();

      const ctx = await resolveVerifiedHold(
        prisma,
        parsed.clinicSlug,
        parsed.holdId,
        parsed.holdToken,
      );
      const phase1 = await runVerifyPhase1(prisma, ctx, {
        holdId: parsed.holdId,
        holdToken: parsed.holdToken,
        orderId: parsed.razorpayOrderId,
        paymentId: parsed.razorpayPaymentId,
      });
      if (phase1.kind === 'error') throwVerifyOutcomeError(phase1.error);

      // Always verify payment state with Razorpay outside any DB transaction, even on repeats.
      const providerPayment = await client.fetchPayment(parsed.razorpayPaymentId);
      assertProviderPaymentMatches(providerPayment, {
        paymentId: parsed.razorpayPaymentId,
        orderId: parsed.razorpayOrderId,
        amountPaise: phase1.amountPaise,
      });

      const phase2: VerifyTxOutcome = await prisma.$transaction(async (tx) => {
        const currentTime = now();
        const records = await loadLockedVerifyRecords(tx, {
          clinicId: ctx.clinicId,
          doctorId: ctx.doctorId,
          holdId: parsed.holdId,
          holdToken: parsed.holdToken,
          orderId: parsed.razorpayOrderId,
        });
        if (!records) return { kind: 'error', error: 'not_found' };
        const { appt, payment } = records;
        if (payment.id !== phase1.paymentId) throw new PaymentVerificationMismatchError();
        if (payment.providerPaymentId && payment.providerPaymentId !== parsed.razorpayPaymentId) {
          return { kind: 'error', error: 'payment_mismatch' };
        }
        if (isAlreadyConfirmedPayment(appt, payment, parsed.razorpayPaymentId)) {
          return { kind: 'already_confirmed', response: buildAlreadyConfirmedResponse(appt) };
        }
        if (appt.status === 'confirmed') return { kind: 'error', error: 'already_confirmed' };
        if (appt.status === 'held' && (!appt.holdExpiresAt || appt.holdExpiresAt <= currentTime)) {
          const outcome = await handleExpiredHoldInTx(tx, refundBoundary, {
            clinicId: ctx.clinicId,
            appt,
            payment,
            currentTime,
          });
          if (outcome.kind !== 'recheck') return { kind: 'error', error: outcome.kind };
          if (isAlreadyConfirmedPayment(outcome.appt, outcome.payment, parsed.razorpayPaymentId)) {
            return {
              kind: 'already_confirmed',
              response: buildAlreadyConfirmedResponse(outcome.appt),
            };
          }
          if (outcome.appt.status === 'confirmed')
            return { kind: 'error', error: 'already_confirmed' };
          return {
            kind: 'error',
            error: outcome.appt.status === 'expired' ? 'expired' : 'not_active',
          };
        }
        if (appt.status !== 'held') {
          await recordLatePaymentRefundIfPending(tx, refundBoundary, {
            clinicId: ctx.clinicId,
            appt,
            payment,
            reason: 'payment_captured_for_inactive_hold',
          });
          return { kind: 'error', error: 'not_active' };
        }
        const email = appt.patient?.email;
        if (!appt.patientId || !email || !appt.otpVerifiedAt || appt.otpVerifiedEmail !== email) {
          return { kind: 'error', error: 'otp_required' };
        }
        if (
          payment.status !== 'pending' ||
          (appt.paymentStatus !== 'pending' && appt.paymentStatus !== 'failed')
        ) {
          return { kind: 'error', error: 'not_active' };
        }
        const { manageToken } = await markPaymentAndConfirmAppointment(tx, {
          clinicId: ctx.clinicId,
          appt,
          payment,
          razorpayOrderId: parsed.razorpayOrderId,
          razorpayPaymentId: parsed.razorpayPaymentId,
          amountPaise: providerPayment.amountPaise,
          currentTime,
        });
        return {
          kind: 'confirmed',
          response: verifyBookingPaymentResponseSchema.parse({
            booking: buildVerifiedBooking(appt, manageToken),
            alreadyConfirmed: false,
          }),
          emailJob: buildOnlineEmailJob(ctx, appt, email),
          committedAt: currentTime,
        };
      });

      if (phase2.kind === 'error') throwVerifyOutcomeError(phase2.error);
      if (phase2.kind === 'already_confirmed') return phase2.response;
      await deliverBookingConfirmationEmail({
        prisma,
        emailService,
        job: phase2.emailJob,
        now: phase2.committedAt,
      });
      return phase2.response;
    },
  };
}
