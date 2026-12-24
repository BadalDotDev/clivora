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

describe('POST /invites/doctors', () => {
  const validBody = {
    email: 'doctor@example.com',
  };

  it('rejects requests without an access token', async () => {
    const res = await request(app).post('/invites/doctors').send(validBody);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects users who are not clinic administrators', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.doctor);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects platform administrators', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('creates an invitation using the authenticated clinic ID', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send({
        email: 'Doctor@Example.com',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      message: 'invitation_sent',
    });

    expect(mocks.createDoctorInvite).toHaveBeenCalledWith(clinicId, 'doctor@example.com');
  });

  it('rejects a clinic ID supplied in the request body', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send({
        email: 'doctor@example.com',
        clinicId: otherClinicId,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects clinic administrators without a clinic ID', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin, null);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects invalid request data', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send({
        email: 'not-an-email',
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects invitations when the email already belongs to an account', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin);

    mocks.createDoctorInvite.mockRejectedValue(
      new Error('An account with this email already exists.'),
    );

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'account_already_exists',
    });
  });

  it('returns a conflict when an active invitation already exists', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin);

    mocks.createDoctorInvite.mockRejectedValue({
      code: 'P2002',
    });

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'invitation_already_exists',
    });
  });

  it('does not expose unexpected service errors', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin);

    mocks.createDoctorInvite.mockRejectedValue(new Error('Database connection failed'));

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: 'internal_error',
    });
  });
});
