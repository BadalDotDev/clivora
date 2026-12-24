import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getPublicHoldTargetRateLimitKey } from '../middleware/login-rate-limit';
import { PublicResourceNotFoundError, SlotUnavailableError } from '../services/slot-hold.service';
import { createPublicSlotsRouter } from './public-slots.routes';

const mockListPublicSlots = vi.fn();
const mockCreateTemporaryHold = vi.fn();
const mockReleaseTemporaryHold = vi.fn();

const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const holdToken = 'a'.repeat(64);

const validHoldBody = {
  clinicSlug: 'sunrise-health',
  branchId,
  doctorId,
  serviceId,
  visitType: 'in_clinic',
  startsAt: '2026-06-15T03:30:00.000Z',
};

const holdResponse = {
  id: holdId,
  doctorId,
  branchId,
  serviceId,
  visitType: 'in_clinic',
  startsAt: '2026-06-15T03:30:00.000Z',
  endsAt: '2026-06-15T04:00:00.000Z',
  status: 'held',
  holdExpiresAt: '2026-06-15T00:10:00.000Z',
  pricePaise: 50000,
  paymentMode: 'pay_at_clinic',
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public',
    createPublicSlotsRouter({
      listPublicSlots: mockListPublicSlots,
      createTemporaryHold: mockCreateTemporaryHold,
      releaseTemporaryHold: mockReleaseTemporaryHold,
    }),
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
  mockListPublicSlots.mockResolvedValue({
    clinicTimezone: 'Asia/Kolkata',
    slotMinutes: 30,
    bufferMinutes: 10,
    slots: [],
  });
  mockCreateTemporaryHold.mockResolvedValue({ hold: holdResponse, holdToken });
  mockReleaseTemporaryHold.mockResolvedValue({ status: 'released' });
  app = createTestApp();
});

describe('/public slots and holds routes', () => {
  it('returns public slots without authentication and validates query params', async () => {
    const okRes = await request(app).get('/public/slots').query({
      clinicSlug: 'sunrise-health',
      branchId,
      doctorId,
    });
    expect(okRes.status).toBe(200);
    expect(mockListPublicSlots).toHaveBeenCalledWith({
      clinicSlug: 'sunrise-health',
      branchId,
      doctorId,
    });

    const badRes = await request(app).get('/public/slots').query({
      clinicSlug: 'sunrise-health',
      clinicId: '660e8400-e29b-41d4-a716-446655440000',
      branchId,
      doctorId,
    });
    expect(badRes.status).toBe(400);
  });

  it('creates a hold with 201 and maps 404/409/400/500 cleanly', async () => {
    const okRes = await request(app).post('/public/holds').send(validHoldBody);
    expect(okRes.status).toBe(201);
    expect(okRes.body).toEqual({ hold: holdResponse, holdToken });

    const overrideRes = await request(app)
      .post('/public/holds')
      .send({ ...validHoldBody, pricePaise: 0 });
    expect(overrideRes.status).toBe(400);

    mockCreateTemporaryHold.mockRejectedValueOnce(new SlotUnavailableError());
    const conflictRes = await request(app).post('/public/holds').send(validHoldBody);
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body).toEqual({ error: 'slot_unavailable' });

    mockCreateTemporaryHold.mockRejectedValueOnce(new PublicResourceNotFoundError());
    const missingRes = await request(app).post('/public/holds').send(validHoldBody);
    expect(missingRes.status).toBe(404);
    expect(missingRes.body).toEqual({ error: 'not_found' });

    mockCreateTemporaryHold.mockRejectedValueOnce(new Error('DB crash'));
    const errRes = await request(app).post('/public/holds').send(validHoldBody);
    expect(errRes.status).toBe(500);
    expect(errRes.body).toEqual({ error: 'internal_error' });
  });

  it('rate-limits POST /public/holds after 15 requests per IP', async () => {
    for (let i = 0; i < 15; i++) {
      const res = await request(app)
        .post('/public/holds')
        .set('CF-Connecting-IP', '49.34.238.150')
        .send(validHoldBody);
      expect(res.status).toBe(201);
    }

    const blocked = await request(app)
      .post('/public/holds')
      .set('CF-Connecting-IP', '49.34.238.150')
      .send(validHoldBody);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
  });

  it('normalizes and bounds the secondary per-target hold rate-limit key', () => {
    expect(
      getPublicHoldTargetRateLimitKey({
        clinicSlug: ' Sunrise-Health ',
        doctorId: doctorId.toUpperCase(),
      }),
    ).toBe(`hold:sunrise-health:${doctorId}`);
    expect(getPublicHoldTargetRateLimitKey({ clinicSlug: 'bad slug!', doctorId })).toBe(
      'invalid-hold-target',
    );
    expect(getPublicHoldTargetRateLimitKey({ clinicSlug: 'sunrise-health', doctorId: 'x' })).toBe(
      'clinic:sunrise-health:invalid-doctor',
    );
    expect(getPublicHoldTargetRateLimitKey(null)).toBe('invalid-hold-target');
  });
});
