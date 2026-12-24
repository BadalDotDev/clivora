import { describe, expect, it } from 'vitest';
import {
  bookingPaymentOrderResponseSchema,
  createBookingPaymentOrderSchema,
  verifyBookingPaymentResponseSchema,
  verifyBookingPaymentSchema,
} from './booking-payment.schema';

const validToken = 'b'.repeat(64);
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';

describe('booking payment schemas', () => {
  it('rejects client-supplied amount, currency, or clinicId when creating a payment order', () => {
    expect(
      createBookingPaymentOrderSchema.safeParse({ holdId, holdToken: validToken }).success,
    ).toBe(true);

    for (const extra of [{ amountPaise: 100 }, { currency: 'USD' }, { clinicId: branchId }]) {
      expect(
        createBookingPaymentOrderSchema.safeParse({ holdId, holdToken: validToken, ...extra })
          .success,
      ).toBe(false);
    }
  });

  it('validates test-mode payment order responses and rejects live, uppercase, or malformed keys', () => {
    const base = {
      orderId: 'order_test_123',
      provider: 'razorpay' as const,
      amountPaise: 50000,
      currency: 'INR' as const,
    };

    expect(
      bookingPaymentOrderResponseSchema.parse({ ...base, keyId: '  rzp_test_1234567890  ' }).keyId,
    ).toBe('rzp_test_1234567890');

    for (const badKey of [
      'rzp_live_1234567890',
      '  rzp_live_1234567890  ',
      'RZP_LIVE_1234567890',
      'RZP_TEST_1234567890',
      'rzp_test_',
      'rzp_test_bad key',
      'not_a_key',
    ]) {
      expect(bookingPaymentOrderResponseSchema.safeParse({ ...base, keyId: badKey }).success).toBe(
        false,
      );
    }

    expect(
      bookingPaymentOrderResponseSchema.safeParse({
        ...base,
        currency: 'USD',
        keyId: 'rzp_test_1234567890',
      }).success,
    ).toBe(false);
  });

  it('validates payment verification request and confirmation response strictly', () => {
    expect(
      verifyBookingPaymentSchema.safeParse({
        holdId,
        holdToken: validToken,
        razorpayOrderId: 'order_test_123',
        razorpayPaymentId: 'pay_test_456',
        razorpaySignature: 'sig_abc123',
      }).success,
    ).toBe(true);

    expect(
      verifyBookingPaymentSchema.safeParse({
        holdId,
        holdToken: validToken,
        razorpayOrderId: 'order_test_123',
        razorpayPaymentId: 'pay_test_456',
        razorpaySignature: 'sig_abc123',
        amountPaise: 0,
      }).success,
    ).toBe(false);

    expect(
      verifyBookingPaymentResponseSchema.safeParse({
        booking: {
          appointmentId: holdId,
          status: 'confirmed',
          branchId,
          doctorId,
          serviceId,
          visitType: 'virtual',
          startsAt: '2026-06-15T04:00:00.000Z',
          endsAt: '2026-06-15T04:30:00.000Z',
          pricePaise: 50000,
          currency: 'INR',
          paymentMode: 'online_test',
          paymentStatus: 'paid',
          manageToken: validToken,
        },
      }).success,
    ).toBe(true);
  });
});
