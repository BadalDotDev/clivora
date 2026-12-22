import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { ClinicNotFoundError, ClinicSlugConflictError } from '../services/clinic.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  createClinic: vi.fn(),
  listClinics: vi.fn(),
  updateClinic: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

import { createPlatformClinicRouter } from './platform-clinic.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const clinicResponse = {
  id: clinicId,
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic' as const,
  isDemo: false,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-22T10:00:00.000Z',
};

const clinicService = {
  createClinic: mocks.createClinic,
  listClinics: mocks.listClinics,
  updateClinic: mocks.updateClinic,
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/platform/clinics', createPlatformClinicRouter(config, clinicService));

  const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);
  return app;
}

function authenticateAs(role: UserRole, authenticatedClinicId: string | null = null) {
  mocks.verifyAccessToken.mockResolvedValue({
    userId: '550e8400-e29b-41d4-a716-446655440000',
    role,
    clinicId: authenticatedClinicId,
  });
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createClinic.mockResolvedValue(clinicResponse);
  mocks.listClinics.mockResolvedValue([clinicResponse]);
  mocks.updateClinic.mockResolvedValue(clinicResponse);
  app = createTestApp();
});

describe('platform clinic authorization', () => {
  it.each([
    {
      method: 'post' as const,
      path: '/platform/clinics',
      body: { name: 'Sunrise', slug: 'sunrise' },
    },
    { method: 'get' as const, path: '/platform/clinics' },
    { method: 'patch' as const, path: `/platform/clinics/${clinicId}`, body: { name: 'Updated' } },
  ])('rejects unauthenticated $method $path requests with 401', async ({ method, path, body }) => {
    const req = request(app)[method](path);
    const res = body ? await req.send(body) : await req;

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.createClinic).not.toHaveBeenCalled();
    expect(mocks.listClinics).not.toHaveBeenCalled();
    expect(mocks.updateClinic).not.toHaveBeenCalled();
  });

  it.each([UserRole.clinic_admin, UserRole.doctor])(
    'rejects %s from all platform clinic endpoints with 403',
    async (role) => {
      authenticateAs(role, clinicId);

      const postRes = await request(app)
        .post('/platform/clinics')
        .set('Authorization', 'Bearer valid-token')
        .send({ name: 'Sunrise', slug: 'sunrise' });
      const getRes = await request(app)
        .get('/platform/clinics')
        .set('Authorization', 'Bearer valid-token');
      const patchRes = await request(app)
        .patch(`/platform/clinics/${clinicId}`)
        .set('Authorization', 'Bearer valid-token')
        .send({ name: 'Updated' });

      expect(postRes.status).toBe(403);
      expect(postRes.body).toEqual({ error: 'forbidden' });
      expect(getRes.status).toBe(403);
      expect(getRes.body).toEqual({ error: 'forbidden' });
      expect(patchRes.status).toBe(403);
      expect(patchRes.body).toEqual({ error: 'forbidden' });
      expect(mocks.createClinic).not.toHaveBeenCalled();
      expect(mocks.listClinics).not.toHaveBeenCalled();
      expect(mocks.updateClinic).not.toHaveBeenCalled();
    },
  );
});

describe('POST /platform/clinics', () => {
  it('creates a clinic with normalized input for platform_admin', async () => {
    authenticateAs(UserRole.platform_admin);

    const res = await request(app)
      .post('/platform/clinics')
      .set('Authorization', 'Bearer valid-token')
      .send({
        name: '  Sunrise Health Clinic  ',
        slug: '  Sunrise-Health  ',
        timezone: 'Asia/Kolkata',
        cancellationHours: 24,
        minNoticeHours: 2,
        paymentMode: 'pay_at_clinic',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ clinic: clinicResponse });
    expect(mocks.createClinic).toHaveBeenCalledWith({
      name: 'Sunrise Health Clinic',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      minNoticeHours: 2,
      paymentMode: 'pay_at_clinic',
    });
  });

  it('rejects invalid payloads and unexpected fields with 400', async () => {
    authenticateAs(UserRole.platform_admin);

    const invalidBodies = [
      { name: 'A', slug: 'sunrise-health' },
      { name: 'Sunrise', slug: 'bad slug' },
      { name: 'Sunrise', slug: 'sunrise-health', timezone: 'Invalid/Zone' },
      { name: 'Sunrise', slug: 'sunrise-health', cancellationHours: -1 },
      { name: 'Sunrise', slug: 'sunrise-health', paymentMode: 'invalid_mode' },
      { name: 'Sunrise', slug: 'sunrise-health', clinicId },
      { name: 'Sunrise', slug: 'sunrise-health', isDemo: true },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .post('/platform/clinics')
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.createClinic).not.toHaveBeenCalled();
  });

  it('returns 409 when the clinic slug already exists', async () => {
    authenticateAs(UserRole.platform_admin);
    mocks.createClinic.mockRejectedValue(new ClinicSlugConflictError());

    const res = await request(app)
      .post('/platform/clinics')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Sunrise Health Clinic', slug: 'sunrise-health' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'clinic_slug_already_exists' });
  });

  it('does not expose unexpected database errors', async () => {
    authenticateAs(UserRole.platform_admin);
    mocks.createClinic.mockRejectedValue(new Error('Sensitive DB error details'));

    const res = await request(app)
      .post('/platform/clinics')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Sunrise Health Clinic', slug: 'sunrise-health' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('GET /platform/clinics', () => {
  it('lists clinics for platform_admin', async () => {
    authenticateAs(UserRole.platform_admin);

    const res = await request(app)
      .get('/platform/clinics')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ clinics: [clinicResponse] });
    expect(mocks.listClinics).toHaveBeenCalledTimes(1);
  });

  it('returns an empty list when no clinics exist', async () => {
    authenticateAs(UserRole.platform_admin);
    mocks.listClinics.mockResolvedValue([]);

    const res = await request(app)
      .get('/platform/clinics')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ clinics: [] });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.platform_admin);
    mocks.listClinics.mockRejectedValue(new Error('DB timeout'));

    const res = await request(app)
      .get('/platform/clinics')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('PATCH /platform/clinics/:id', () => {
  it('updates clinic settings for platform_admin', async () => {
    authenticateAs(UserRole.platform_admin);

    const res = await request(app)
      .patch(`/platform/clinics/${clinicId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({
        name: 'Updated Clinic',
        cancellationHours: 12,
        minNoticeHours: 4,
        paymentMode: 'online_test',
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ clinic: clinicResponse });
    expect(mocks.updateClinic).toHaveBeenCalledWith(clinicId, {
      name: 'Updated Clinic',
      cancellationHours: 12,
      minNoticeHours: 4,
      paymentMode: 'online_test',
    });
  });

  it('rejects invalid clinic IDs without calling the service', async () => {
    authenticateAs(UserRole.platform_admin);

    const res = await request(app)
      .patch('/platform/clinics/not-a-uuid')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated Clinic' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.updateClinic).not.toHaveBeenCalled();
  });

  it('returns the form-level message when PATCH body is empty', async () => {
    authenticateAs(UserRole.platform_admin);

    const res = await request(app)
      .patch(`/platform/clinics/${clinicId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'validation_error',
      details: {
        _form: ['At least one field must be provided.'],
      },
    });
    expect(mocks.updateClinic).not.toHaveBeenCalled();
  });

  it('rejects empty bodies and unexpected fields without calling the service', async () => {
    authenticateAs(UserRole.platform_admin);

    for (const body of [{}, { isDemo: true }, { id: clinicId }]) {
      const res = await request(app)
        .patch(`/platform/clinics/${clinicId}`)
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.updateClinic).not.toHaveBeenCalled();
  });

  it('returns 404 when the clinic does not exist', async () => {
    authenticateAs(UserRole.platform_admin);
    mocks.updateClinic.mockRejectedValue(new ClinicNotFoundError());

    const res = await request(app)
      .patch(`/platform/clinics/${clinicId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated Clinic' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'clinic_not_found' });
  });

  it('returns 409 when updating to an existing slug', async () => {
    authenticateAs(UserRole.platform_admin);
    mocks.updateClinic.mockRejectedValue(new ClinicSlugConflictError());

    const res = await request(app)
      .patch(`/platform/clinics/${clinicId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ slug: 'existing-slug' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'clinic_slug_already_exists' });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.platform_admin);
    mocks.updateClinic.mockRejectedValue(new Error('DB write error'));

    const res = await request(app)
      .patch(`/platform/clinics/${clinicId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated Clinic' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
