import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
  OtpRequiredError,
} from '../services/booking.errors';
import {
  HoldExpiringSoonError,
  InvalidPaymentModeError,
  InvalidPaymentSignatureError,
  MinimumPaymentAmountError,
  PaymentAmountChangedError,
  PaymentNotCapturedError,
  PaymentOrderMismatchError,
  PaymentVerificationMismatchError,
} from '../services/payment.errors';
import { RazorpayConfigurationError } from '../services/razorpay-http';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import {
  assertNoSensitiveLeak,
  createPaymentRoutesTestApp,
  mockCreateOrder,
  mockVerifyPayment,
  namedError,
  orderPayload,
  token,
  validOrderBody,
  validVerifyBody,
  verifiedBooking,
} from './public-booking-payments.routes.test-utils';

let app: ReturnType<typeof createPaymentRoutesTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mockCreateOrder.mockResolvedValue(orderPayload);
  mockVerifyPayment.mockResolvedValue({
    booking: { ...verifiedBooking, manageToken: token },
    alreadyConfirmed: false,
  });
  app = createPaymentRoutesTestApp();
});

describe('/public/bookings/payment routes', () => {
  it('creates an order and rejects client-controlled fields strictly', async () => {
    const okRes = await request(app).post('/public/bookings/payment/order').send(validOrderBody);
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual(orderPayload);
    expect(mockCreateOrder).toHaveBeenCalledWith({
      ...validOrderBody,
      clinicSlug: 'sunrise-health',
    });

    const badRes = await request(app)
      .post('/public/bookings/payment/order')
      .send({ ...validOrderBody, amountPaise: 100 });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error).toBe('validation_error');
    assertNoSensitiveLeak(badRes.body);
    expect(mockCreateOrder).toHaveBeenCalledTimes(1);
  });

  it('verifies payment for initial and repeat confirmations and rejects invalid payloads', async () => {
    const first = await request(app).post('/public/bookings/payment/verify').send(validVerifyBody);
    expect(first.status).toBe(200);
    expect(first.body.alreadyConfirmed).toBe(false);
    expect(first.body.booking.manageToken).toBe(token);

    mockVerifyPayment.mockResolvedValueOnce({ booking: verifiedBooking, alreadyConfirmed: true });
    const repeat = await request(app).post('/public/bookings/payment/verify').send(validVerifyBody);
    expect(repeat.status).toBe(200);
    expect(repeat.body.alreadyConfirmed).toBe(true);
    expect(repeat.body.booking.manageToken).toBeUndefined();

    const badRes = await request(app)
      .post('/public/bookings/payment/verify')
      .send({ ...validVerifyBody, razorpaySignature: 'not-hex', paymentStatus: 'paid' });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error).toBe('validation_error');
    assertNoSensitiveLeak(badRes.body);
  });

  it('maps verify domain and provider errors without leaking secrets, tokens, or signatures', async () => {
    const cases = [
      [new PublicResourceNotFoundError(), 404, 'not_found'],
      [new InvalidPaymentSignatureError(), 400, 'invalid_payment_signature'],
      [new PaymentVerificationMismatchError(), 400, 'payment_verification_mismatch'],
      [new PaymentOrderMismatchError(), 400, 'payment_order_mismatch'],
      [new OtpRequiredError(), 403, 'otp_required'],
      [new HoldExpiredError(), 409, 'hold_expired'],
      [new HoldNotActiveError(), 409, 'hold_not_active'],
      [new BookingAlreadyConfirmedError(), 409, 'booking_already_confirmed'],
      [new PaymentNotCapturedError(), 409, 'payment_not_captured'],
      [new RazorpayConfigurationError(), 503, 'payment_unavailable'],
      [
        namedError('RazorpayTimeoutError', 'rzp_test_secret raw-provider-detail'),
        502,
        'payment_provider_error',
      ],
      [
        namedError('RazorpayHttpError', 'rzp_test_secret raw-provider-detail'),
        502,
        'payment_provider_error',
      ],
      [
        namedError('RazorpayNetworkError', 'rzp_test_secret raw-provider-detail'),
        502,
        'payment_provider_error',
      ],
      [
        namedError('RazorpayInvalidResponseError', 'rzp_test_secret raw-provider-detail'),
        502,
        'payment_provider_error',
      ],
      [new Error('rzp_test_secret raw db failure'), 500, 'internal_error'],
    ] as const;

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const [err, status, code] of cases) {
      mockVerifyPayment.mockRejectedValueOnce(err);
      const res = await request(app).post('/public/bookings/payment/verify').send(validVerifyBody);
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error: code });
      assertNoSensitiveLeak(res.body);
    }
    expect(errSpy).toHaveBeenCalledWith('[payment] provider_error', {
      errorName: 'RazorpayHttpError',
    });
    errSpy.mockRestore();
  });

  it('maps order domain and configuration errors without leaking sensitive details', async () => {
    const cases = [
      [new HoldExpiringSoonError(), 409, 'hold_expiring_soon'],
      [new InvalidPaymentModeError(), 409, 'invalid_payment_mode'],
      [new MinimumPaymentAmountError(), 409, 'minimum_payment_amount'],
      [new PaymentAmountChangedError(), 409, 'payment_amount_changed'],
      [new RazorpayConfigurationError(), 503, 'payment_unavailable'],
    ] as const;

    for (const [err, status, code] of cases) {
      mockCreateOrder.mockRejectedValueOnce(err);
      const res = await request(app).post('/public/bookings/payment/order').send(validOrderBody);
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error: code });
      assertNoSensitiveLeak(res.body);
    }
  });

  it('rate limits repeated order (15) and verify (20) requests independently per client', async () => {
    const limitedApp = createPaymentRoutesTestApp();
    for (let i = 0; i < 15; i += 1) {
      const res = await request(limitedApp)
        .post('/public/bookings/payment/order')
        .set('CF-Connecting-IP', '203.0.113.42')
        .send(validOrderBody);
      expect(res.status).toBe(200);
    }
    const orderBlocked = await request(limitedApp)
      .post('/public/bookings/payment/order')
      .set('CF-Connecting-IP', '203.0.113.42')
      .send(validOrderBody);
    expect(orderBlocked.status).toBe(429);
    expect(orderBlocked.body.error).toBe('too_many_requests');
    assertNoSensitiveLeak(orderBlocked.body);

    for (let i = 0; i < 20; i += 1) {
      const res = await request(limitedApp)
        .post('/public/bookings/payment/verify')
        .set('CF-Connecting-IP', '203.0.113.43')
        .send(validVerifyBody);
      expect(res.status).toBe(200);
    }
    const verifyBlocked = await request(limitedApp)
      .post('/public/bookings/payment/verify')
      .set('CF-Connecting-IP', '203.0.113.43')
      .send(validVerifyBody);
    expect(verifyBlocked.status).toBe(429);
    expect(verifyBlocked.body.error).toBe('too_many_requests');
    assertNoSensitiveLeak(verifyBlocked.body);
  });
});
