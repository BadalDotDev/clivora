import { doctorSchema } from '@clivora/shared';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { DoctorNotFoundError } from '../services/doctor.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  listDoctors: vi.fn(),
  updateDoctor: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

import { createClinicDoctorRouter } from './clinic-doctor.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const doctorId = 'cc0e8400-e29b-41d4-a716-446655440000';

const doctorResponse = {
  id: doctorId,
  specialty: 'Cardiology',
  bio: 'Synthetic demo profile.',
  photoUrl: 'https://example.com/doctor.jpg',
  yearsExperience: 8,
  languages: ['English', 'Hindi'],
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
  user: {
    name: 'Dr. Demo',
    email: 'doctor@clivora.test',
  },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const doctorService = {
  listDoctors: mocks.listDoctors,
  updateDoctor: mocks.updateDoctor,
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/clinic/doctors', createClinicDoctorRouter(config, doctorService));

  const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);
  return app;
}

function authenticateAs(role: UserRole, authenticatedClinicId: string | null = clinicId) {
  mocks.verifyAccessToken.mockResolvedValue({
    userId: '550e8400-e29b-41d4-a716-446655440000',
    role,
    clinicId: authenticatedClinicId,
  });
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listDoctors.mockResolvedValue([doctorResponse]);
  mocks.updateDoctor.mockResolvedValue(doctorResponse);
  app = createTestApp();
});

describe('clinic doctor authorization', () => {
  it.each([
    { method: 'get' as const, path: '/clinic/doctors' },
    {
      method: 'patch' as const,
      path: `/clinic/doctors/${doctorId}`,
      body: { specialty: 'Dermatology' },
    },
  ])('rejects unauthenticated $method $path requests with 401', async ({ method, path, body }) => {
    const req = request(app)[method](path);
    const res = body ? await req.send(body) : await req;

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.listDoctors).not.toHaveBeenCalled();
    expect(mocks.updateDoctor).not.toHaveBeenCalled();
  });

  it.each([
    { role: UserRole.doctor, authClinicId: clinicId },
    { role: UserRole.platform_admin, authClinicId: clinicId },
    { role: UserRole.clinic_admin, authClinicId: null },
  ])(
    'rejects $role (clinicId: $authClinicId) from all clinic doctor endpoints with 403',
    async ({ role, authClinicId }) => {
      authenticateAs(role, authClinicId);

      const getRes = await request(app)
        .get('/clinic/doctors')
        .set('Authorization', 'Bearer valid-token');
      const patchRes = await request(app)
        .patch(`/clinic/doctors/${doctorId}`)
        .set('Authorization', 'Bearer valid-token')
        .send({ specialty: 'Dermatology' });

      expect(getRes.status).toBe(403);
      expect(getRes.body).toEqual({ error: 'forbidden' });
      expect(patchRes.status).toBe(403);
      expect(patchRes.body).toEqual({ error: 'forbidden' });
      expect(mocks.listDoctors).not.toHaveBeenCalled();
      expect(mocks.updateDoctor).not.toHaveBeenCalled();
    },
  );
});

describe('GET /clinic/doctors', () => {
  it('lists doctors for the authenticated clinic and ignores query clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .get(`/clinic/doctors?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ doctors: [doctorResponse] });
    expect(mocks.listDoctors).toHaveBeenCalledWith(clinicId);
    const doctor = res.body.doctors[0];
    expect(doctor.clinicId).toBeUndefined();
    expect(doctor.userId).toBeUndefined();
    expect(doctor.passwordHash).toBeUndefined();
    expect(doctor.tokenVersion).toBeUndefined();
    expect(doctorSchema.safeParse(doctor).success).toBe(true);
  });

  it('returns an empty list when no doctors exist', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listDoctors.mockResolvedValue([]);

    const res = await request(app)
      .get('/clinic/doctors')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ doctors: [] });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listDoctors.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .get('/clinic/doctors')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('PATCH /clinic/doctors/:id', () => {
  it('updates a doctor profile including nullable fields and isActive', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    const updatedDoctor = {
      ...doctorResponse,
      specialty: 'Dermatology',
      bio: null,
      photoUrl: null,
      isActive: false,
    };
    mocks.updateDoctor.mockResolvedValue(updatedDoctor);

    const res = await request(app)
      .patch(`/clinic/doctors/${doctorId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({
        specialty: '  Dermatology  ',
        bio: null,
        photoUrl: null,
        isActive: false,
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ doctor: updatedDoctor });
    expect(mocks.updateDoctor).toHaveBeenCalledWith(clinicId, doctorId, {
      specialty: 'Dermatology',
      bio: null,
      photoUrl: null,
      isActive: false,
    });
    expect(res.body.doctor.clinicId).toBeUndefined();
    expect(res.body.doctor.userId).toBeUndefined();
    expect(doctorSchema.safeParse(res.body.doctor).success).toBe(true);
  });

  it('rejects invalid doctor IDs without calling the service', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .patch('/clinic/doctors/not-a-uuid')
      .set('Authorization', 'Bearer valid-token')
      .send({ specialty: 'ENT' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.updateDoctor).not.toHaveBeenCalled();
  });

  it('rejects empty PATCH bodies with _form validation details', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .patch(`/clinic/doctors/${doctorId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'validation_error',
      details: {
        _form: ['At least one field must be provided.'],
      },
    });
    expect(mocks.updateDoctor).not.toHaveBeenCalled();
  });

  it('rejects invalid values, clinicId, userId, role, and unknown fields', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const invalidBodies = [
      { photoUrl: 'javascript:alert(1)' },
      { yearsExperience: -1 },
      { slotMinutes: 0 },
      { bufferMinutes: 121 },
      { languages: ['English', 'english'] },
      { clinicId: otherClinicId },
      { userId: doctorId },
      { role: 'clinic_admin' },
      { extra: true },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .patch(`/clinic/doctors/${doctorId}`)
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.updateDoctor).not.toHaveBeenCalled();
  });

  it('returns 404 when the doctor is missing or belongs to another clinic', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateDoctor.mockRejectedValue(new DoctorNotFoundError());

    const res = await request(app)
      .patch(`/clinic/doctors/${doctorId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ specialty: 'ENT' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'doctor_not_found' });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateDoctor.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .patch(`/clinic/doctors/${doctorId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ specialty: 'ENT' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
