import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { TimeOffNotFoundError } from '../services/time-off.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  listClinicClosures: vi.fn(),
  createClinicClosure: vi.fn(),
  deleteClinicClosure: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({ verifyAccessToken: mocks.verifyAccessToken }));

import { createClinicClosuresRouter } from './clinic-closures.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const userId = '550e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const closureId = '770e8400-e29b-41d4-a716-446655440000';

const closureResponse = {
  id: closureId,
  doctorId: null,
  branchId,
  startsOn: '2026-10-02',
  endsOn: '2026-10-02',
  reason: 'Public holiday',
  createdAt: '2026-12-24T10:00:00.000Z',
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/clinic/closures',
    createClinicClosuresRouter(config, {
      getClinicTimezone: vi.fn().mockResolvedValue('Asia/Kolkata'),
      listDoctorTimeOff: vi.fn(),
      listClinicClosures: mocks.listClinicClosures,
      createDoctorTimeOff: vi.fn(),
      createClinicClosure: mocks.createClinicClosure,
      deleteDoctorTimeOff: vi.fn(),
      deleteClinicClosure: mocks.deleteClinicClosure,
    }),
  );
  const onError: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(onError);
  return app;
}

function authAs(role: UserRole, authClinicId: string | null = clinicId) {
  mocks.verifyAccessToken.mockResolvedValue({ userId, role, clinicId: authClinicId });
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listClinicClosures.mockResolvedValue([closureResponse]);
  mocks.createClinicClosure.mockResolvedValue({
    timeOff: closureResponse,
    cancelledAppointmentCount: 0,
  });
  mocks.deleteClinicClosure.mockResolvedValue(undefined);
  app = createTestApp();
});

describe('/clinic/closures', () => {
  it('enforces auth and clinic_admin role', async () => {
    expect((await request(app).get('/clinic/closures')).status).toBe(401);

    authAs(UserRole.doctor);
    expect(
      (await request(app).get('/clinic/closures').set('Authorization', 'Bearer tok')).status,
    ).toBe(403);

    authAs(UserRole.platform_admin, clinicId);
    expect(
      (
        await request(app)
          .delete(`/clinic/closures/${closureId}`)
          .set('Authorization', 'Bearer tok')
      ).status,
    ).toBe(403);
  });

  it('lists, creates, validates, and deletes clinic/branch closures scoped to clinicId', async () => {
    authAs(UserRole.clinic_admin);

    const listRes = await request(app).get('/clinic/closures').set('Authorization', 'Bearer tok');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toEqual({ timeOffs: [closureResponse] });

    const createRes = await request(app)
      .post('/clinic/closures')
      .set('Authorization', 'Bearer tok')
      .send({
        startsOn: '2026-10-02',
        endsOn: '2026-10-02',
        branchId,
        reason: 'Public holiday',
      });
    expect(createRes.status).toBe(201);
    expect(mocks.createClinicClosure).toHaveBeenCalledWith(clinicId, userId, {
      startsOn: '2026-10-02',
      endsOn: '2026-10-02',
      branchId,
      reason: 'Public holiday',
    });

    mocks.deleteClinicClosure.mockRejectedValueOnce(new TimeOffNotFoundError());
    const missingRes = await request(app)
      .delete(`/clinic/closures/${closureId}`)
      .set('Authorization', 'Bearer tok');
    expect(missingRes.status).toBe(404);
    expect(missingRes.body).toEqual({ error: 'time_off_not_found' });
  });
});
