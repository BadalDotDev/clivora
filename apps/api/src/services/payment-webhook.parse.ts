import { randomUUID } from 'node:crypto';
import { razorpayWebhookPayloadSchema, type RazorpayWebhookPaymentEntity } from '@clivora/shared';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client';
import { RAZORPAY_PROVIDER } from './payment-order.helpers';
import { InvalidWebhookPayloadError } from './payment-webhook.errors';
import { PAYMENT_ID_REGEX } from './razorpay-client';

const MAX_EVENT_ID_LENGTH = 128;
const SAFE_FAILURE_CODE_REGEX = /^[A-Za-z0-9_.:-]{1,64}$/;

const eventEnvelopeSchema = z.object({
  event: z.string().trim().min(1).max(128),
});

export type CapturedOrFailedEntity = RazorpayWebhookPaymentEntity & { order_id: string };

export type ParsedWebhookEvent =
  | { kind: 'payment.captured'; eventType: 'payment.captured'; payment: CapturedOrFailedEntity }
  | { kind: 'payment.failed'; eventType: 'payment.failed'; payment: CapturedOrFailedEntity }
  | { kind: 'ignored'; eventType: string };

export function validateWebhookEventId(raw: string | undefined): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed || trimmed.length > MAX_EVENT_ID_LENGTH) return null;
  return trimmed;
}

export function sanitizeFailureReason(errorCode: string | null | undefined): string {
  const trimmed = errorCode?.trim() ?? '';
  return SAFE_FAILURE_CODE_REGEX.test(trimmed) ? trimmed : 'payment_failed';
}

export function parseWebhookEvent(rawBody: Buffer): ParsedWebhookEvent {
  let json: unknown;
  try {
    json = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new InvalidWebhookPayloadError();
  }
  const envelope = eventEnvelopeSchema.safeParse(json);
  if (!envelope.success) throw new InvalidWebhookPayloadError();

  const eventType = envelope.data.event;
  if (eventType !== 'payment.captured' && eventType !== 'payment.failed') {
    return { kind: 'ignored', eventType };
  }

  const parsed = razorpayWebhookPayloadSchema.safeParse(json);
  const entity = parsed.success ? parsed.data.payload.payment?.entity : undefined;
  const orderId = entity?.order_id?.trim() ?? '';
  const expectedStatus = eventType === 'payment.captured' ? 'captured' : 'failed';
  if (
    !entity ||
    !orderId ||
    !PAYMENT_ID_REGEX.test(entity.id) ||
    entity.status !== expectedStatus
  ) {
    throw new InvalidWebhookPayloadError();
  }

  const payment = { ...entity, order_id: orderId };
  if (eventType === 'payment.captured') {
    return { kind: 'payment.captured', eventType: 'payment.captured', payment };
  }
  return { kind: 'payment.failed', eventType: 'payment.failed', payment };
}

export async function claimWebhookEvent(
  tx: Pick<Prisma.TransactionClient, 'paymentWebhookEvent'>,
  params: { eventId: string; eventType: string; processedAt: Date },
): Promise<boolean> {
  const result = await tx.paymentWebhookEvent.createMany({
    data: [
      {
        id: randomUUID(),
        provider: RAZORPAY_PROVIDER,
        eventId: params.eventId,
        eventType: params.eventType,
        processedAt: params.processedAt,
      },
    ],
    skipDuplicates: true,
  });
  return result.count === 1;
}
