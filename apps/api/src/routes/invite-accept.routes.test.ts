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

import { clinicId, createInviteTestApp, resetInviteRouteMocks } from './invite.routes.test-utils';

let app: ReturnType<typeof createInviteTestApp>;

beforeEach(() => {
  resetInviteRouteMocks(mocks);
  app = createInviteTestApp();
});

describe('POST /invites/accept', () => {
  const validBody = {
    token: 'a'.repeat(64),
    name: 'Dr. Example',
    password: 'SecurePassword123!',
    specialty: 'Cardiology',
  };

  it('accepts a valid invitation', async () => {
    const res = await request(app).post('/invites/accept').send(validBody);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      message: 'invitation_accepted',
    });

    expect(mocks.acceptDoctorInvite).toHaveBeenCalledWith(validBody);
  });

  it('does not require authentication', async () => {
    const res = await request(app).post('/invites/accept').send(validBody);

    expect(res.status).toBe(201);
    expect(mocks.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects invalid request data', async () => {
    const res = await request(app).post('/invites/accept').send({
      token: '',
      name: '',
      password: '',
      specialty: '',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.acceptDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects unexpected fields', async () => {
    const res = await request(app)
      .post('/invites/accept')
      .send({
        ...validBody,
        clinicId,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.acceptDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects invalid or expired invitations', async () => {
    mocks.acceptDoctorInvite.mockRejectedValue(
      new Error('This invitation is invalid or has expired.'),
    );

    const res = await request(app).post('/invites/accept').send(validBody);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'invalid_or_expired_invitation',
    });
  });

  it('rejects invitations when the email already belongs to an account', async () => {
    mocks.acceptDoctorInvite.mockRejectedValue(
      new Error('An account with this email already exists.'),
    );

    const res = await request(app).post('/invites/accept').send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'account_already_exists',
    });
  });

  it('rejects malformed invitation tokens without calling the service', async () => {
    const malformedTokens = [
      '',
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64),
      ` ${validBody.token}`,
      `${validBody.token}\n`,
    ];

    for (const token of malformedTokens) {
      const res = await request(app)
        .post('/invites/accept')
        .send({ ...validBody, token });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.acceptDoctorInvite).not.toHaveBeenCalled();
  });

  it('does not expose unexpected service errors', async () => {
    mocks.acceptDoctorInvite.mockRejectedValue(new Error('Database connection failed'));

    const res = await request(app).post('/invites/accept').send(validBody);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: 'internal_error',
    });
  });
});
