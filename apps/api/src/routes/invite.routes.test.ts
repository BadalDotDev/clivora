import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  createInviteService: vi.fn(),
  createDoctorInvite: vi.fn(),
  createClinicAdminInvite: vi.fn(),
  acceptDoctorInvite: vi.fn(),
  acceptClinicAdminInvite: vi.fn(),
}));

vi.mock('../lib/prisma', () => ({
  prisma: {},
}));

vi.mock('../services/jwt.service', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

vi.mock('../services/invite.service', () => ({
  createInviteService: mocks.createInviteService,
}));

import { ClinicNotFoundError } from '../services/clinic.service';
import { createInviteRouter } from './invite.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';

const emailService = {
  sendEmail: vi.fn(),
};

function createTestApp() {
  const app = express();

  app.use(express.json());
  app.use('/invites', createInviteRouter(config, emailService));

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

  mocks.createDoctorInvite.mockResolvedValue(undefined);
  mocks.createClinicAdminInvite.mockResolvedValue(undefined);
  mocks.acceptDoctorInvite.mockResolvedValue(undefined);
  mocks.acceptClinicAdminInvite.mockResolvedValue(undefined);

  mocks.createInviteService.mockReturnValue({
    createDoctorInvite: mocks.createDoctorInvite,
    createClinicAdminInvite: mocks.createClinicAdminInvite,
    acceptDoctorInvite: mocks.acceptDoctorInvite,
    acceptClinicAdminInvite: mocks.acceptClinicAdminInvite,
  });

  app = createTestApp();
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
    authenticateAs(UserRole.doctor);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects platform administrators', async () => {
    authenticateAs(UserRole.platform_admin);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('creates an invitation using the authenticated clinic ID', async () => {
    authenticateAs(UserRole.clinic_admin);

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
    authenticateAs(UserRole.clinic_admin);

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
    authenticateAs(UserRole.clinic_admin, null);

    const res = await request(app)
      .post('/invites/doctors')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createDoctorInvite).not.toHaveBeenCalled();
  });

  it('rejects invalid request data', async () => {
    authenticateAs(UserRole.clinic_admin);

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
    authenticateAs(UserRole.clinic_admin);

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
    authenticateAs(UserRole.clinic_admin);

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
    authenticateAs(UserRole.clinic_admin);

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

  it('allows ten acceptance requests and blocks the eleventh using CF-Connecting-IP', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/invites/accept')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send(validBody);

      expect(res.status).toBe(201);
    }

    const blockedResponse = await request(app)
      .post('/invites/accept')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send(validBody);

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');
    expect(mocks.acceptDoctorInvite).toHaveBeenCalledTimes(10);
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
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('rejects doctors from inviting clinic administrators', async () => {
    authenticateAs(UserRole.doctor, clinicId);

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(mocks.createClinicAdminInvite).not.toHaveBeenCalled();
  });

  it('allows platform_admin to invite a clinic administrator to the selected clinic', async () => {
    authenticateAs(UserRole.platform_admin, null);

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
    authenticateAs(UserRole.platform_admin, null);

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
    authenticateAs(UserRole.platform_admin, null);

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
    authenticateAs(UserRole.platform_admin, null);
    mocks.createClinicAdminInvite.mockRejectedValue(new ClinicNotFoundError());

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'clinic_not_found' });
  });

  it('returns 409 when the email already belongs to an account', async () => {
    authenticateAs(UserRole.platform_admin, null);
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
    authenticateAs(UserRole.platform_admin, null);
    mocks.createClinicAdminInvite.mockRejectedValue({ code: 'P2002' });

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'invitation_already_exists' });
  });

  it('does not expose unexpected service errors', async () => {
    authenticateAs(UserRole.platform_admin, null);
    mocks.createClinicAdminInvite.mockRejectedValue(new Error('Database connection failed'));

    const res = await request(app)
      .post('/invites/clinic-admins')
      .set('Authorization', 'Bearer valid-token')
      .send(validBody);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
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

  it('shares the acceptance rate limit across doctor and clinic-admin accept endpoints', async () => {
    const doctorAcceptBody = {
      token: 'a'.repeat(64),
      name: 'Dr. Example',
      password: 'SecurePassword123!',
      specialty: 'Cardiology',
    };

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
        .send(validBody);

      expect(res.status).toBe(201);
    }

    const blockedResponse = await request(app)
      .post('/invites/clinic-admins/accept')
      .set('CF-Connecting-IP', '49.34.238.99')
      .send(validBody);

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');
    expect(mocks.acceptDoctorInvite).toHaveBeenCalledTimes(5);
    expect(mocks.acceptClinicAdminInvite).toHaveBeenCalledTimes(5);
  });

  it('does not expose unexpected service errors', async () => {
    mocks.acceptClinicAdminInvite.mockRejectedValue(new Error('Database connection failed'));

    const res = await request(app).post('/invites/clinic-admins/accept').send(validBody);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
