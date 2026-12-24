import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { AffectedAppointmentsConfirmationRequiredError } from '../services/time-off.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  resolveDoctorIdForUser: vi.fn(),
  listAssignedBranches: vi.fn(),
  listAvailability: vi.fn(),
  replaceAvailability: vi.fn(),
  getClinicTimezone: vi.fn(),
  listDoctorTimeOff: vi.fn(),
  createDoctorTimeOff: vi.fn(),
  deleteDoctorTimeOff: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({ verifyAccessToken: mocks.verifyAccessToken }));

import { createDoctorScheduleRouter } from './doctor-schedule.routes';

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
  reason: 'Leave',
  createdAt: '2026-12-24T10:00:00.000Z',
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/doctor',
    createDoctorScheduleRouter(
      config,
      {
        resolveDoctorIdForUser: mocks.resolveDoctorIdForUser,
        listAssignedBranches: mocks.listAssignedBranches,
        listAvailability: mocks.listAvailability,
        replaceAvailability: mocks.replaceAvailability,
      },
      {
        getClinicTimezone: mocks.getClinicTimezone,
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
  mocks.resolveDoctorIdForUser.mockResolvedValue(doctorId);
  mocks.listAssignedBranches.mockResolvedValue([
    { id: branchId, name: 'Main Branch', city: 'Bengaluru', isActive: true },
  ]);
  mocks.listAvailability.mockResolvedValue([ruleResponse]);
  mocks.replaceAvailability.mockResolvedValue([ruleResponse]);
  mocks.getClinicTimezone.mockResolvedValue('Asia/Kolkata');
  mocks.listDoctorTimeOff.mockResolvedValue([timeOffResponse]);
  mocks.createDoctorTimeOff.mockResolvedValue({
    timeOff: timeOffResponse,
    cancelledAppointmentCount: 0,
  });
  mocks.deleteDoctorTimeOff.mockResolvedValue(undefined);
  app = createTestApp();
});

describe('/doctor schedule routes', () => {
  it('enforces auth and doctor role strictly', async () => {
    expect((await request(app).get('/doctor/availability')).status).toBe(401);

    authAs(UserRole.clinic_admin);
    expect(
      (await request(app).get('/doctor/availability').set('Authorization', 'Bearer tok')).status,
    ).toBe(403);

    authAs(UserRole.doctor, null);
    expect(
      (await request(app).get('/doctor/time-off').set('Authorization', 'Bearer tok')).status,
    ).toBe(403);
  });

  it('resolves own doctorId from JWT for availability GET/PUT', async () => {
    authAs(UserRole.doctor);
    const getRes = await request(app)
      .get('/doctor/availability')
      .set('Authorization', 'Bearer tok');
    expect(getRes.status).toBe(200);
    expect(mocks.resolveDoctorIdForUser).toHaveBeenCalledWith(clinicId, userId);

    const putRes = await request(app)
      .put('/doctor/availability')
      .set('Authorization', 'Bearer tok')
      .send({ rules: [{ branchId, weekday: 1, startTime: '09:00', endTime: '12:00' }] });
    expect(putRes.status).toBe(200);
    expect(mocks.replaceAvailability).toHaveBeenCalledWith(clinicId, doctorId, userId, {
      rules: [{ branchId, weekday: 1, startTime: '09:00', endTime: '12:00' }],
    });
  });

  it('rejects client-supplied doctorId on time-off and returns 409 preview when confirmation is required', async () => {
    authAs(UserRole.doctor);
    const badRes = await request(app)
      .post('/doctor/time-off')
      .set('Authorization', 'Bearer tok')
      .send({ startsOn: '2026-06-15', endsOn: '2026-06-15', doctorId });
    expect(badRes.status).toBe(400);

    mocks.createDoctorTimeOff.mockRejectedValueOnce(
      new AffectedAppointmentsConfirmationRequiredError([
        {
          id: '880e8400-e29b-41d4-a716-446655440000',
          doctorId,
          branchId,
          startsAt: '2026-06-15T04:00:00.000Z',
          endsAt: '2026-06-15T04:30:00.000Z',
          status: 'confirmed',
          visitType: 'in_clinic',
        },
      ]),
    );
    const previewRes = await request(app)
      .post('/doctor/time-off')
      .set('Authorization', 'Bearer tok')
      .send({ startsOn: '2026-06-15', endsOn: '2026-06-15' });
    expect(previewRes.status).toBe(409);
    expect(previewRes.body.error).toBe('confirmation_required');
    expect(previewRes.body.affectedAppointments).toHaveLength(1);
  });

  it('deletes own time-off row with 204 and includes clinicTimezone on GET /time-off', async () => {
    authAs(UserRole.doctor);
    const listRes = await request(app).get('/doctor/time-off').set('Authorization', 'Bearer tok');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toEqual({ timeOffs: [timeOffResponse], clinicTimezone: 'Asia/Kolkata' });

    const res = await request(app)
      .delete(`/doctor/time-off/${timeOffId}`)
      .set('Authorization', 'Bearer tok');
    expect(res.status).toBe(204);
    expect(mocks.deleteDoctorTimeOff).toHaveBeenCalledWith(clinicId, doctorId, timeOffId, userId);
  });
});
