import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';

// Create mock functions that can be shared with vi.mock factories.
const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  verifyPassword: vi.fn(),
  signAccessToken: vi.fn(),
  verifyAccessToken: vi.fn(),
}));

// Mock Prisma so these tests never connect to the database.
vi.mock('../lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: mocks.findUnique,
    },
  },
}));

vi.mock('../services/password.service', () => ({
  verifyPassword: mocks.verifyPassword,
}));

vi.mock('../services/jwt.service', () => ({
  signAccessToken: mocks.signAccessToken,
  verifyAccessToken: mocks.verifyAccessToken,
}));

import { createAuthRouter } from './auth.routes';

const TEST_JWT_SECRET = 'test-only-secret-that-is-at-least-32-characters';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: TEST_JWT_SECRET,
});

const testUser = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'admin@clivora.test',
  role: UserRole.clinic_admin,
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
  isActive: true,
  passwordHash: 'stored-bcrypt-hash',
};

function createTestApp() {
  const app = express();

  app.use(express.json());
  app.use('/auth', createAuthRouter(config));

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);

  return app;
}

const app = createTestApp();

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /auth/login', () => {
  it('authenticates a user and returns an access token', async () => {
    mocks.findUnique.mockResolvedValue(testUser);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.signAccessToken.mockResolvedValue('test-access-token');

    const res = await request(app).post('/auth/login').send({
      email: 'ADMIN@CLIVORA.TEST',
      password: 'correct-password',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      accessToken: 'test-access-token',
      user: {
        id: testUser.id,
        email: testUser.email,
        role: testUser.role,
        clinicId: testUser.clinicId,
      },
    });

    // The password hash must never be returned.
    expect(res.body.user.passwordHash).toBeUndefined();

    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@clivora.test' },
    });

    expect(mocks.verifyPassword).toHaveBeenCalledWith('correct-password', testUser.passwordHash);

    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: testUser.id,
        role: testUser.role,
        clinicId: testUser.clinicId,
      },
      TEST_JWT_SECRET,
    );
  });

  it('rejects invalid request data', async () => {
    const res = await request(app).post('/auth/login').send({
      email: 'not-an-email',
      password: '',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it('performs password verification even when a user does not exist', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);

    const res = await request(app).post('/auth/login').send({
      email: 'unknown@clivora.test',
      password: 'some-password',
    });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'invalid_credentials' });

    expect(mocks.verifyPassword).toHaveBeenCalledWith('some-password', expect.any(String));

    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects inactive users', async () => {
    mocks.findUnique.mockResolvedValue({
      ...testUser,
      isActive: false,
    });
    mocks.verifyPassword.mockResolvedValue(true);

    const res = await request(app).post('/auth/login').send({
      email: testUser.email,
      password: 'correct-password',
    });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'invalid_credentials' });

    expect(mocks.verifyPassword).toHaveBeenCalledWith('correct-password', testUser.passwordHash);

    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects incorrect passwords', async () => {
    mocks.findUnique.mockResolvedValue(testUser);
    mocks.verifyPassword.mockResolvedValue(false);

    const res = await request(app).post('/auth/login').send({
      email: testUser.email,
      password: 'wrong-password',
    });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'invalid_credentials' });
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('does not reveal whether an email exists', async () => {
    mocks.findUnique.mockResolvedValue(null);

    const unknownUserResponse = await request(app).post('/auth/login').send({
      email: 'unknown@clivora.test',
      password: 'some-password',
    });

    mocks.findUnique.mockResolvedValue(testUser);
    mocks.verifyPassword.mockResolvedValue(false);

    const wrongPasswordResponse = await request(app).post('/auth/login').send({
      email: testUser.email,
      password: 'wrong-password',
    });

    expect(unknownUserResponse.status).toBe(401);
    expect(wrongPasswordResponse.status).toBe(401);
    expect(unknownUserResponse.body).toEqual(wrongPasswordResponse.body);
  });

  it('passes unexpected database errors to the error handler', async () => {
    mocks.findUnique.mockRejectedValue(new Error('Database unavailable'));

    const res = await request(app).post('/auth/login').send({
      email: testUser.email,
      password: 'correct-password',
    });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('GET /auth/me', () => {
  const authenticatedUser = {
    userId: testUser.id,
    role: testUser.role,
    clinicId: testUser.clinicId,
  };

  it('returns the current authenticated user', async () => {
    mocks.verifyAccessToken.mockResolvedValue(authenticatedUser);
    mocks.findUnique.mockResolvedValue(testUser);

    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id: testUser.id,
        email: testUser.email,
        role: testUser.role,
        clinicId: testUser.clinicId,
      },
    });

    expect(mocks.verifyAccessToken).toHaveBeenCalledWith('valid-token', TEST_JWT_SECRET);

    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { id: testUser.id },
      select: {
        id: true,
        email: true,
        role: true,
        clinicId: true,
        isActive: true,
      },
    });

    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('rejects requests without an access token', async () => {
    const res = await request(app).get('/auth/me');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it('rejects deactivated users', async () => {
    mocks.verifyAccessToken.mockResolvedValue(authenticatedUser);
    mocks.findUnique.mockResolvedValue({
      ...testUser,
      isActive: false,
    });

    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
  });

  it('rejects users that no longer exist', async () => {
    mocks.verifyAccessToken.mockResolvedValue(authenticatedUser);
    mocks.findUnique.mockResolvedValue(null);

    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
  });

  it('passes unexpected database errors to the error handler', async () => {
    mocks.verifyAccessToken.mockResolvedValue(authenticatedUser);
    mocks.findUnique.mockRejectedValue(new Error('Database unavailable'));

    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
