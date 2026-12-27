import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  CancellationWindowClosedError,
} from '../services/booking.errors';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { createPublicBookingManageRouter } from './public-booking-manage.routes';

const validToken = 'a1b2c3d4'.repeat(8);
const cancelledResponse = {
  appointment: {
    bookingReference: '770E8400',
    status: 'cancelled' as const,
    paymentStatus: 'paid' as const,
    paymentMode: 'online_test' as const,
    pricePaise: 50000,
    currency: 'INR' as const,
    visitType: 'in_clinic' as const,
    startsAt: '2026-06-15T10:00:00.000Z',
    endsAt: '2026-06-15T10:30:00.000Z',
    clinic: {
      name: 'Sunrise Health',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      isDemo: true,
    },
    branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
    service: { name: 'General Consultation', category: 'Primary Care' },
    doctor: { name: 'Dr. Asha', specialty: 'General Medicine', slotMinutes: 30 },
  },
  refundRequired: true,
};

const mockLookup = vi.fn();
const mockCancel = vi.fn();
const mockRescheduleSlots = vi.fn();
const mockReschedule = vi.fn();

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public/bookings',
    createPublicBookingManageRouter({
      lookupBookingByManageToken: mockLookup,
      cancelBookingByManageToken: mockCancel,
      listRescheduleSlots: mockRescheduleSlots,
      rescheduleBookingByManageToken: mockReschedule,
    }),
  );
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      void err;
      res.status(500).json({ error: 'internal_error' });
    },
  );
  return app;
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mockCancel.mockResolvedValue(cancelledResponse);
  app = createTestApp();
});

describe('POST /public/bookings/manage/cancel', () => {
  it('cancels appointment, normalizes clinicSlug, and omits token and internal details', async () => {
    const res = await request(app)
      .post('/public/bookings/manage/cancel')
      .send({ clinicSlug: 'Sunrise-Health', manageToken: validToken, reason: '  Plans changed  ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(cancelledResponse);
    expect(mockCancel).toHaveBeenCalledWith({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
      reason: 'Plans changed',
    });
    expect(JSON.stringify(res.body)).not.toContain(validToken);
    expect(res.body.appointment.paymentStatus).toBe('paid');
    expect(res.body.refundRequired).toBe(true);
  });

  it('rejects extra fields, oversized reason, malformed token, and query-string-only token', async () => {
    const badBodies = [
      { clinicSlug: 'sunrise-health', manageToken: validToken, refundStatus: 'refunded' },
      { clinicSlug: 'sunrise-health', manageToken: validToken, reason: 'x'.repeat(301) },
      { clinicSlug: 'sunrise-health', manageToken: 'invalid' },
    ];
    for (const body of badBodies) {
      const res = await request(app).post('/public/bookings/manage/cancel').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }
    const queryRes = await request(app)
      .post(`/public/bookings/manage/cancel?manageToken=${validToken}`)
      .send({ clinicSlug: 'sunrise-health' });
    expect(queryRes.status).toBe(400);
    expect(queryRes.body.error).toBe('validation_error');
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('maps domain errors to sanitized 404/409 responses without leaking secrets', async () => {
    const cases = [
      { err: new PublicResourceNotFoundError('secret_token'), status: 404, code: 'not_found' },
      { err: new BookingAlreadyCancelledError(), status: 409, code: 'booking_already_cancelled' },
      { err: new BookingNotCancellableError(), status: 409, code: 'booking_not_cancellable' },
      { err: new CancellationWindowClosedError(), status: 409, code: 'cancellation_window_closed' },
    ];
    for (const { err, status, code } of cases) {
      mockCancel.mockRejectedValueOnce(err);
      const res = await request(app)
        .post('/public/bookings/manage/cancel')
        .send({ clinicSlug: 'sunrise-health', manageToken: validToken });
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error: code });
      expect(JSON.stringify(res.body)).not.toContain(validToken);
      expect(JSON.stringify(res.body)).not.toContain('secret_token');
    }
  });

  it('allows 20 cancel requests and rejects the 21st with 429 too_many_requests', async () => {
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app)
        .post('/public/bookings/manage/cancel')
        .set('cf-connecting-ip', '203.0.113.55')
        .send({ clinicSlug: 'sunrise-health', manageToken: validToken });
      expect(res.status).toBe(200);
    }
    const blocked = await request(app)
      .post('/public/bookings/manage/cancel')
      .set('cf-connecting-ip', '203.0.113.55')
      .send({ clinicSlug: 'sunrise-health', manageToken: validToken });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
  });
});
