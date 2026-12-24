import { doctorBranchAssignmentSchema, doctorServiceAssignmentSchema } from '@clivora/shared';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { BranchNotFoundError } from '../services/branch.service';
import {
  BranchInactiveError,
  DoctorInactiveError,
  DoctorServiceNotFoundError,
  ServiceInactiveError,
} from '../services/doctor-assignment.service';
import { DoctorNotFoundError } from '../services/doctor.service';
import { ServiceNotFoundError, ServiceVisitTypeConflictError } from '../services/service.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  listDoctorBranches: vi.fn(),
  replaceDoctorBranches: vi.fn(),
  listDoctorServices: vi.fn(),
  upsertDoctorService: vi.fn(),
  removeDoctorService: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

import { createClinicDoctorAssignmentRouter } from './clinic-doctor-assignment.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const doctorId = 'cc0e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';

const branchAssignmentResponse = {
  doctorId,
  branchId,
  createdAt: '2026-12-23T10:00:00.000Z',
};

const serviceAssignmentResponse = {
  doctorId,
  serviceId,
  pricePaise: 50000,
  visitTypes: ['in_clinic', 'virtual'],
  createdAt: '2026-12-23T10:00:00.000Z',
};

const doctorAssignmentService = {
  listDoctorBranches: mocks.listDoctorBranches,
  replaceDoctorBranches: mocks.replaceDoctorBranches,
  listDoctorServices: mocks.listDoctorServices,
  upsertDoctorService: mocks.upsertDoctorService,
  removeDoctorService: mocks.removeDoctorService,
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/clinic/doctors', createClinicDoctorAssignmentRouter(config, doctorAssignmentService));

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
  mocks.listDoctorBranches.mockResolvedValue([branchAssignmentResponse]);
  mocks.replaceDoctorBranches.mockResolvedValue([branchAssignmentResponse]);
  mocks.listDoctorServices.mockResolvedValue([serviceAssignmentResponse]);
  mocks.upsertDoctorService.mockResolvedValue(serviceAssignmentResponse);
  mocks.removeDoctorService.mockResolvedValue(undefined);
  app = createTestApp();
});

describe('clinic doctor assignment authorization', () => {
  it.each([
    { method: 'get' as const, path: `/clinic/doctors/${doctorId}/branches` },
    {
      method: 'put' as const,
      path: `/clinic/doctors/${doctorId}/branches`,
      body: { branchIds: [branchId] },
    },
    { method: 'get' as const, path: `/clinic/doctors/${doctorId}/services` },
    {
      method: 'put' as const,
      path: `/clinic/doctors/${doctorId}/services/${serviceId}`,
      body: { pricePaise: 50000, visitTypes: ['in_clinic'] },
    },
    {
      method: 'delete' as const,
      path: `/clinic/doctors/${doctorId}/services/${serviceId}`,
    },
  ])('rejects unauthenticated $method $path requests with 401', async ({ method, path, body }) => {
    const req = request(app)[method](path);
    const res = body ? await req.send(body) : await req;

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.listDoctorBranches).not.toHaveBeenCalled();
    expect(mocks.replaceDoctorBranches).not.toHaveBeenCalled();
    expect(mocks.listDoctorServices).not.toHaveBeenCalled();
    expect(mocks.upsertDoctorService).not.toHaveBeenCalled();
    expect(mocks.removeDoctorService).not.toHaveBeenCalled();
  });

  it.each([
    { role: UserRole.doctor, authClinicId: clinicId },
    { role: UserRole.platform_admin, authClinicId: clinicId },
    { role: UserRole.clinic_admin, authClinicId: null },
  ])(
    'rejects $role (clinicId: $authClinicId) from all assignment endpoints with 403',
    async ({ role, authClinicId }) => {
      authenticateAs(role, authClinicId);

      const results = await Promise.all([
        request(app)
          .get(`/clinic/doctors/${doctorId}/branches`)
          .set('Authorization', 'Bearer valid-token'),
        request(app)
          .put(`/clinic/doctors/${doctorId}/branches`)
          .set('Authorization', 'Bearer valid-token')
          .send({ branchIds: [branchId] }),
        request(app)
          .get(`/clinic/doctors/${doctorId}/services`)
          .set('Authorization', 'Bearer valid-token'),
        request(app)
          .put(`/clinic/doctors/${doctorId}/services/${serviceId}`)
          .set('Authorization', 'Bearer valid-token')
          .send({ pricePaise: 50000, visitTypes: ['in_clinic'] }),
        request(app)
          .delete(`/clinic/doctors/${doctorId}/services/${serviceId}`)
          .set('Authorization', 'Bearer valid-token'),
      ]);

      for (const res of results) {
        expect(res.status).toBe(403);
        expect(res.body).toEqual({ error: 'forbidden' });
      }

      expect(mocks.listDoctorBranches).not.toHaveBeenCalled();
      expect(mocks.replaceDoctorBranches).not.toHaveBeenCalled();
      expect(mocks.listDoctorServices).not.toHaveBeenCalled();
      expect(mocks.upsertDoctorService).not.toHaveBeenCalled();
      expect(mocks.removeDoctorService).not.toHaveBeenCalled();
    },
  );
});

describe('GET /clinic/doctors/:id/branches', () => {
  it('lists branches for the authenticated clinic and ignores query clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .get(`/clinic/doctors/${doctorId}/branches?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ branches: [branchAssignmentResponse] });
    expect(mocks.listDoctorBranches).toHaveBeenCalledWith(clinicId, doctorId);
    expect(res.body.branches[0].clinicId).toBeUndefined();
    expect(doctorBranchAssignmentSchema.safeParse(res.body.branches[0]).success).toBe(true);
  });

  it('rejects invalid doctor IDs with 400', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .get('/clinic/doctors/not-a-uuid/branches')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.listDoctorBranches).not.toHaveBeenCalled();
  });

  it('returns 404 when the doctor is missing', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listDoctorBranches.mockRejectedValue(new DoctorNotFoundError());

    const res = await request(app)
      .get(`/clinic/doctors/${doctorId}/branches`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'doctor_not_found' });
  });
});

describe('PUT /clinic/doctors/:id/branches', () => {
  it('replaces assigned branches and ignores query clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .put(`/clinic/doctors/${doctorId}/branches?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ branchIds: [branchId] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ branches: [branchAssignmentResponse] });
    expect(mocks.replaceDoctorBranches).toHaveBeenCalledWith(clinicId, doctorId, {
      branchIds: [branchId],
    });
    expect(res.body.branches[0].clinicId).toBeUndefined();
    expect(doctorBranchAssignmentSchema.safeParse(res.body.branches[0]).success).toBe(true);
  });

  it('rejects invalid payloads, duplicates, and client-supplied clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const invalidBodies = [
      {},
      { branchIds: ['not-a-uuid'] },
      { branchIds: [branchId, branchId] },
      { branchIds: [branchId], clinicId: otherClinicId },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .put(`/clinic/doctors/${doctorId}/branches`)
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.replaceDoctorBranches).not.toHaveBeenCalled();
  });

  it.each([
    { err: new DoctorNotFoundError(), status: 404, code: 'doctor_not_found' },
    { err: new BranchNotFoundError(), status: 404, code: 'branch_not_found' },
    { err: new DoctorInactiveError(), status: 409, code: 'doctor_inactive' },
    { err: new BranchInactiveError(), status: 409, code: 'branch_inactive' },
  ])('maps $code to HTTP $status', async ({ err, status, code }) => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.replaceDoctorBranches.mockRejectedValue(err);

    const res = await request(app)
      .put(`/clinic/doctors/${doctorId}/branches`)
      .set('Authorization', 'Bearer valid-token')
      .send({ branchIds: [branchId] });

    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: code });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.replaceDoctorBranches.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .put(`/clinic/doctors/${doctorId}/branches`)
      .set('Authorization', 'Bearer valid-token')
      .send({ branchIds: [branchId] });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('GET /clinic/doctors/:id/services', () => {
  it('lists services for the authenticated clinic and ignores query clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .get(`/clinic/doctors/${doctorId}/services?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ services: [serviceAssignmentResponse] });
    expect(mocks.listDoctorServices).toHaveBeenCalledWith(clinicId, doctorId);
    expect(res.body.services[0].clinicId).toBeUndefined();
    expect(doctorServiceAssignmentSchema.safeParse(res.body.services[0]).success).toBe(true);
  });

  it('returns 404 when the doctor is missing', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listDoctorServices.mockRejectedValue(new DoctorNotFoundError());

    const res = await request(app)
      .get(`/clinic/doctors/${doctorId}/services`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'doctor_not_found' });
  });
});

describe('PUT /clinic/doctors/:id/services/:serviceId', () => {
  it('upserts a service assignment and ignores query clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .put(`/clinic/doctors/${doctorId}/services/${serviceId}?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ pricePaise: 50000, visitTypes: ['in_clinic', 'virtual'] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ assignment: serviceAssignmentResponse });
    expect(mocks.upsertDoctorService).toHaveBeenCalledWith(clinicId, doctorId, serviceId, {
      pricePaise: 50000,
      visitTypes: ['in_clinic', 'virtual'],
    });
    expect(res.body.assignment.clinicId).toBeUndefined();
    expect(doctorServiceAssignmentSchema.safeParse(res.body.assignment).success).toBe(true);
  });

  it('rejects invalid params with 400', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .put(`/clinic/doctors/${doctorId}/services/not-a-uuid`)
      .set('Authorization', 'Bearer valid-token')
      .send({ pricePaise: 50000, visitTypes: ['in_clinic'] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.upsertDoctorService).not.toHaveBeenCalled();
  });

  it('rejects invalid prices, visitTypes, and client-supplied clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const invalidBodies = [
      { pricePaise: -1, visitTypes: ['in_clinic'] },
      { pricePaise: 100_000_001, visitTypes: ['in_clinic'] },
      { pricePaise: 50000, visitTypes: [] },
      { pricePaise: 50000, visitTypes: ['in_clinic', 'in_clinic'] },
      { pricePaise: 50000, visitTypes: ['phone'] },
      { pricePaise: 50000, visitTypes: ['in_clinic'], clinicId: otherClinicId },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .put(`/clinic/doctors/${doctorId}/services/${serviceId}`)
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.upsertDoctorService).not.toHaveBeenCalled();
  });

  it.each([
    { err: new DoctorNotFoundError(), status: 404, code: 'doctor_not_found' },
    { err: new ServiceNotFoundError(), status: 404, code: 'service_not_found' },
    { err: new DoctorInactiveError(), status: 409, code: 'doctor_inactive' },
    { err: new ServiceInactiveError(), status: 409, code: 'service_inactive' },
    {
      err: new ServiceVisitTypeConflictError(),
      status: 409,
      code: 'service_visit_type_conflict',
    },
  ])('maps $code to HTTP $status', async ({ err, status, code }) => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.upsertDoctorService.mockRejectedValue(err);

    const res = await request(app)
      .put(`/clinic/doctors/${doctorId}/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ pricePaise: 50000, visitTypes: ['in_clinic'] });

    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: code });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.upsertDoctorService.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .put(`/clinic/doctors/${doctorId}/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ pricePaise: 50000, visitTypes: ['in_clinic'] });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('DELETE /clinic/doctors/:id/services/:serviceId', () => {
  it('deletes the assignment and returns 204 with an empty body', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .delete(`/clinic/doctors/${doctorId}/services/${serviceId}?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(mocks.removeDoctorService).toHaveBeenCalledWith(clinicId, doctorId, serviceId);
  });

  it('rejects invalid params with 400', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .delete(`/clinic/doctors/not-a-uuid/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.removeDoctorService).not.toHaveBeenCalled();
  });

  it.each([
    { err: new DoctorNotFoundError(), status: 404, code: 'doctor_not_found' },
    { err: new DoctorServiceNotFoundError(), status: 404, code: 'doctor_service_not_found' },
  ])('maps $code to HTTP $status', async ({ err, status, code }) => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.removeDoctorService.mockRejectedValue(err);

    const res = await request(app)
      .delete(`/clinic/doctors/${doctorId}/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: code });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.removeDoctorService.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .delete(`/clinic/doctors/${doctorId}/services/${serviceId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
