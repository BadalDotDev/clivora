import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  createInviteService: vi.fn(),
  createDoctorInvite: vi.fn(),
  createClinicAdminInvite: vi.fn(),
  acceptDoctorInvite: vi.fn(),
  acceptClinicAdminInvite: vi.fn(),
}));

vi.mock('../lib/prisma', () => ({ prisma: {} }));
vi.mock('../services/jwt.service', () => ({ verifyAccessToken: mocks.verifyAccessToken }));
vi.mock('../services/invite.service', () => ({ createInviteService: mocks.createInviteService }));

import {
  authenticateAs,
  clinicId,
  createInviteTestApp,
  otherClinicId,
  resetInviteRouteMocks,
} from './invite.routes.test-utils';

let app: ReturnType<typeof createInviteTestApp>;

beforeEach(() => {
  resetInviteRouteMocks(mocks);
  app = createInviteTestApp();
});

describe('invite creation rate limits', () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';

  it('shares the 15-request creation limit per userId across endpoints regardless of CF-Connecting-IP', async () => {
    for (let i = 0; i < 8; i++) {
      authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin, clinicId, userA);
      const res = await request(app)
        .post('/invites/doctors')
        .set('Authorization', 'Bearer valid-token')
        .set('CF-Connecting-IP', `203.0.113.${i + 1}`)
        .send({ email: `doctor-${i}@example.com` });

      expect(res.status).toBe(201);
    }

    for (let i = 0; i < 7; i++) {
      authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null, userA);
      const res = await request(app)
        .post('/invites/clinic-admins')
        .set('Authorization', 'Bearer valid-token')
        .set('CF-Connecting-IP', `198.51.100.${i + 1}`)
        .send({ clinicId: otherClinicId, email: `admin-${i}@example.com` });

      expect(res.status).toBe(201);
    }

    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin, clinicId, userA);
    const blockedDoctor = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .set('CF-Connecting-IP', '192.0.2.50')
      .send({ email: 'doctor-blocked@example.com' });

    expect(blockedDoctor.status).toBe(429);
    expect(blockedDoctor.body.error).toBe('too_many_requests');

    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null, userA);
    const blockedAdmin = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .set('CF-Connecting-IP', '192.0.2.51')
      .send({ clinicId: otherClinicId, email: 'admin-blocked@example.com' });

    expect(blockedAdmin.status).toBe(429);
    expect(blockedAdmin.body.error).toBe('too_many_requests');

    // A different authenticated user sharing the same IP gets an independent bucket.
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin, clinicId, userB);
    const allowedOtherUser = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .set('CF-Connecting-IP', '192.0.2.50')
      .send({ email: 'doctor-user-b@example.com' });

    expect(allowedOtherUser.status).toBe(201);
    expect(mocks.createDoctorInvite).toHaveBeenCalledTimes(9);
    expect(mocks.createClinicAdminInvite).toHaveBeenCalledTimes(7);
  });

  it('rejects requests missing an authenticated userId before reaching the rate limiter', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin, clinicId, '');
    const doctorRes = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send({ email: 'doctor@example.com' });

    expect(doctorRes.status).toBe(401);
    expect(doctorRes.body).toEqual({ error: 'unauthorized' });

    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null, '');
    const adminRes = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send({ clinicId: otherClinicId, email: 'admin@example.com' });

    expect(adminRes.status).toBe(401);
    expect(adminRes.body).toEqual({ error: 'unauthorized' });
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });
});

describe('invite acceptance rate limits', () => {
  const doctorAcceptBody = {
    token: 'a'.repeat(64),
    name: 'Dr. Example',
    password: 'SecurePassword123!',
    specialty: 'Cardiology',
  };

  const clinicAdminAcceptBody = {
    token: 'b'.repeat(64),
    name: 'Clinic Admin',
    password: 'SecurePassword123!',
  };

  it('allows ten acceptance requests and blocks the eleventh using CF-Connecting-IP', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/invites/accept')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send(doctorAcceptBody);

      expect(res.status).toBe(201);
    }

    const blockedResponse = await request(app)
      .post('/invites/accept')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send(doctorAcceptBody);

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');
    expect(mocks.acceptDoctorInvite).toHaveBeenCalledTimes(10);
  });

  it('shares the acceptance rate limit across doctor and clinic-admin accept endpoints', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/invites/accept')
        .set('CF-Connecting-IP', '49.34.238.99')
        .send(doctorAcceptBody);

      expect(res.status).toBe(201);
    }

    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/invites/clinic-admins/accept')
        .set('CF-Connecting-IP', '49.34.238.99')
        .send(clinicAdminAcceptBody);

      expect(res.status).toBe(201);
    }

    const blockedResponse = await request(app)
      .post('/invites/clinic-admins/accept')
      .set('CF-Connecting-IP', '49.34.238.99')
      .send(clinicAdminAcceptBody);

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');
    expect(mocks.acceptDoctorInvite).toHaveBeenCalledTimes(5);
    expect(mocks.acceptClinicAdminInvite).toHaveBeenCalledTimes(5);
  });
});
