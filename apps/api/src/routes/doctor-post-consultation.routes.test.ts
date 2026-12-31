import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import { AppointmentNotFoundError } from '../services/clinic-appointments.helpers';
import { signAccessToken } from '../services/jwt.service';
import type { createPostConsultationService } from '../services/post-consultation.service';
import { createDoctorPostConsultationRouter } from './doctor-post-consultation.routes';

const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const userId = '990e8400-e29b-41d4-a716-446655440000';
const apptId = '770e8400-e29b-41d4-a716-446655440000';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const doctorToken = () => signAccessToken({ userId, role: 'doctor', clinicId }, config.jwtSecret);
const adminToken = () =>
  signAccessToken({ userId, role: 'clinic_admin', clinicId }, config.jwtSecret);

const mocks = {
  getDoctorPostConsultation: vi.fn(),
  upsertConsultationNote: vi.fn(),
  upsertPrescription: vi.fn(),
  publishPrescription: vi.fn(),
  getDoctorPrescriptionPdf: vi.fn(),
};

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/doctor',
    createDoctorPostConsultationRouter(
      config,
      mocks as unknown as ReturnType<typeof createPostConsultationService>,
    ),
  );
  const onError: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(onError);
  return app;
}

let app: ReturnType<typeof makeApp>;

beforeEach(() => {
  vi.clearAllMocks();
  app = makeApp();
});

describe('doctor post-consultation routes', () => {
  it('rejects unauthenticated and non-doctor access', async () => {
    const unauth = await request(app).get(`/doctor/appointments/${apptId}/post-consultation`);
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .get(`/doctor/appointments/${apptId}/post-consultation`)
      .set('Authorization', `Bearer ${await adminToken()}`);
    expect(forbidden.status).toBe(403);
  });

  it('returns 404 for cross-doctor access and sets Cache-Control: no-store', async () => {
    mocks.getDoctorPostConsultation.mockRejectedValueOnce(new AppointmentNotFoundError());
    const res = await request(app)
      .get(`/doctor/appointments/${apptId}/post-consultation`)
      .set('Authorization', `Bearer ${await doctorToken()}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'appointment_not_found' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('rate limits doctor PDF downloads at 60 requests per window', async () => {
    const pdf = Buffer.from('%PDF-1.3 test');
    mocks.getDoctorPrescriptionPdf.mockResolvedValue({ bookingReference: '770E8400', buffer: pdf });
    const auth = `Bearer ${await doctorToken()}`;

    for (let i = 0; i < 60; i += 1) {
      const ok = await request(app)
        .get(`/doctor/appointments/${apptId}/prescription/pdf`)
        .set('Authorization', auth);
      expect(ok.status).toBe(200);
      expect(ok.headers['content-length']).toBe(String(pdf.length));
      expect(ok.headers['cache-control']).toBe('no-store');
    }

    const limited = await request(app)
      .get(`/doctor/appointments/${apptId}/prescription/pdf`)
      .set('Authorization', auth);
    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe('too_many_requests');
  });
});
