import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createPublicBookingsRouter } from '../routes/public-bookings.routes';
import { getOtpEmailRateLimitKey } from './public-rate-limit';

const holdId = '880e8400-e29b-41d4-a716-446655440000';
const holdToken = 'a'.repeat(64);
const patient = { name: 'Asha Rao', email: 'Asha@Clivora.Test', phone: '+91 9876543210' };

describe('getOtpEmailRateLimitKey and per-email OTP limiting', () => {
  it('normalizes and SHA-256 hashes email without retaining raw addresses', () => {
    const keyA = getOtpEmailRateLimitKey({ patient: { email: '  Asha@Clivora.Test  ' } });
    const keyB = getOtpEmailRateLimitKey({ patient: { email: 'asha@clivora.test' } });

    expect(keyA).toBe(keyB);
    expect(keyA).toMatch(/^otp-email:[a-f0-9]{64}$/);
    expect(keyA).not.toContain('asha@clivora.test');
  });

  it('handles missing or malformed email values safely without throwing', () => {
    for (const bad of [
      null,
      undefined,
      {},
      { patient: null },
      { patient: { email: 'bad' } },
      { patient: { email: 42 } },
    ]) {
      expect(getOtpEmailRateLimitKey(bad)).toBe('invalid-email');
    }
  });

  it('rate-limits POST /public/bookings/otp/request after 5 requests per normalized email across rotating IPs', async () => {
    const app = express();
    app.use(express.json());
    const requestBookingOtp = vi
      .fn()
      .mockResolvedValue({ message: 'otp_sent', expiresAt: '2026-06-15T00:12:00.000Z' });
    app.use(
      '/public/bookings',
      createPublicBookingsRouter(
        { requestBookingOtp, verifyBookingOtp: vi.fn() },
        { confirmPayAtClinicBooking: vi.fn() },
      ),
    );

    for (let i = 0; i < 5; i++) {
      const emailVariant = i % 2 === 0 ? '  Asha@Clivora.Test ' : 'asha@clivora.test';
      const res = await request(app)
        .post('/public/bookings/otp/request')
        .set('CF-Connecting-IP', `198.51.100.${i + 1}`)
        .send({
          clinicSlug: 'sunrise-health',
          holdId,
          holdToken,
          patient: { ...patient, email: emailVariant },
        });
      expect(res.status).toBe(200);
    }

    const blocked = await request(app)
      .post('/public/bookings/otp/request')
      .set('CF-Connecting-IP', '198.51.100.99')
      .send({ clinicSlug: 'sunrise-health', holdId, holdToken, patient });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: 'too_many_requests',
      message: 'Too many verification code requests. Please try again later.',
    });
  });
});
