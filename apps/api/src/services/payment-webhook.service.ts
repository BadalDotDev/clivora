import type { PrismaClient } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';
import { RAZORPAY_PROVIDER } from './payment-order.helpers';
import { deliverOnlineConfirmationEmails } from './payment-verify.emails';
import {
  InvalidWebhookSignatureError,
  MissingWebhookEventIdError,
  WebhookOrderNotFoundError,
} from './payment-webhook.errors';
import { handleWebhookCaptured, type WebhookTxOutcome } from './payment-webhook.helpers';
import { handleWebhookFailed, loadLockedWebhookRecords } from './payment-webhook-records';
import {
  claimWebhookEvent,
  parseWebhookEvent,
  validateWebhookEventId,
} from './payment-webhook.parse';
import { RazorpayConfigurationError } from './razorpay-http';
import { verifyRazorpayWebhookSignature } from './razorpay-signature';
import { defaultRefundBoundary, type RefundBoundary } from './time-off.helpers';

export type PaymentWebhookConfig = {
  webhookSecret: string | undefined;
};

type PaymentWebhookServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  razorpayConfig: PaymentWebhookConfig;
  refundBoundary?: RefundBoundary;
  now?: () => Date;
};

export type WebhookProcessResult = {
  eventType: string;
  outcome: WebhookTxOutcome['kind'];
};

export function createPaymentWebhookService({
  prisma,
  emailService,
  razorpayConfig,
  refundBoundary = defaultRefundBoundary,
  now = () => new Date(),
}: PaymentWebhookServiceDependencies) {
  return {
    async processRazorpayWebhook(params: {
      rawBody: Buffer;
      signature: string | undefined;
      eventId: string | undefined;
    }): Promise<WebhookProcessResult> {
      const webhookSecret = razorpayConfig.webhookSecret?.trim();
      if (!webhookSecret) throw new RazorpayConfigurationError();

      if (
        !verifyRazorpayWebhookSignature({
          webhookSecret,
          rawBody: params.rawBody,
          signature: params.signature,
        })
      ) {
        throw new InvalidWebhookSignatureError();
      }

      const eventId = validateWebhookEventId(params.eventId);
      if (!eventId) throw new MissingWebhookEventIdError();

      const parsed = parseWebhookEvent(params.rawBody);
      if (parsed.kind === 'ignored') {
        const claimed = await claimWebhookEvent(prisma, {
          eventId,
          eventType: parsed.eventType,
          processedAt: now(),
        });
        return { eventType: parsed.eventType, outcome: claimed ? 'ignored' : 'duplicate' };
      }

      const orderId = parsed.payment.order_id;
      const target = await prisma.payment.findFirst({
        where: { provider: RAZORPAY_PROVIDER, providerOrderId: orderId },
        select: {
          clinicId: true,
          appointmentId: true,
          appointment: { select: { doctorId: true } },
        },
      });

      if (!target) {
        // Do not claim the event yet: Phase 2 order attachment may still be committing.
        throw new WebhookOrderNotFoundError();
      }

      const outcome: WebhookTxOutcome = await prisma.$transaction(async (tx) => {
        const currentTime = now();
        const claimed = await claimWebhookEvent(tx, {
          eventId,
          eventType: parsed.eventType,
          processedAt: currentTime,
        });
        if (!claimed) return { kind: 'duplicate' };

        const records = await loadLockedWebhookRecords(tx, {
          clinicId: target.clinicId,
          doctorId: target.appointment.doctorId,
          appointmentId: target.appointmentId,
          orderId,
        });
        if (!records) return { kind: 'ignored' };

        if (parsed.kind === 'payment.captured') {
          return handleWebhookCaptured(tx, refundBoundary, {
            clinicId: target.clinicId,
            appt: records.appt,
            payment: records.payment,
            entity: parsed.payment,
            currentTime,
          });
        }
        return handleWebhookFailed(tx, {
          clinicId: target.clinicId,
          appt: records.appt,
          payment: records.payment,
          entity: parsed.payment,
          currentTime,
        });
      });

      if (outcome.kind === 'confirmed') {
        await deliverOnlineConfirmationEmails({
          prisma,
          emailService,
          emailJob: outcome.emailJob,
          doctorJob: outcome.doctorJob,
          now: outcome.committedAt,
        });
      }

      console.info('[razorpay-webhook] processed', {
        eventType: parsed.eventType,
        outcome: outcome.kind,
      });
      return { eventType: parsed.eventType, outcome: outcome.kind };
    },
  };
}
