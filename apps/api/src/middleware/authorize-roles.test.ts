import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import type { AuthenticatedRequest } from './authenticate';
import { authorizeRoles } from './authorize-roles';

function createTestApp(user?: AuthenticatedRequest['user']) {
  const app = express();

  // Simulate the authenticated request context.
  // These tests focus only on role authorization.
  app.use((req, _res, next) => {
    if (user) {
      (req as AuthenticatedRequest).user = user;
    }

    next();
  });

  app.get('/protected', authorizeRoles(UserRole.platform_admin), (_req, res) => {
    res.status(200).json({ message: 'Access granted' });
  });

  const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);

  return app;
}

const platformAdmin = {
  userId: '550e8400-e29b-41d4-a716-446655440000',
  role: UserRole.platform_admin,
  clinicId: null,
};

const clinicAdmin = {
  userId: '660e8400-e29b-41d4-a716-446655440000',
  role: UserRole.clinic_admin,
  clinicId: '770e8400-e29b-41d4-a716-446655440000',
};

const doctor = {
  userId: '880e8400-e29b-41d4-a716-446655440000',
  role: UserRole.doctor,
  clinicId: '990e8400-e29b-41d4-a716-446655440000',
};

describe('authorizeRoles middleware', () => {
  it('allows users with an authorized role', async () => {
    const app = createTestApp(platformAdmin);

    const res = await request(app).get('/protected');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Access granted' });
  });

  it('rejects users with an unauthorized role', async () => {
    const app = createTestApp(clinicAdmin);

    const res = await request(app).get('/protected');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
  });

  it('rejects requests without an authenticated user', async () => {
    const app = createTestApp();

    const res = await request(app).get('/protected');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
  });

  it('rejects a doctor from a platform_admin route without calling the handler', async () => {
    const app = express();
    const handler = vi.fn((_req, res: express.Response) => {
      res.status(200).json({ message: 'Access granted' });
    });

    app.use((req, _res, next) => {
      (req as AuthenticatedRequest).user = doctor;
      next();
    });

    app.get('/protected', authorizeRoles(UserRole.platform_admin), handler);

    const res = await request(app).get('/protected');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('allows any of multiple permitted roles', async () => {
    const app = express();

    app.use((req, _res, next) => {
      (req as AuthenticatedRequest).user = doctor;
      next();
    });

    app.get('/protected', authorizeRoles(UserRole.clinic_admin, UserRole.doctor), (_req, res) => {
      res.status(200).json({ message: 'Access granted' });
    });

    const res = await request(app).get('/protected');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Access granted' });
  });
});
