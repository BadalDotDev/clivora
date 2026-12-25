import { describe, expect, it } from 'vitest';
import {
  bookingPaymentOrderResponseSchema,
  createBookingPaymentOrderSchema,
  MIN_ONLINE_PAYMENT_PAISE,
  razorpayWebhookPayloadSchema,
  verifyBookingPaymentResponseSchema,
  verifyBookingPaymentSchema,
} from './booking-payment.schema';

const validToken = 'b'.repeat(64);
const validSig = 'c'.repeat(64);
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const patient = { name: 'Asha Rao', email: 'Asha@Clivora.Test', phone: '+91 9876543210' };

const baseBooking = {
  appointmentId: holdId,
  status: 'confirmed' as const,
  branchId,
  doctorId,
  serviceId,
  visitType: 'virtual' as const,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  pricePaise: 50000,
  currency: 'INR' as const,
  paymentMode: 'online_test' as const,
  paymentStatus: 'paid' as const,
};

const baseEntity = {
  id: 'pay_test_123',
  amount: 50000,
  currency: 'INR',
  status: 'captured',
};

describe('booking payment schemas', () => {
  it('validates order creation with clinicSlug and patient and rejects client overrides', () => {
    const ok = createBookingPaymentOrderSchema.safeParse({
      clinicSlug: '  Sunrise-Health ',
      holdId,
      holdToken: validToken,
      patient,
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.clinicSlug).toBe('sunrise-health');
      expect(ok.data.patient.email).toBe('asha@clivora.test');
    }

    for (const extra of [
      { amountPaise: 100 },
      { currency: 'USD' },
      { clinicId: branchId },
      { paymentStatus: 'paid' },
    ]) {
      expect(
        createBookingPaymentOrderSchema.safeParse({
          clinicSlug: 'sunrise-health',
          holdId,
          holdToken: validToken,
          patient,
          ...extra,
        }).success,
      ).toBe(false);
    }
  });

  it('enforces rzp_test_ keys, INR currency, and minimum 100 paise on order responses', () => {
    const base = {
      orderId: 'order_test_123',
      provider: 'razorpay' as const,
      amountPaise: MIN_ONLINE_PAYMENT_PAISE,
      currency: 'INR' as const,
    };
    expect(
      bookingPaymentOrderResponseSchema.parse({ ...base, keyId: '  rzp_test_12345  ' }).keyId,
    ).toBe('rzp_test_12345');
    expect(
      bookingPaymentOrderResponseSchema.safeParse({
        ...base,
        amountPaise: 99,
        keyId: 'rzp_test_12345',
      }).success,
    ).toBe(false);
    for (const badKey of ['rzp_live_123', '  rzp_live_123  ', 'RZP_LIVE_123', 'rzp_test_', 'bad']) {
      expect(bookingPaymentOrderResponseSchema.safeParse({ ...base, keyId: badKey }).success).toBe(
        false,
      );
    }
    expect(
      bookingPaymentOrderResponseSchema.safeParse({
        ...base,
        currency: 'USD',
        keyId: 'rzp_test_123',
      }).success,
    ).toBe(false);
  });

  it('validates checkout verification requests strictly including 64-hex signature format', () => {
    const valid = {
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken: validToken,
      razorpayOrderId: 'order_test_123',
      razorpayPaymentId: 'pay_test_456',
      razorpaySignature: validSig,
    };
    expect(verifyBookingPaymentSchema.safeParse(valid).success).toBe(true);
    expect(
      verifyBookingPaymentSchema.safeParse({ ...valid, razorpaySignature: validSig.toUpperCase() })
        .success,
    ).toBe(false);
    expect(
      verifyBookingPaymentSchema.safeParse({ ...valid, razorpaySignature: ` ${validSig}` }).success,
    ).toBe(false);
    expect(verifyBookingPaymentSchema.safeParse({ ...valid, amountPaise: 50000 }).success).toBe(
      false,
    );
  });

  it('enforces online_test/paid values and manageToken invariant on verification response', () => {
    expect(
      verifyBookingPaymentResponseSchema.safeParse({
        booking: { ...baseBooking, manageToken: validToken },
        alreadyConfirmed: false,
      }).success,
    ).toBe(true);
    expect(
      verifyBookingPaymentResponseSchema.safeParse({ booking: baseBooking, alreadyConfirmed: true })
        .success,
    ).toBe(true);
    expect(
      verifyBookingPaymentResponseSchema.safeParse({
        booking: { ...baseBooking, manageToken: validToken },
        alreadyConfirmed: true,
      }).success,
    ).toBe(false);
    expect(
      verifyBookingPaymentResponseSchema.safeParse({
        booking: baseBooking,
        alreadyConfirmed: false,
      }).success,
    ).toBe(false);
    expect(
      verifyBookingPaymentResponseSchema.safeParse({
        booking: { ...baseBooking, paymentMode: 'pay_at_clinic', manageToken: validToken },
        alreadyConfirmed: false,
      }).success,
    ).toBe(false);
    expect(
      verifyBookingPaymentResponseSchema.safeParse({
        booking: { ...baseBooking, paymentStatus: 'due_at_clinic', manageToken: validToken },
        alreadyConfirmed: false,
      }).success,
    ).toBe(false);
  });

  it('validates webhook payloads with normal, null, omitted, and invalid order_id and non-payment events', () => {
    const withOrder = razorpayWebhookPayloadSchema.parse({
      event: 'payment.captured',
      account_id: 'acc_ignored',
      payload: {
        payment: {
          entity: { ...baseEntity, order_id: 'order_test_123', email: 'stripped@clivora.test' },
        },
      },
    });
    expect(withOrder.payload.payment?.entity).toEqual({
      ...baseEntity,
      order_id: 'order_test_123',
    });

    expect(
      razorpayWebhookPayloadSchema.safeParse({
        event: 'payment.captured',
        payload: { payment: { entity: { ...baseEntity, order_id: null } } },
      }).success,
    ).toBe(true);
    expect(
      razorpayWebhookPayloadSchema.safeParse({
        event: 'payment.captured',
        payload: { payment: { entity: baseEntity } },
      }).success,
    ).toBe(true);
    expect(
      razorpayWebhookPayloadSchema.safeParse({
        event: 'payment.captured',
        payload: { payment: { entity: { ...baseEntity, order_id: '' } } },
      }).success,
    ).toBe(false);

    const failed = razorpayWebhookPayloadSchema.parse({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            ...baseEntity,
            status: 'failed',
            order_id: 'order_test_123',
            error_code: 'BAD_REQUEST_ERROR',
            error_description: 'Payment failed in test mode.',
          },
        },
      },
    });
    expect(failed.payload.payment?.entity.error_code).toBe('BAD_REQUEST_ERROR');

    expect(
      razorpayWebhookPayloadSchema.safeParse({ event: 'refund.created', payload: {} }).success,
    ).toBe(true);
  });
});
