import { serviceSchema } from '@clivora/shared';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { ServiceNotFoundError, ServiceVisitTypeConflictError } from '../services/service.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  listServices: vi.fn(),
  createService: vi.fn(),
  updateService: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

import { createClinicServiceRouter } from './clinic-service.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';

const serviceResponse = {
  id: serviceId,
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'] as const,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const serviceService = {
  listServices: mocks.listServices,
  createService: mocks.createService,
  updateService: mocks.updateService,
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/clinic/services', createClinicServiceRouter(config, serviceService));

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
  mocks.listServices.mockResolvedValue([serviceResponse]);
  mocks.createService.mockResolvedValue(serviceResponse);
  mocks.updateService.mockResolvedValue(serviceResponse);
  app = createTestApp();
});

describe('clinic service authorization', () => {
  it.each([
    { method: 'get' as const, path: '/clinic/services' },
    {
      method: 'post' as const,
      path: '/clinic/services',
      body: { name: 'Consult', allowedVisitTypes: ['in_clinic'] },
    },
    {
      method: 'patch' as const,
      path: `/clinic/services/${serviceId}`,
      body: { name: 'Updated' },
    },
  ])('rejects unauthenticated $method $path requests with 401', async ({ method, path, body }) => {
    const req = request(app)[method](path);
    const res = body ? await req.send(body) : await req;

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.listServices).not.toHaveBeenCalled();
    expect(mocks.createService).not.toHaveBeenCalled();
    expect(mocks.updateService).not.toHaveBeenCalled();
  });

  it.each([
    { role: UserRole.doctor, authClinicId: clinicId },
    { role: UserRole.platform_admin, authClinicId: clinicId },
    { role: UserRole.clinic_admin, authClinicId: null },
  ])(
    'rejects $role (clinicId: $authClinicId) from all clinic service endpoints with 403',
    async ({ role, authClinicId }) => {
      authenticateAs(role, authClinicId);

      const getRes = await request(app)
        .get('/clinic/services')
        .set('Authorization', 'Bearer valid-token');
      const postRes = await request(app)
        .post('/clinic/services')
        .set('Authorization', 'Bearer valid-token')
        .send({ name: 'Consult', allowedVisitTypes: ['in_clinic'] });
      const patchRes = await request(app)
        .patch(`/clinic/services/${serviceId}`)
        .set('Authorization', 'Bearer valid-token')
        .send({ name: 'Updated' });

      expect(getRes.status).toBe(403);
      expect(getRes.body).toEqual({ error: 'forbidden' });
      expect(postRes.status).toBe(403);
      expect(postRes.body).toEqual({ error: 'forbidden' });
      expect(patchRes.status).toBe(403);
      expect(patchRes.body).toEqual({ error: 'forbidden' });
      expect(mocks.listServices).not.toHaveBeenCalled();
      expect(mocks.createService).not.toHaveBeenCalled();
      expect(mocks.updateService).not.toHaveBeenCalled();
    },
  );
});

describe('GET /clinic/services', () => {
  it('lists services for the authenticated clinic and ignores query clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .get(`/clinic/services?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ services: [serviceResponse] });
    expect(mocks.listServices).toHaveBeenCalledWith(clinicId);
    expect(res.body.services[0].clinicId).toBeUndefined();
    expect(serviceSchema.safeParse(res.body.services[0]).success).toBe(true);
  });

  it('returns an empty list when no services exist', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listServices.mockResolvedValue([]);

    const res = await request(app)
      .get('/clinic/services')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ services: [] });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listServices.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .get('/clinic/services')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('POST /clinic/services', () => {
  it('creates a service using the authenticated clinicId and returns safe ISO response', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .post('/clinic/services')
      .set('Authorization', 'Bearer valid-token')
      .send({
        name: '  General Consultation  ',
        category: '  Primary Care  ',
        allowedVisitTypes: ['in_clinic', 'virtual'],
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ service: serviceResponse });
    expect(mocks.createService).toHaveBeenCalledWith(clinicId, {
      name: 'General Consultation',
      category: 'Primary Care',
      allowedVisitTypes: ['in_clinic', 'virtual'],
    });
    expect(res.body.service.clinicId).toBeUndefined();
    expect(serviceSchema.safeParse(res.body.service).success).toBe(true);
  });

  it('rejects invalid payloads, visit types, clinicId, and isActive on creation with 400', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const invalidBodies = [
      { allowedVisitTypes: ['in_clinic'] },
      { name: '   ', allowedVisitTypes: ['in_clinic'] },
      { name: 'Consult', category: '  ', allowedVisitTypes: ['in_clinic'] },
      { name: 'Consult', allowedVisitTypes: [] },
      { name: 'Consult', allowedVisitTypes: ['phone'] },
      { name: 'Consult', allowedVisitTypes: ['virtual', 'virtual'] },
      { name: 'Consult', allowedVisitTypes: ['in_clinic'], clinicId: otherClinicId },
      { name: 'Consult', allowedVisitTypes: ['in_clinic'], isActive: false },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .post('/clinic/services')
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.createService).not.toHaveBeenCalled();
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.createService.mockRejectedValue(new Error('DB write failure'));

    const res = await request(app)
      .post('/clinic/services')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Consult', allowedVisitTypes: ['in_clinic'] });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('PATCH /clinic/services/:id', () => {
  it('updates a service for the authenticated clinic including isActive', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateService.mockResolvedValue({
      ...serviceResponse,
      isActive: false,
      category: null,
    });

    const res = await request(app)
      .patch(`/clinic/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ isActive: false, category: null });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      service: { ...serviceResponse, isActive: false, category: null },
    });
    expect(mocks.updateService).toHaveBeenCalledWith(clinicId, serviceId, {
      isActive: false,
      category: null,
    });
    expect(res.body.service.clinicId).toBeUndefined();
    expect(serviceSchema.safeParse(res.body.service).success).toBe(true);
  });

  it('rejects invalid service IDs without calling the service', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .patch('/clinic/services/not-a-uuid')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.updateService).not.toHaveBeenCalled();
  });

  it('rejects empty PATCH bodies with _form validation details', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .patch(`/clinic/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'validation_error',
      details: {
        _form: ['At least one field must be provided.'],
      },
    });
    expect(mocks.updateService).not.toHaveBeenCalled();
  });

  it('rejects client-supplied clinicId, invalid visit types, and unknown fields', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const invalidBodies = [
      { clinicId: otherClinicId },
      { allowedVisitTypes: [] },
      { allowedVisitTypes: ['invalid_type'] },
      { name: 'Updated', extra: true },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .patch(`/clinic/services/${serviceId}`)
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.updateService).not.toHaveBeenCalled();
  });

  it('returns 404 when the service is missing or belongs to another clinic', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateService.mockRejectedValue(new ServiceNotFoundError());

    const res = await request(app)
      .patch(`/clinic/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'service_not_found' });
  });

  it('returns 409 when narrowing allowedVisitTypes conflicts with doctor assignments', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateService.mockRejectedValue(new ServiceVisitTypeConflictError());

    const res = await request(app)
      .patch(`/clinic/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ allowedVisitTypes: ['in_clinic'] });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'service_visit_type_conflict' });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateService.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .patch(`/clinic/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
