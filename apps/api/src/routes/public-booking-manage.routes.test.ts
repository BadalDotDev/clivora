import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { createPublicBookingManageRouter } from './public-booking-manage.routes';

const validToken = 'a1b2c3d4'.repeat(8);
const validResponse = {
  appointment: {
    bookingReference: '770E8400',
    status: 'confirmed' as const,
    paymentStatus: 'due_at_clinic' as const,
    paymentMode: 'pay_at_clinic' as const,
    pricePaise: 50000,
    currency: 'INR' as const,
    visitType: 'in_clinic' as const,
    startsAt: '2026-06-15T04:00:00.000Z',
    endsAt: '2026-06-15T04:30:00.000Z',
    clinic: {
      name: 'Sunrise Health',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      isDemo: true,
    },
    branch: {
      name: 'Main Branch',
      address: '12 MG Road',
      city: 'Bengaluru',
      phone: null,
    },
    service: {
      name: 'General Consultation',
      category: 'Primary Care',
    },
    doctor: {
      name: 'Dr. Asha',
      specialty: 'General Medicine',
      slotMinutes: 30,
    },
  },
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
  mockLookup.mockResolvedValue(validResponse);
  app = createTestApp();
});

describe('POST /public/bookings/manage/lookup', () => {
  it('returns safe appointment summary and normalizes clinicSlug', async () => {
    const res = await request(app)
      .post('/public/bookings/manage/lookup')
      .send({ clinicSlug: 'Sunrise-Health', manageToken: validToken });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(validResponse);
    expect(mockLookup).toHaveBeenCalledWith({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
    });
    expect(JSON.stringify(res.body)).not.toContain(validToken);
  });

  it('rejects malformed body, extra fields, and token passed only via query string', async () => {
    const extraRes = await request(app).post('/public/bookings/manage/lookup').send({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
      bookingReference: '770E8400',
    });
    expect(extraRes.status).toBe(400);
    expect(extraRes.body.error).toBe('validation_error');

    const queryRes = await request(app)
      .post(`/public/bookings/manage/lookup?manageToken=${validToken}`)
      .send({ clinicSlug: 'sunrise-health' });
    expect(queryRes.status).toBe(400);
    expect(queryRes.body.error).toBe('validation_error');
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it('returns consistent 404 not_found without leaking sensitive details', async () => {
    mockLookup.mockRejectedValueOnce(new PublicResourceNotFoundError('secret_internal_detail'));
    const res = await request(app)
      .post('/public/bookings/manage/lookup')
      .send({ clinicSlug: 'sunrise-health', manageToken: validToken });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not_found' });
    expect(JSON.stringify(res.body)).not.toContain(validToken);
    expect(JSON.stringify(res.body)).not.toContain('secret_internal_detail');
  });

  it('allows 20 requests and rejects the 21st with 429 too_many_requests', async () => {
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app)
        .post('/public/bookings/manage/lookup')
        .set('cf-connecting-ip', '203.0.113.42')
        .send({ clinicSlug: 'sunrise-health', manageToken: validToken });
      expect(res.status).toBe(200);
    }

    const blocked = await request(app)
      .post('/public/bookings/manage/lookup')
      .set('cf-connecting-ip', '203.0.113.42')
      .send({ clinicSlug: 'sunrise-health', manageToken: validToken });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
  });
});
