import { createHmac, timingSafeEqual } from 'node:crypto';

const HEX_64_REGEX = /^[a-f0-9]{64}$/;
const ZERO_DIGEST = Buffer.alloc(32);

function compareHexDigestConstantTime(
  expectedDigest: Buffer,
  suppliedSignature: string | undefined,
): boolean {
  const isValidHex = typeof suppliedSignature === 'string' && HEX_64_REGEX.test(suppliedSignature);
  const suppliedDigest = isValidHex ? Buffer.from(suppliedSignature, 'hex') : ZERO_DIGEST;
  const matches = timingSafeEqual(expectedDigest, suppliedDigest);
  return isValidHex && matches;
}

/**
 * Verifies a Razorpay checkout signature: HMAC-SHA256(keySecret, `${orderId}|${paymentId}`).
 * Rejects empty, whitespace-only, or delimiter-containing IDs; compares in constant time.
 */
export function verifyRazorpayCheckoutSignature(params: {
  keySecret: string | undefined;
  orderId: string;
  paymentId: string;
  signature: string | undefined;
}): boolean {
  const secret = params.keySecret?.trim();
  const validIds =
    params.orderId.trim().length > 0 &&
    params.paymentId.trim().length > 0 &&
    !params.orderId.includes('|') &&
    !params.paymentId.includes('|');
  const hasInputs = Boolean(secret) && validIds;
  const expectedDigest = createHmac('sha256', secret || 'invalid')
    .update(`${params.orderId}|${params.paymentId}`)
    .digest();
  const matches = compareHexDigestConstantTime(expectedDigest, params.signature);
  return hasInputs && matches;
}

/**
 * Verifies a Razorpay webhook signature: HMAC-SHA256(webhookSecret, rawBodyBytes).
 * Requires a non-empty raw `Buffer` (not parsed JSON) and compares in constant time.
 */
export function verifyRazorpayWebhookSignature(params: {
  webhookSecret: string | undefined;
  rawBody: Buffer;
  signature: string | undefined;
}): boolean {
  if (!Buffer.isBuffer(params.rawBody) || params.rawBody.length === 0) {
    return false;
  }
  const secret = params.webhookSecret?.trim();
  const hasSecret = Boolean(secret);
  const expectedDigest = createHmac('sha256', secret || 'invalid')
    .update(params.rawBody)
    .digest();
  const matches = compareHexDigestConstantTime(expectedDigest, params.signature);
  return hasSecret && matches;
}
