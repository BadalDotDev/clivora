import {
  createBookingPaymentOrderSchema,
  MIN_PAYMENT_HOLD_REMAINING_SECONDS,
  type BookingPaymentOrderResponse,
  type CreateBookingPaymentOrderInput,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { resolveVerifiedHold, upsertClinicGuestPatient } from './booking-hold.helpers';
import {
  findReusablePendingOrder,
  loadAndValidateOrderHold,
  recordNewPaymentOrder,
} from './payment-order.helpers';
import { throwOrderOutcomeError, type OrderErrorOutcomeKind } from './payment.errors';
import { createRazorpayClient } from './razorpay-client';
import { resolveRazorpayCredentials, type RazorpayClientConfig } from './razorpay-http';

type PaymentOrderClient = Pick<ReturnType<typeof createRazorpayClient>, 'createOrder'>;

type PaymentOrderServiceDependencies = {
  prisma: PrismaClient;
  razorpayConfig: RazorpayClientConfig;
  razorpayClient?: PaymentOrderClient;
  now?: () => Date;
};

type Phase1Outcome =
  | { kind: 'error'; error: OrderErrorOutcomeKind }
  | { kind: 'reuse_order'; order: BookingPaymentOrderResponse }
  | { kind: 'create_order'; appointmentId: string; amountPaise: number };

type Phase2Outcome =
  | { kind: 'error'; error: OrderErrorOutcomeKind }
  | { kind: 'order'; order: BookingPaymentOrderResponse };

const MIN_REMAINING_MS = MIN_PAYMENT_HOLD_REMAINING_SECONDS * 1000;

/**
 * Creates or reuses a Razorpay test-mode order for an OTP-verified held appointment.
 * Uses a two-phase locking pattern so the external Razorpay call never runs inside a DB transaction.
 */
export function createPaymentOrderService({
  prisma,
  razorpayConfig,
  razorpayClient,
  now = () => new Date(),
}: PaymentOrderServiceDependencies) {
  const client = razorpayClient ?? createRazorpayClient(razorpayConfig);

  return {
    async createPaymentOrder(
      input: CreateBookingPaymentOrderInput,
    ): Promise<BookingPaymentOrderResponse> {
      const parsed = createBookingPaymentOrderSchema.parse(input);
      const credentials = resolveRazorpayCredentials(razorpayConfig);
      const ctx = await resolveVerifiedHold(
        prisma,
        parsed.clinicSlug,
        parsed.holdId,
        parsed.holdToken,
      );

      // Phase 1: lock clinic -> doctor, validate hold, reuse matching pending order or prepare creation.
      const phase1: Phase1Outcome = await prisma.$transaction(async (tx) => {
        const currentTime = now();
        const check = await loadAndValidateOrderHold(tx, {
          clinicId: ctx.clinicId,
          doctorId: ctx.doctorId,
          holdId: parsed.holdId,
          holdToken: parsed.holdToken,
          email: parsed.patient.email,
          currentTime,
        });
        if (!check.ok) return { kind: 'error', error: check.kind };

        const existing = await findReusablePendingOrder(
          tx,
          ctx.clinicId,
          check.appt.id,
          check.appt.pricePaise,
          credentials.keyId,
        );
        const remainingMs = check.appt.holdExpiresAt.getTime() - currentTime.getTime();
        if (!existing && remainingMs < MIN_REMAINING_MS) {
          return { kind: 'error', error: 'hold_expiring_soon' };
        }

        const patient = await upsertClinicGuestPatient(tx, ctx.clinicId, parsed.patient);
        if (check.appt.patientId !== patient.id) {
          await tx.appointment.updateMany({
            where: { id: check.appt.id, clinicId: ctx.clinicId, status: 'held' },
            data: { patientId: patient.id },
          });
        }
        if (existing) return { kind: 'reuse_order', order: existing };
        return {
          kind: 'create_order',
          appointmentId: check.appt.id,
          amountPaise: check.appt.pricePaise,
        };
      });

      if (phase1.kind === 'error') throwOrderOutcomeError(phase1.error);
      if (phase1.kind === 'reuse_order') return phase1.order;

      // External provider call runs strictly outside any database transaction or lock.
      const remoteOrder = await client.createOrder({
        amountPaise: phase1.amountPaise,
        receipt: phase1.appointmentId,
      });

      // Phase 2: re-lock and re-validate before persisting the new order and audit event.
      let phase2: Phase2Outcome;
      try {
        phase2 = await prisma.$transaction(async (tx) => {
          const check = await loadAndValidateOrderHold(tx, {
            clinicId: ctx.clinicId,
            doctorId: ctx.doctorId,
            holdId: parsed.holdId,
            holdToken: parsed.holdToken,
            email: parsed.patient.email,
            currentTime: now(),
            expectedAmountPaise: phase1.amountPaise,
          });
          if (!check.ok) return { kind: 'error', error: check.kind };

          const existing = await findReusablePendingOrder(
            tx,
            ctx.clinicId,
            check.appt.id,
            check.appt.pricePaise,
            credentials.keyId,
          );
          if (existing) return { kind: 'order', order: existing };

          const order = await recordNewPaymentOrder(tx, {
            clinicId: ctx.clinicId,
            appt: check.appt,
            amountPaise: phase1.amountPaise,
            remoteOrderId: remoteOrder.orderId,
            keyId: remoteOrder.keyId,
          });
          return { kind: 'order', order };
        });
      } catch (error) {
        console.error('Failed to persist payment order after provider creation.', {
          appointmentId: phase1.appointmentId,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        });
        throw error;
      }

      if (phase2.kind === 'error') {
        console.warn('Payment order could not be attached after provider creation.', {
          appointmentId: phase1.appointmentId,
          outcome: phase2.error,
        });
        throwOrderOutcomeError(phase2.error);
      }
      return phase2.order;
    },
  };
}
