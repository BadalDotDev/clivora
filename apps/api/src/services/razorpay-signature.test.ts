import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from './razorpay-signature';

const keySecret = 'test-razorpay-key-secret';
const webhookSecret = 'test-razorpay-webhook-secret';
const orderId = 'order_test_123';
const paymentId = 'pay_test_456';

function sign(secret: string, payload: string | Buffer): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

describe('razorpay-signature utilities', () => {
  it('verifies valid checkout signatures and rejects invalid, empty, delimiter, or unconfigured inputs', () => {
    const valid = sign(keySecret, `${orderId}|${paymentId}`);

    expect(
      verifyRazorpayCheckoutSignature({ keySecret, orderId, paymentId, signature: valid }),
    ).toBe(true);
    expect(
      verifyRazorpayCheckoutSignature({
        keySecret,
        orderId,
        paymentId: 'pay_other',
        signature: valid,
      }),
    ).toBe(false);
    expect(
      verifyRazorpayCheckoutSignature({
        keySecret,
        orderId,
        paymentId,
        signature: valid.toUpperCase(),
      }),
    ).toBe(false);
    expect(
      verifyRazorpayCheckoutSignature({ keySecret, orderId, paymentId, signature: 'short' }),
    ).toBe(false);
    expect(
      verifyRazorpayCheckoutSignature({ keySecret, orderId, paymentId, signature: undefined }),
    ).toBe(false);
    expect(
      verifyRazorpayCheckoutSignature({ keySecret: '   ', orderId, paymentId, signature: valid }),
    ).toBe(false);
    expect(
      verifyRazorpayCheckoutSignature({
        keySecret: undefined,
        orderId,
        paymentId,
        signature: valid,
      }),
    ).toBe(false);

    for (const [badOrder, badPayment] of [
      ['', paymentId],
      ['   ', paymentId],
      [orderId, ''],
      [orderId, '   '],
      ['order|split', 'part'],
      ['order', 'split|part'],
    ] as const) {
      expect(
        verifyRazorpayCheckoutSignature({
          keySecret,
          orderId: badOrder,
          paymentId: badPayment,
          signature: sign(keySecret, `${badOrder}|${badPayment}`),
        }),
      ).toBe(false);
    }
  });

  it('verifies webhook signatures against non-empty raw Buffer bytes and rejects tampered/empty input', () => {
    const rawBody = Buffer.from('{"event":"payment.captured", "amount":50000}', 'utf8');
    const valid = sign(webhookSecret, rawBody);

    expect(verifyRazorpayWebhookSignature({ webhookSecret, rawBody, signature: valid })).toBe(true);

    // Re-serialized JSON without the extra space must fail signature verification.
    const reparsed = Buffer.from(JSON.stringify(JSON.parse(rawBody.toString('utf8'))), 'utf8');
    expect(
      verifyRazorpayWebhookSignature({ webhookSecret, rawBody: reparsed, signature: valid }),
    ).toBe(false);
    expect(
      verifyRazorpayWebhookSignature({
        webhookSecret,
        rawBody: Buffer.alloc(0),
        signature: sign(webhookSecret, Buffer.alloc(0)),
      }),
    ).toBe(false);
    expect(
      verifyRazorpayWebhookSignature({ webhookSecret, rawBody, signature: 'g'.repeat(64) }),
    ).toBe(false);
    expect(verifyRazorpayWebhookSignature({ webhookSecret, rawBody, signature: undefined })).toBe(
      false,
    );
    expect(verifyRazorpayWebhookSignature({ webhookSecret: '', rawBody, signature: valid })).toBe(
      false,
    );
    expect(
      verifyRazorpayWebhookSignature({
        webhookSecret,
        rawBody: { event: 'payment.captured' } as unknown as Buffer,
        signature: valid,
      }),
    ).toBe(false);
  });
});
