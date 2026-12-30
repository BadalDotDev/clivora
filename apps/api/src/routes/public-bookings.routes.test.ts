import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  InvalidOtpError,
  OtpAttemptsExceededError,
  OtpDeliveryError,
  OtpRequiredError,
  PaymentRequiredError,
} from '../services/booking.errors';
import { OtpConfigurationError } from '../services/otp-crypto';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { createPublicBookingsRouter } from './public-bookings.routes';

const mockRequestOtp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockConfirm = vi.fn();

const holdId = '880e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const token = 'a'.repeat(64);
const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };

const booking = {
  appointmentId: holdId,
  status: 'confirmed' as const,
  branchId,
  doctorId,
  serviceId,
  visitType: 'in_clinic' as const,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  pricePaise: 50000,
  currency: 'INR' as const,
  paymentMode: 'pay_at_clinic' as const,
  paymentStatus: 'due_at_clinic' as const,
  manageToken: token,
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public/bookings',
    createPublicBookingsRouter(
      { requestBookingOtp: mockRequestOtp, verifyBookingOtp: mockVerifyOtp },
      { confirmPayAtClinicBooking: mockConfirm },
    ),
  );
  const onError: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(onError);
  return app;
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mockRequestOtp.mockResolvedValue({ message: 'otp_sent', expiresAt: '2026-06-15T00:12:00.000Z' });
  mockVerifyOtp.mockResolvedValue({
    message: 'otp_verified',
    email: patient.email,
    verifiedAt: '2026-06-15T00:03:00.000Z',
  });
  mockConfirm.mockResolvedValue({ booking });
  app = createTestApp();
});

describe('/public/bookings routes', () => {
  it('handles OTP request, verify, and confirmation happy paths strictly', async () => {
    const reqRes = await request(app)
      .post('/public/bookings/otp/request')
      .send({ clinicSlug: 'Sunrise-Health', holdId, holdToken: token, patient });
    expect(reqRes.status).toBe(200);
    expect(reqRes.body.message).toBe('otp_sent');

    const verRes = await request(app).post('/public/bookings/otp/verify').send({
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken: token,
      email: patient.email,
      code: '123456',
    });
    expect(verRes.status).toBe(200);
    expect(verRes.body.message).toBe('otp_verified');

    const confRes = await request(app)
      .post('/public/bookings/confirm')
      .send({ clinicSlug: 'sunrise-health', holdId, holdToken: token, patient });
    expect(confRes.status).toBe(201);
    expect(confRes.body).toEqual({ booking });
  });

  it('rejects missing clinicSlug and maps domain errors to consistent status codes', async () => {
    expect(
      (
        await request(app)
          .post('/public/bookings/confirm')
          .send({ holdId, holdToken: token, patient })
      ).status,
    ).toBe(400);

    mockVerifyOtp.mockRejectedValueOnce(new InvalidOtpError());
    expect(
      (
        await request(app).post('/public/bookings/otp/verify').send({
          clinicSlug: 'sunrise-health',
          holdId,
          holdToken: token,
          email: patient.email,
          code: '000000',
        })
      ).body,
    ).toEqual({ error: 'invalid_otp' });

    mockVerifyOtp.mockRejectedValueOnce(new OtpAttemptsExceededError());
    expect(
      (
        await request(app).post('/public/bookings/otp/verify').send({
          clinicSlug: 'sunrise-health',
          holdId,
          holdToken: token,
          email: patient.email,
          code: '000000',
        })
      ).status,
    ).toBe(429);

    for (const [err, status, code] of [
      [new PublicResourceNotFoundError(), 404, 'not_found'],
      [new OtpRequiredError(), 403, 'otp_required'],
      [new PaymentRequiredError(), 409, 'payment_required'],
      [new HoldExpiredError(), 409, 'hold_expired'],
      [new BookingAlreadyConfirmedError(), 409, 'booking_already_confirmed'],
    ] as const) {
      mockConfirm.mockRejectedValueOnce(err);
      const res = await request(app)
        .post('/public/bookings/confirm')
        .send({ clinicSlug: 'sunrise-health', holdId, holdToken: token, patient });
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error: code });
    }

    for (const [err, status, code] of [
      [new OtpDeliveryError(), 503, 'email_delivery_unavailable'],
      [new OtpConfigurationError(), 503, 'otp_unavailable'],
    ] as const) {
      mockRequestOtp.mockRejectedValueOnce(err);
      const res = await request(app)
        .post('/public/bookings/otp/request')
        .send({ clinicSlug: 'sunrise-health', holdId, holdToken: token, patient });
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error: code });
    }
  });
});
