import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  createInviteTestApp,
  otherClinicId,
  resetInviteRouteMocks,
} from './invite.routes.test-utils';

let app: ReturnType<typeof createInviteTestApp>;

beforeEach(() => {
  resetInviteRouteMocks(mocks);
  app = createInviteTestApp();
});

describe('POST /invites/clinic-admins/accept', () => {
  const validBody = {
    token: 'b'.repeat(64),
    name: 'Clinic Admin',
    password: 'SecurePassword123!',
  };

  it('accepts a valid clinic_admin invitation without authentication', async () => {
    const res = await request(app).post('/invites/clinic-admins/accept').send(validBody);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ message: 'invitation_accepted' });
    expect(mocks.acceptClinicAdminInvite).toHaveBeenCalledWith(validBody);
    expect(mocks.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects doctor-specific and role/clinic override fields', async () => {
    const invalidBodies = [
      { ...validBody, specialty: 'Cardiology' },
      { ...validBody, clinicId: otherClinicId },
      { ...validBody, role: 'platform_admin' },
    ];

    for (const body of invalidBodies) {
      const res = await request(app).post('/invites/clinic-admins/accept').send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.acceptClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('rejects malformed tokens without calling the service', async () => {
    const malformedTokens = ['', 'b'.repeat(63), 'B'.repeat(64), ` ${validBody.token}`];

    for (const token of malformedTokens) {
      const res = await request(app)
        .post('/invites/clinic-admins/accept')
        .send({ ...validBody, token });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.acceptClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid, expired, revoked, used, or wrong-role invitations', async () => {
    mocks.acceptClinicAdminInvite.mockRejectedValue(
      new Error('This invitation is invalid or has expired.'),
    );

    const res = await request(app).post('/invites/clinic-admins/accept').send(validBody);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_or_expired_invitation' });
  });

  it('returns 409 when the email already belongs to an account', async () => {
    mocks.acceptClinicAdminInvite.mockRejectedValue(
      new Error('An account with this email already exists.'),
    );

    const res = await request(app).post('/invites/clinic-admins/accept').send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'account_already_exists' });
  });

  it('does not expose unexpected service errors', async () => {
    mocks.acceptClinicAdminInvite.mockRejectedValue(new Error('Database connection failed'));

    const res = await request(app).post('/invites/clinic-admins/accept').send(validBody);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
