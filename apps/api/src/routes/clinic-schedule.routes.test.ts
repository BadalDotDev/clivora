import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { DoctorBranchNotAssignedError } from '../services/availability.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  listAvailability: vi.fn(),
  replaceAvailability: vi.fn(),
  listDoctorTimeOff: vi.fn(),
  createDoctorTimeOff: vi.fn(),
  deleteDoctorTimeOff: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({ verifyAccessToken: mocks.verifyAccessToken }));

import { createClinicScheduleRouter } from './clinic-schedule.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const userId = '550e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const ruleId = '440e8400-e29b-41d4-a716-446655440000';
const timeOffId = '770e8400-e29b-41d4-a716-446655440000';

const ruleResponse = {
  id: ruleId,
  doctorId,
  branchId,
  weekday: 1,
  startTime: '09:00',
  endTime: '12:00',
  createdAt: '2026-12-24T10:00:00.000Z',
};

const timeOffResponse = {
  id: timeOffId,
  doctorId,
  branchId: null,
  startsOn: '2026-06-15',
  endsOn: '2026-06-15',
  reason: 'Admin entered leave',
  createdAt: '2026-12-24T10:00:00.000Z',
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/clinic/doctors',
    createClinicScheduleRouter(
      config,
      {
        resolveDoctorIdForUser: vi.fn(),
        listAssignedBranches: vi.fn(),
        listAvailability: mocks.listAvailability,
        replaceAvailability: mocks.replaceAvailability,
      },
      {
        getClinicTimezone: vi.fn().mockResolvedValue('Asia/Kolkata'),
        listDoctorTimeOff: mocks.listDoctorTimeOff,
        listClinicClosures: vi.fn(),
        createDoctorTimeOff: mocks.createDoctorTimeOff,
        createClinicClosure: vi.fn(),
        deleteDoctorTimeOff: mocks.deleteDoctorTimeOff,
        deleteClinicClosure: vi.fn(),
      },
    ),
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
  mocks.listAvailability.mockResolvedValue([ruleResponse]);
  mocks.replaceAvailability.mockResolvedValue([ruleResponse]);
  mocks.listDoctorTimeOff.mockResolvedValue([timeOffResponse]);
  mocks.createDoctorTimeOff.mockResolvedValue({
    timeOff: timeOffResponse,
    cancelledAppointmentCount: 0,
  });
  mocks.deleteDoctorTimeOff.mockResolvedValue(undefined);
  app = createTestApp();
});

describe('/clinic/doctors/:id schedule routes', () => {
  it('blocks unauthenticated users, doctors, platform admins, and clinic admins without clinicId', async () => {
    expect((await request(app).get(`/clinic/doctors/${doctorId}/availability`)).status).toBe(401);

    authAs(UserRole.doctor);
    expect(
      (
        await request(app)
          .get(`/clinic/doctors/${doctorId}/availability`)
          .set('Authorization', 'Bearer tok')
      ).status,
    ).toBe(403);

    authAs(UserRole.platform_admin, clinicId);
    expect(
      (
        await request(app)
          .post(`/clinic/doctors/${doctorId}/time-off`)
          .set('Authorization', 'Bearer tok')
          .send({ startsOn: '2026-06-15', endsOn: '2026-06-15' })
      ).status,
    ).toBe(403);

    authAs(UserRole.clinic_admin, null);
    expect(
      (
        await request(app)
          .get(`/clinic/doctors/${doctorId}/time-off`)
          .set('Authorization', 'Bearer tok')
      ).status,
    ).toBe(403);
  });

  it('maps unassigned branch error to 409 and manages doctor time-off for authenticated clinic', async () => {
    authAs(UserRole.clinic_admin);
    mocks.replaceAvailability.mockRejectedValueOnce(new DoctorBranchNotAssignedError());

    const putRes = await request(app)
      .put(`/clinic/doctors/${doctorId}/availability`)
      .set('Authorization', 'Bearer tok')
      .send({ rules: [{ branchId, weekday: 1, startTime: '09:00', endTime: '12:00' }] });
    expect(putRes.status).toBe(409);
    expect(putRes.body).toEqual({ error: 'branch_not_assigned' });

    const postRes = await request(app)
      .post(`/clinic/doctors/${doctorId}/time-off`)
      .set('Authorization', 'Bearer tok')
      .send({ startsOn: '2026-06-15', endsOn: '2026-06-15', reason: 'Admin entered leave' });
    expect(postRes.status).toBe(201);
    expect(mocks.createDoctorTimeOff).toHaveBeenCalledWith(clinicId, doctorId, userId, {
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
      reason: 'Admin entered leave',
    });

    const delRes = await request(app)
      .delete(`/clinic/doctors/${doctorId}/time-off/${timeOffId}`)
      .set('Authorization', 'Bearer tok');
    expect(delRes.status).toBe(204);
  });
});
