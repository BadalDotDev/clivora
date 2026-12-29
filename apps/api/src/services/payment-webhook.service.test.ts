import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InvalidWebhookPayloadError,
  InvalidWebhookSignatureError,
  MissingWebhookEventIdError,
  WebhookOrderNotFoundError,
} from './payment-webhook.errors';
import { createPaymentWebhookService } from './payment-webhook.service';
import {
  makePaymentPayload,
  makeRawBody,
  makeWebhookPrismaMock,
  now,
  paymentId,
  signWebhook,
  WEBHOOK_SECRET,
} from './payment-webhook.test-utils';
import { RazorpayConfigurationError } from './razorpay-http';

beforeEach(() => {
  vi.restoreAllMocks();
});

function makeService(mock: ReturnType<typeof makeWebhookPrismaMock>, secret = WEBHOOK_SECRET) {
  return createPaymentWebhookService({
    prisma: mock.prisma,
    emailService: { sendEmail: mock.sendEmail },
    razorpayConfig: { webhookSecret: secret },
    now: () => now,
  });
}

describe('paymentWebhookService validation and capture', () => {
  it('rejects missing secret, bad signatures, bad event IDs, and malformed payloads', async () => {
    const mock = makeWebhookPrismaMock();
    const raw = makeRawBody(makePaymentPayload('payment.captured'));
    const sig = signWebhook(raw);

    await expect(
      makeService(mock, '').processRazorpayWebhook({
        rawBody: raw,
        signature: sig,
        eventId: 'e1',
      }),
    ).rejects.toBeInstanceOf(RazorpayConfigurationError);

    const svc = makeService(mock);
    await expect(
      svc.processRazorpayWebhook({ rawBody: raw, signature: '0'.repeat(64), eventId: 'e1' }),
    ).rejects.toBeInstanceOf(InvalidWebhookSignatureError);

    for (const badId of [undefined, '', '   ', 'x'.repeat(129)]) {
      await expect(
        svc.processRazorpayWebhook({ rawBody: raw, signature: sig, eventId: badId }),
      ).rejects.toBeInstanceOf(MissingWebhookEventIdError);
    }

    const badJson = Buffer.from('{bad', 'utf8');
    await expect(
      svc.processRazorpayWebhook({
        rawBody: badJson,
        signature: signWebhook(badJson),
        eventId: 'e2',
      }),
    ).rejects.toBeInstanceOf(InvalidWebhookPayloadError);

    const noOrder = makeRawBody(makePaymentPayload('payment.captured', { order_id: null }));
    await expect(
      svc.processRazorpayWebhook({
        rawBody: noOrder,
        signature: signWebhook(noOrder),
        eventId: 'e3',
      }),
    ).rejects.toBeInstanceOf(InvalidWebhookPayloadError);

    const badStatus = makeRawBody(makePaymentPayload('payment.captured', { status: 'authorized' }));
    await expect(
      svc.processRazorpayWebhook({
        rawBody: badStatus,
        signature: signWebhook(badStatus),
        eventId: 'e4',
      }),
    ).rejects.toBeInstanceOf(InvalidWebhookPayloadError);

    const badFailStatus = makeRawBody(makePaymentPayload('payment.failed', { status: 'captured' }));
    await expect(
      svc.processRazorpayWebhook({
        rawBody: badFailStatus,
        signature: signWebhook(badFailStatus),
        eventId: 'e5',
      }),
    ).rejects.toBeInstanceOf(InvalidWebhookPayloadError);

    const badPayId = makeRawBody(makePaymentPayload('payment.captured', { id: 'pay bad!' }));
    await expect(
      svc.processRazorpayWebhook({
        rawBody: badPayId,
        signature: signWebhook(badPayId),
        eventId: 'e6',
      }),
    ).rejects.toBeInstanceOf(InvalidWebhookPayloadError);
  });

  it('throws retryable error without claiming eventId when order is not yet attached', async () => {
    const mock = makeWebhookPrismaMock();
    mock.raw.payment.findFirst.mockResolvedValueOnce(null);
    const raw = makeRawBody(makePaymentPayload('payment.captured'));

    await expect(
      makeService(mock).processRazorpayWebhook({
        rawBody: raw,
        signature: signWebhook(raw),
        eventId: 'ev_missing_order',
      }),
    ).rejects.toBeInstanceOf(WebhookOrderNotFoundError);
    expect(mock.tx.paymentWebhookEvent.createMany).not.toHaveBeenCalled();
  });

  it('acknowledges refund, unknown, and duplicate events without mutating payments', async () => {
    const mock = makeWebhookPrismaMock();
    const svc = makeService(mock);

    for (const event of ['refund.created', 'refund.processed', 'custom.unknown']) {
      const raw = makeRawBody({ event, payload: {} });
      const res = await svc.processRazorpayWebhook({
        rawBody: raw,
        signature: signWebhook(raw),
        eventId: `ev_${event}`,
      });
      expect(res.outcome).toBe('ignored');
    }
    expect(mock.tx.payment.updateMany).not.toHaveBeenCalled();

    mock.tx.paymentWebhookEvent.createMany.mockResolvedValueOnce({ count: 0 });
    const raw = makeRawBody(makePaymentPayload('payment.captured'));
    const dup = await svc.processRazorpayWebhook({
      rawBody: raw,
      signature: signWebhook(raw),
      eventId: 'ev_dup',
    });
    expect(dup.outcome).toBe('duplicate');
    expect(mock.sendEmail).not.toHaveBeenCalled();
  });

  it('confirms eligible capture, sends emails post-commit, and avoids logging secrets', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const mock = makeWebhookPrismaMock();
    const raw = makeRawBody(makePaymentPayload('payment.captured'));
    const res = await makeService(mock).processRazorpayWebhook({
      rawBody: raw,
      signature: signWebhook(raw),
      eventId: 'ev_cap1',
    });

    expect(res.outcome).toBe('confirmed');
    expect(mock.tx.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'paid',
          providerPaymentId: paymentId,
          paidAt: now,
        }),
      }),
    );
    expect(mock.sendEmail).toHaveBeenCalledTimes(2);
    const logged = JSON.stringify(infoSpy.mock.calls);
    for (const secret of [WEBHOOK_SECRET, 'guest@clivora.test', paymentId, raw.toString()]) {
      expect(logged).not.toContain(secret);
    }
  });
});
