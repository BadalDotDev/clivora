import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import { signAccessToken } from '../services/jwt.service';
import { createDoctorVideoRouter } from './doctor-video.routes';
import { createPublicVideoRouter } from './public-video.routes';
import {
  ConsultationNotOpenError,
  VideoRecoveryInvalidError,
} from '../services/video-consultation.errors';
import { VideoConfigurationError } from '../services/video-token.provider';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
});
const clinicId = '11111111-1111-4111-8111-111111111111';
const userId = '22222222-2222-4222-8222-222222222222';
const apptId = '33333333-3333-4333-8333-333333333333';
const manageToken = 'a1b2c3d4'.repeat(8);

async function signDoctorToken() {
  return signAccessToken({ userId, role: 'doctor', clinicId, tokenVersion: 0 }, config.jwtSecret);
}

function makeTestApp() {
  const videoService = {
    getDoctorStatus: vi.fn(),
    joinAsDoctor: vi.fn(),
    endAsDoctor: vi.fn(),
    getPatientStatus: vi.fn(),
    joinAsPatient: vi.fn(),
  };
  const recoveryService = {
    requestRecoveryOtp: vi.fn().mockResolvedValue({ message: 'recovery_code_requested' }),
    verifyRecoveryOtp: vi.fn(),
  };
  const app = express();
  app.locals.authUserLookup = vi.fn().mockResolvedValue({
    id: userId,
    role: 'doctor',
    clinicId,
    isActive: true,
    tokenVersion: 0,
  });
  app.use(express.json());
  app.use('/doctor', createDoctorVideoRouter(config, videoService));
  app.use('/public/bookings/video', createPublicVideoRouter(videoService, recoveryService));
  return { app, videoService, recoveryService };
}

beforeEach(() => vi.clearAllMocks());

describe('video consultation routes', () => {
  it('requires authentication on doctor video routes and maps conflict/503 errors', async () => {
    const { app, videoService } = makeTestApp();
    const unauth = await request(app).get(`/doctor/appointments/${apptId}/video`);
    expect(unauth.status).toBe(401);

    const token = await signDoctorToken();
    videoService.joinAsDoctor.mockRejectedValueOnce(
      new ConsultationNotOpenError('2026-12-30T09:45:00.000Z'),
    );
    const early = await request(app)
      .post(`/doctor/appointments/${apptId}/video/join`)
      .set('Authorization', `Bearer ${token}`);
    expect(early.status).toBe(409);
    expect(early.body.error).toBe('consultation_not_open');

    videoService.joinAsDoctor.mockRejectedValueOnce(new VideoConfigurationError());
    const uncfg = await request(app)
      .post(`/doctor/appointments/${apptId}/video/join`)
      .set('Authorization', `Bearer ${token}`);
    expect(uncfg.status).toBe(503);
    expect(uncfg.body.error).toBe('video_unavailable');
  });

  it('validates public video requests and returns 202 for recovery request', async () => {
    const { app, recoveryService } = makeTestApp();
    const badStatus = await request(app)
      .post('/public/bookings/video/status')
      .send({ clinicSlug: 'sunrise-clinic', manageToken: 'short' });
    expect(badStatus.status).toBe(400);

    const reqOtp = await request(app).post('/public/bookings/video/recovery/request').send({
      clinicSlug: 'sunrise-clinic',
      bookingReference: 'a1b2c3d4',
      email: 'guest@example.com',
    });
    expect(reqOtp.status).toBe(202);
    expect(reqOtp.body).toEqual({ message: 'recovery_code_requested' });

    recoveryService.verifyRecoveryOtp.mockRejectedValueOnce(new VideoRecoveryInvalidError());
    const badOtp = await request(app).post('/public/bookings/video/recovery/verify').send({
      clinicSlug: 'sunrise-clinic',
      bookingReference: 'A1B2C3D4',
      email: 'guest@example.com',
      code: '123456',
    });
    expect(badOtp.status).toBe(400);
    expect(badOtp.body.error).toBe('invalid_recovery_code');

    const okBadExtra = await request(app)
      .post('/public/bookings/video/join')
      .send({ clinicSlug: 'sunrise-clinic', manageToken, clinicId });
    expect(okBadExtra.status).toBe(400);
  });
});
