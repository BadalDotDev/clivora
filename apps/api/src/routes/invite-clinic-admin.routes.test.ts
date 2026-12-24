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

import { ClinicNotFoundError } from '../services/clinic.service';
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

describe('POST /invites/clinic-admins', () => {
  const validBody = {
    clinicId: otherClinicId,
    email: 'admin@example.com',
  };

  it('rejects requests without an access token', async () => {
    const res = await request(app).post('/invites/clinic-admins').send(validBody);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('rejects clinic administrators from inviting another clinic administrator', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('rejects doctors from inviting clinic administrators', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.doctor, clinicId);

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('allows platform_admin to invite a clinic administrator to the selected clinic', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null);

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send({
        clinicId: otherClinicId,
        email: '  Admin@Example.com  ',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ message: 'invitation_sent' });
    expect(mocks.createClinicAdminInvite).toHaveBeenCalledWith(otherClinicId, 'admin@example.com');
  });

  it('rejects invalid clinic IDs and emails', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null);

    const invalidBodies = [
      { clinicId: 'not-a-uuid', email: 'admin@example.com' },
      { clinicId: otherClinicId, email: 'not-an-email' },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .post('/invites/clinic-admins')
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('rejects an unexpected role field even when clinicId and email are valid', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null);

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send({
        ...validBody,
        role: 'platform_admin',
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('returns 404 when the selected clinic does not exist', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null);
    mocks.createClinicAdminInvite.mockRejectedValue(new ClinicNotFoundError());

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'clinic_not_found' });
  });

  it('returns 409 when the email already belongs to an account', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null);
    mocks.createClinicAdminInvite.mockRejectedValue(
      new Error('An account with this email already exists.'),
    );

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'account_already_exists' });
  });

  it('returns 409 when an active invitation already exists', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null);
    mocks.createClinicAdminInvite.mockRejectedValue({ code: 'P2002' });

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'invitation_already_exists' });
  });

  it('does not expose unexpected service errors', async () => {
    authenticateAs(mocks.verifyAccessToken, UserRole.platform_admin, null);
    mocks.createClinicAdminInvite.mockRejectedValue(new Error('Database connection failed'));

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
