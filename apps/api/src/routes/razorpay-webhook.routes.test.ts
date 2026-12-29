import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InvalidWebhookPayloadError,
  InvalidWebhookSignatureError,
  MissingWebhookEventIdError,
  WebhookOrderNotFoundError,
} from '../services/payment-webhook.errors';
import {
  makePaymentPayload,
  makeRawBody,
  signWebhook,
} from '../services/payment-webhook.test-utils';
import { RazorpayConfigurationError } from '../services/razorpay-http';
import { mountRazorpayWebhookRoute } from './razorpay-webhook.routes';

const processRazorpayWebhook = vi.fn();

function makeApp() {
  const app = express();
  mountRazorpayWebhookRoute(app, { processRazorpayWebhook });
  app.use(express.json({ limit: '100kb' }));
  app.post('/other', (req, res) => res.status(200).json({ echoed: req.body }));
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      void err;
      res.status(500).json({ error: 'internal_error' });
    },
  );
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
  processRazorpayWebhook.mockResolvedValue({ eventType: 'payment.captured', outcome: 'confirmed' });
});

describe('POST /public/bookings/webhooks/razorpay', () => {
  it('passes exact raw Buffer bytes before express.json() without affecting other JSON routes', async () => {
    const app = makeApp();
    const raw = makeRawBody(makePaymentPayload('payment.captured'));
    const sig = signWebhook(raw);

    const res = await request(app)
      .post('/public/bookings/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', 'ev_123')
      .send(raw.toString('utf8'));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
    expect(processRazorpayWebhook).toHaveBeenCalledWith({
      rawBody: raw,
      signature: sig,
      eventId: 'ev_123',
    });

    const other = await request(app).post('/other').send({ hello: 'world' });
    expect(other.status).toBe(200);
    expect(other.body).toEqual({ echoed: { hello: 'world' } });
  });

  it('rejects empty or non-JSON content-type bodies with 400', async () => {
    const app = makeApp();
    const empty = await request(app)
      .post('/public/bookings/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .send('');
    expect(empty.status).toBe(400);
    expect(processRazorpayWebhook).not.toHaveBeenCalled();

    const text = await request(app)
      .post('/public/bookings/webhooks/razorpay')
      .set('Content-Type', 'text/plain')
      .send('hello');
    expect(text.status).toBe(400);
    expect(processRazorpayWebhook).not.toHaveBeenCalled();
  });

  it('maps webhook validation, signature, config, and unexpected errors safely', async () => {
    const app = makeApp();
    const raw = makeRawBody(makePaymentPayload('payment.captured'));
    const send = () =>
      request(app)
        .post('/public/bookings/webhooks/razorpay')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', 'bad')
        .set('x-razorpay-event-id', 'ev_1')
        .send(raw.toString('utf8'));

    processRazorpayWebhook.mockRejectedValueOnce(new InvalidWebhookSignatureError());
    expect((await send()).status).toBe(400);

    processRazorpayWebhook.mockRejectedValueOnce(new MissingWebhookEventIdError());
    expect((await send()).status).toBe(400);

    processRazorpayWebhook.mockRejectedValueOnce(new InvalidWebhookPayloadError());
    expect((await send()).status).toBe(400);

    processRazorpayWebhook.mockRejectedValueOnce(new RazorpayConfigurationError());
    expect((await send()).status).toBe(503);

    processRazorpayWebhook.mockRejectedValueOnce(new WebhookOrderNotFoundError());
    const notReady = await send();
    expect(notReady.status).toBe(503);
    expect(notReady.body).toEqual({ error: 'payment_order_not_ready' });

    processRazorpayWebhook.mockRejectedValueOnce(new Error('db_down'));
    const errRes = await send();
    expect(errRes.status).toBe(500);
    expect(errRes.body).toEqual({ error: 'internal_error' });
  });
});
