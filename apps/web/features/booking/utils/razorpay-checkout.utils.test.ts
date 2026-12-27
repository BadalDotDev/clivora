// @vitest-environment jsdom
import type { BookingPaymentOrderResponse } from '@clivora/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import {
  RazorpayCheckoutConfigError,
  RazorpaySdkLoadError,
  type RazorpayCheckoutConstructor,
} from './razorpay-checkout.types';
import {
  buildRazorpayCheckoutOptions,
  getRazorpayCheckoutErrorMessage,
  openRazorpayCheckout,
  toVerifyPaymentInput,
} from './razorpay-checkout.utils';

const validOrder: BookingPaymentOrderResponse = {
  orderId: 'order_Test12345',
  provider: 'razorpay',
  amountPaise: 50000,
  currency: 'INR',
  keyId: 'rzp_test_AbCdEf123',
};

const validHoldId = '990e8400-e29b-41d4-a716-446655440000';
const validHoldToken = 'a1b2c3d4'.repeat(8);
const validSignature = '0f1e2d3c'.repeat(8);

describe('razorpay checkout utils', () => {
  it('builds checkout options strictly from server-issued order response', () => {
    const onSuccess = vi.fn();
    const onDismiss = vi.fn();
    const options = buildRazorpayCheckoutOptions({
      order: validOrder,
      clinicName: 'Sunrise Health',
      description: 'General Consultation',
      guest: { name: 'Priya Nair', email: 'priya@example.com', phone: '+91 98765 43210' },
      onSuccess,
      onDismiss,
    });

    expect(options.key).toBe(validOrder.keyId);
    expect(options.amount).toBe(validOrder.amountPaise);
    expect(options.currency).toBe('INR');
    expect(options.order_id).toBe(validOrder.orderId);
    expect(options.prefill).toEqual({
      name: 'Priya Nair',
      email: 'priya@example.com',
      contact: '+91 98765 43210',
    });

    options.modal?.ondismiss?.();
    expect(onDismiss).toHaveBeenCalledTimes(1);

    const payload = {
      razorpay_order_id: validOrder.orderId,
      razorpay_payment_id: 'pay_Test98765',
      razorpay_signature: validSignature,
    };
    options.handler(payload);
    expect(onSuccess).toHaveBeenCalledWith(payload);
  });

  it('rejects live keys, malformed keys, and below-minimum amounts', () => {
    const base = {
      clinicName: 'Sunrise Health',
      description: 'Consultation',
      guest: { name: 'Priya', email: 'priya@example.com', phone: '+91 98765 43210' },
      onSuccess: vi.fn(),
    };

    expect(() =>
      buildRazorpayCheckoutOptions({ ...base, order: { ...validOrder, keyId: 'rzp_live_12345' } }),
    ).toThrow(RazorpayCheckoutConfigError);
    expect(() =>
      buildRazorpayCheckoutOptions({ ...base, order: { ...validOrder, amountPaise: 99 } }),
    ).toThrow(RazorpayCheckoutConfigError);
    expect(() =>
      buildRazorpayCheckoutOptions({ ...base, order: { ...validOrder, orderId: '' } }),
    ).toThrow(RazorpayCheckoutConfigError);
  });

  it('rejects malformed checkout callback payloads without invoking onSuccess', () => {
    const onSuccess = vi.fn();
    const onInvalidResponse = vi.fn();
    const options = buildRazorpayCheckoutOptions({
      order: validOrder,
      clinicName: 'Sunrise Health',
      description: 'Consultation',
      guest: { name: 'Priya', email: 'priya@example.com', phone: '+91 98765 43210' },
      onSuccess,
      onInvalidResponse,
    });

    options.handler({
      razorpay_order_id: validOrder.orderId,
      razorpay_payment_id: 'pay_Test98765',
      razorpay_signature: 'not-a-valid-signature',
    });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onInvalidResponse).toHaveBeenCalledTimes(1);
  });

  it('builds strict verify input and rejects mismatched order IDs', () => {
    const mismatch = toVerifyPaymentInput({
      clinicSlug: 'sunrise-health',
      holdId: validHoldId,
      holdToken: validHoldToken,
      expectedOrderId: validOrder.orderId,
      response: {
        razorpay_order_id: 'order_Other999',
        razorpay_payment_id: 'pay_Test98765',
        razorpay_signature: validSignature,
      },
    });
    expect(mismatch).toBeNull();

    const valid = toVerifyPaymentInput({
      clinicSlug: 'sunrise-health',
      holdId: validHoldId,
      holdToken: validHoldToken,
      expectedOrderId: validOrder.orderId,
      response: {
        razorpay_order_id: validOrder.orderId,
        razorpay_payment_id: 'pay_Test98765',
        razorpay_signature: validSignature,
      },
    });
    expect(valid).toEqual({
      clinicSlug: 'sunrise-health',
      holdId: validHoldId,
      holdToken: validHoldToken,
      razorpayOrderId: validOrder.orderId,
      razorpayPaymentId: 'pay_Test98765',
      razorpaySignature: validSignature,
    });
  });

  it('opens checkout, wires payment.failed safely, and sanitizes errors', () => {
    const open = vi.fn();
    const close = vi.fn();
    const onPaymentFailed = vi.fn();
    let failedListener: ((payload: unknown) => void) | undefined;
    const FakeRazorpay = vi.fn().mockImplementation(() => ({
      open,
      close,
      on: vi.fn((event: string, cb: (payload: unknown) => void) => {
        if (event === 'payment.failed') failedListener = cb;
      }),
    })) as unknown as RazorpayCheckoutConstructor;

    const options = buildRazorpayCheckoutOptions({
      order: validOrder,
      clinicName: 'Sunrise Health',
      description: 'Consultation',
      guest: { name: 'Priya', email: 'priya@example.com', phone: '+91 98765 43210' },
      onSuccess: vi.fn(),
    });
    const handle = openRazorpayCheckout({ Razorpay: FakeRazorpay, options, onPaymentFailed });
    expect(open).toHaveBeenCalledTimes(1);
    failedListener?.({ error: { description: 'secret_provider_trace' } });
    expect(onPaymentFailed).toHaveBeenCalledTimes(1);
    handle.close();
    expect(close).toHaveBeenCalledTimes(1);

    const ThrowingRazorpay = vi.fn().mockImplementation(() => {
      throw new Error('raw_sdk_secret');
    }) as unknown as RazorpayCheckoutConstructor;
    expect(() => openRazorpayCheckout({ Razorpay: ThrowingRazorpay, options })).toThrow(
      RazorpaySdkLoadError,
    );

    expect(getRazorpayCheckoutErrorMessage(new RazorpaySdkLoadError())).toContain(
      'Unable to load the payment checkout',
    );
    expect(getRazorpayCheckoutErrorMessage(new RazorpayCheckoutConfigError())).toContain(
      'currently unavailable',
    );
    expect(getRazorpayCheckoutErrorMessage(new ApiError(502, 'payment_provider_error'))).toContain(
      'temporarily unavailable',
    );
    expect(getRazorpayCheckoutErrorMessage(new Error('raw_secret_xyz'))).not.toContain(
      'raw_secret_xyz',
    );
  });
});
