import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApiErrorHandler } from '../app-helpers';
import { EmailHttpError, getSafeErrorLogMeta } from './email.service';
import { handleWebhookCaptured } from './payment-webhook.helpers';
import {
  makeWebhookApptRow,
  makeWebhookPaymentRow,
  makeWebhookPrismaMock,
  now,
  paymentId,
} from './payment-webhook.test-utils';
import { RazorpayHttpError } from './razorpay-http';

describe('provider error metadata, 413 mapping, and webhook reason consistency', () => {
  it('exposes numeric statusCode on EmailHttpError and RazorpayHttpError safely', () => {
    const emailErr = new EmailHttpError(403);
    const rzpErr = new RazorpayHttpError('payment', 429);
    expect(emailErr.statusCode).toBe(403);
    expect(rzpErr.statusCode).toBe(429);
    expect(getSafeErrorLogMeta(emailErr)).toEqual({ errorName: 'EmailHttpError', statusCode: 403 });
    expect(getSafeErrorLogMeta(rzpErr)).toEqual({
      errorName: 'RazorpayHttpError',
      statusCode: 429,
    });
    expect(getSafeErrorLogMeta(new Error('secret'))).toEqual({ errorName: 'Error' });
    expect(getSafeErrorLogMeta('raw string')).toEqual({ errorName: 'UnknownError' });
  });

  it('maps entity.too.large errors to HTTP 413 instead of 500', async () => {
    const app = express();
    app.use(express.json({ limit: '100kb' }));
    app.post('/echo', (_req, res) => res.status(200).json({ ok: true }));
    app.use(createApiErrorHandler());

    const res = await request(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(110_000) }));
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'payload_too_large' });
  });

  it('uses late_payment_after_hold_expiry audit reason when webhook hits expired hold', async () => {
    const recordRefundRequired = vi.fn().mockResolvedValue(undefined);
    const mock = makeWebhookPrismaMock(
      makeWebhookApptRow({ status: 'expired' }),
      makeWebhookPaymentRow(),
    );
    const outcome = await handleWebhookCaptured(
      mock.tx as unknown as Parameters<typeof handleWebhookCaptured>[0],
      { recordRefundRequired },
      {
        clinicId: makeWebhookApptRow().clinicId,
        appt: makeWebhookApptRow({ status: 'expired' }),
        payment: makeWebhookPaymentRow(),
        entity: {
          id: paymentId,
          order_id: 'order_WebhookTest1',
          amount: 50000,
          currency: 'INR',
          status: 'captured',
        },
        currentTime: now,
      },
    );
    expect(outcome.kind).toBe('refund_required');
    expect(recordRefundRequired).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ reason: 'late_payment_after_hold_expiry' }),
    );
  });
});
