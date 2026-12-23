import { branchSchema } from '@clivora/shared';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { BranchNotFoundError } from '../services/branch.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  listBranches: vi.fn(),
  createBranch: vi.fn(),
  updateBranch: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

import { createClinicBranchRouter } from './clinic-branch.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';
const branchId = '880e8400-e29b-41d4-a716-446655440000';

const branchResponse = {
  id: branchId,
  name: 'Indiranagar Branch',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  phone: '+91 80 4000 1234',
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const branchService = {
  listBranches: mocks.listBranches,
  createBranch: mocks.createBranch,
  updateBranch: mocks.updateBranch,
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/clinic/branches', createClinicBranchRouter(config, branchService));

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
  mocks.listBranches.mockResolvedValue([branchResponse]);
  mocks.createBranch.mockResolvedValue(branchResponse);
  mocks.updateBranch.mockResolvedValue(branchResponse);
  app = createTestApp();
});

describe('clinic branch authorization', () => {
  it.each([
    { method: 'get' as const, path: '/clinic/branches' },
    {
      method: 'post' as const,
      path: '/clinic/branches',
      body: { name: 'Main', address: '123 Road', city: 'Bengaluru' },
    },
    { method: 'patch' as const, path: `/clinic/branches/${branchId}`, body: { name: 'Updated' } },
  ])('rejects unauthenticated $method $path requests with 401', async ({ method, path, body }) => {
    const req = request(app)[method](path);
    const res = body ? await req.send(body) : await req;

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.listBranches).not.toHaveBeenCalled();
    expect(mocks.createBranch).not.toHaveBeenCalled();
    expect(mocks.updateBranch).not.toHaveBeenCalled();
  });

  it.each([
    { role: UserRole.doctor, authClinicId: clinicId },
    { role: UserRole.platform_admin, authClinicId: clinicId },
    { role: UserRole.clinic_admin, authClinicId: null },
  ])(
    'rejects $role (clinicId: $authClinicId) from all clinic branch endpoints with 403',
    async ({ role, authClinicId }) => {
      authenticateAs(role, authClinicId);

      const getRes = await request(app)
        .get('/clinic/branches')
        .set('Authorization', 'Bearer valid-token');
      const postRes = await request(app)
        .post('/clinic/branches')
        .set('Authorization', 'Bearer valid-token')
        .send({ name: 'Main', address: '123 Road', city: 'Bengaluru' });
      const patchRes = await request(app)
        .patch(`/clinic/branches/${branchId}`)
        .set('Authorization', 'Bearer valid-token')
        .send({ name: 'Updated' });

      expect(getRes.status).toBe(403);
      expect(getRes.body).toEqual({ error: 'forbidden' });
      expect(postRes.status).toBe(403);
      expect(postRes.body).toEqual({ error: 'forbidden' });
      expect(patchRes.status).toBe(403);
      expect(patchRes.body).toEqual({ error: 'forbidden' });
      expect(mocks.listBranches).not.toHaveBeenCalled();
      expect(mocks.createBranch).not.toHaveBeenCalled();
      expect(mocks.updateBranch).not.toHaveBeenCalled();
    },
  );
});

describe('GET /clinic/branches', () => {
  it('lists branches for the authenticated clinic and ignores query clinicId', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .get(`/clinic/branches?clinicId=${otherClinicId}`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ branches: [branchResponse] });
    expect(mocks.listBranches).toHaveBeenCalledWith(clinicId);
    expect(res.body.branches[0].clinicId).toBeUndefined();
    expect(branchSchema.safeParse(res.body.branches[0]).success).toBe(true);
  });

  it('returns an empty list when no branches exist', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listBranches.mockResolvedValue([]);

    const res = await request(app)
      .get('/clinic/branches')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ branches: [] });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.listBranches.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .get('/clinic/branches')
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('POST /clinic/branches', () => {
  it('creates a branch using the authenticated clinicId and returns safe ISO response', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .post('/clinic/branches')
      .set('Authorization', 'Bearer valid-token')
      .send({
        name: '  Indiranagar Branch  ',
        address: '  100 Feet Road, Indiranagar  ',
        city: '  Bengaluru  ',
        phone: '  +91 80 4000 1234  ',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ branch: branchResponse });
    expect(mocks.createBranch).toHaveBeenCalledWith(clinicId, {
      name: 'Indiranagar Branch',
      address: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      phone: '+91 80 4000 1234',
    });
    expect(res.body.branch.clinicId).toBeUndefined();
    expect(branchSchema.safeParse(res.body.branch).success).toBe(true);
  });

  it('rejects invalid payloads, clinicId, and isActive on creation with 400', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const invalidBodies = [
      { address: '100 Feet Road', city: 'Bengaluru' },
      { name: '   ', address: '100 Feet Road', city: 'Bengaluru' },
      { name: 'Main', address: '', city: 'Bengaluru' },
      { name: 'Main', address: '100 Feet Road', city: '  ' },
      { name: 'Main', address: '100 Feet Road', city: 'Bengaluru', phone: '  ' },
      { name: 'Main', address: '100 Feet Road', city: 'Bengaluru', clinicId: otherClinicId },
      { name: 'Main', address: '100 Feet Road', city: 'Bengaluru', isActive: false },
    ];

    for (const body of invalidBodies) {
      const res = await request(app)
        .post('/clinic/branches')
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.createBranch).not.toHaveBeenCalled();
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.createBranch.mockRejectedValue(new Error('DB write failure'));

    const res = await request(app)
      .post('/clinic/branches')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Main', address: '100 Feet Road', city: 'Bengaluru' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('PATCH /clinic/branches/:id', () => {
  it('updates a branch for the authenticated clinic including isActive', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateBranch.mockResolvedValue({ ...branchResponse, isActive: false });

    const res = await request(app)
      .patch(`/clinic/branches/${branchId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ isActive: false, phone: null });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ branch: { ...branchResponse, isActive: false } });
    expect(mocks.updateBranch).toHaveBeenCalledWith(clinicId, branchId, {
      isActive: false,
      phone: null,
    });
    expect(res.body.branch.clinicId).toBeUndefined();
    expect(branchSchema.safeParse(res.body.branch).success).toBe(true);
  });

  it('rejects invalid branch IDs without calling the service', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .patch('/clinic/branches/not-a-uuid')
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.updateBranch).not.toHaveBeenCalled();
  });

  it('rejects empty PATCH bodies with _form validation details', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await request(app)
      .patch(`/clinic/branches/${branchId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'validation_error',
      details: {
        _form: ['At least one field must be provided.'],
      },
    });
    expect(mocks.updateBranch).not.toHaveBeenCalled();
  });

  it('rejects client-supplied clinicId and unexpected fields with 400', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    for (const body of [{ clinicId: otherClinicId }, { name: 'Updated', extra: true }]) {
      const res = await request(app)
        .patch(`/clinic/branches/${branchId}`)
        .set('Authorization', 'Bearer valid-token')
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }

    expect(mocks.updateBranch).not.toHaveBeenCalled();
  });

  it('returns 404 when the branch is missing or belongs to another clinic', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateBranch.mockRejectedValue(new BranchNotFoundError());

    const res = await request(app)
      .patch(`/clinic/branches/${branchId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'branch_not_found' });
  });

  it('returns generic 500 on unexpected errors', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    mocks.updateBranch.mockRejectedValue(new Error('DB failure'));

    const res = await request(app)
      .patch(`/clinic/branches/${branchId}`)
      .set('Authorization', 'Bearer valid-token')
      .send({ name: 'Updated' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
