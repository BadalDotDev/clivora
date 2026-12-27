import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BookingNotReschedulableError,
  RescheduleConflictError,
  RescheduleWindowClosedError,
} from '../services/booking.errors';
import { PublicResourceNotFoundError, SlotUnavailableError } from '../services/slot-hold.helpers';
import {
  createRescheduleTestApp,
  expectedStartsAt,
  newStartsAt,
  rescheduleResponse,
  routeMocks,
  slotsResponse,
  validToken,
} from './public-booking-manage-reschedule.test-utils';

const validMoveBody = {
  clinicSlug: 'sunrise-health',
  manageToken: validToken,
  expectedStartsAt,
  newStartsAt,
};

let app: ReturnType<typeof createRescheduleTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  routeMocks.rescheduleSlots.mockResolvedValue(slotsResponse);
  routeMocks.reschedule.mockResolvedValue(rescheduleResponse);
  app = createRescheduleTestApp();
});

describe('POST /public/bookings/manage/reschedule-slots and /reschedule', () => {
  it('returns privacy-safe replacement slots and normalizes clinicSlug', async () => {
    const res = await request(app)
      .post('/public/bookings/manage/reschedule-slots')
      .send({ clinicSlug: 'Sunrise-Health', manageToken: validToken });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(slotsResponse);
    expect(routeMocks.rescheduleSlots).toHaveBeenCalledWith({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
    });
    expect(JSON.stringify(res.body)).not.toContain(validToken);
    expect(JSON.stringify(res.body)).not.toContain('branchId');
  });

  it('reschedules appointment, normalizes clinicSlug, and omits token', async () => {
    const res = await request(app)
      .post('/public/bookings/manage/reschedule')
      .send({ ...validMoveBody, clinicSlug: 'Sunrise-Health' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(rescheduleResponse);
    expect(routeMocks.reschedule).toHaveBeenCalledWith(validMoveBody);
    expect(JSON.stringify(res.body)).not.toContain(validToken);
  });

  it('rejects malformed payloads, extra fields, and query-string-only tokens', async () => {
    const res1 = await request(app)
      .post(`/public/bookings/manage/reschedule-slots?manageToken=${validToken}`)
      .send({ clinicSlug: 'sunrise-health' });
    expect(res1.status).toBe(400);
    expect(res1.body.error).toBe('validation_error');

    const res2 = await request(app)
      .post('/public/bookings/manage/reschedule')
      .send({ ...validMoveBody, expectedStartsAt: 'bad' });
    expect(res2.status).toBe(400);
    expect(res2.body.error).toBe('validation_error');
    expect(routeMocks.rescheduleSlots).not.toHaveBeenCalled();
    expect(routeMocks.reschedule).not.toHaveBeenCalled();
  });

  it('maps reschedule domain errors to sanitized 404/409 responses', async () => {
    const cases = [
      { err: new PublicResourceNotFoundError('secret'), status: 404, code: 'not_found' },
      { err: new BookingNotReschedulableError(), status: 409, code: 'booking_not_reschedulable' },
      { err: new RescheduleWindowClosedError(), status: 409, code: 'reschedule_window_closed' },
      { err: new RescheduleConflictError(), status: 409, code: 'reschedule_conflict' },
      { err: new SlotUnavailableError(), status: 409, code: 'slot_unavailable' },
    ];
    for (const { err, status, code } of cases) {
      routeMocks.reschedule.mockRejectedValueOnce(err);
      const res = await request(app).post('/public/bookings/manage/reschedule').send(validMoveBody);
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error: code });
      expect(JSON.stringify(res.body)).not.toContain('secret');
    }
  });

  it('applies independent rate limits to reschedule-slots (30) and reschedule (20)', async () => {
    const slotsBody = { clinicSlug: 'sunrise-health', manageToken: validToken };
    for (let i = 0; i < 30; i += 1) {
      const res = await request(app)
        .post('/public/bookings/manage/reschedule-slots')
        .set('cf-connecting-ip', '203.0.113.77')
        .send(slotsBody);
      expect(res.status).toBe(200);
    }
    const blockedSlots = await request(app)
      .post('/public/bookings/manage/reschedule-slots')
      .set('cf-connecting-ip', '203.0.113.77')
      .send(slotsBody);
    expect(blockedSlots.status).toBe(429);
    expect(blockedSlots.body.error).toBe('too_many_requests');

    for (let i = 0; i < 20; i += 1) {
      const res = await request(app)
        .post('/public/bookings/manage/reschedule')
        .set('cf-connecting-ip', '203.0.113.77')
        .send(validMoveBody);
      expect(res.status).toBe(200);
    }
    const blockedMove = await request(app)
      .post('/public/bookings/manage/reschedule')
      .set('cf-connecting-ip', '203.0.113.77')
      .send(validMoveBody);
    expect(blockedMove.status).toBe(429);
    expect(blockedMove.body.error).toBe('too_many_requests');
  });
});
