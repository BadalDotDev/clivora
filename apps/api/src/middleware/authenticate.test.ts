import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({
  verifyAccessToken: mocks.verifyAccessToken,
}));

import { authenticate, type AuthenticatedRequest } from './authenticate';

const TEST_JWT_SECRET = 'test-only-secret-that-is-at-least-32-characters';
const TEST_JWT_REFRESH_SECRET = 'test-only-refresh-secret-that-is-at-least-32-characters';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: TEST_JWT_SECRET,
  JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
});

const authenticatedUser = {
  userId: '550e8400-e29b-41d4-a716-446655440000',
  role: UserRole.clinic_admin,
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

function createTestApp() {
  const app = express();

  app.get('/protected', authenticate(config), (req, res) => {
    const authReq = req as AuthenticatedRequest;

    res.status(200).json({
      message: 'Access granted',
      user: authReq.user,
    });
  });

  const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);

  return app;
}

const app = createTestApp();

beforeEach(() => {
  vi.clearAllMocks();
});

describe('authenticate middleware', () => {
  it('allows requests with a valid access token', async () => {
    mocks.verifyAccessToken.mockResolvedValue(authenticatedUser);

    const res = await request(app).get('/protected').set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Access granted',
      user: authenticatedUser,
    });

    expect(mocks.verifyAccessToken).toHaveBeenCalledWith('valid-token', TEST_JWT_SECRET);
  });

  it('rejects requests without an authorization header', async () => {
    const res = await request(app).get('/protected');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects authorization headers without the Bearer scheme', async () => {
    const res = await request(app).get('/protected').set('Authorization', 'Basic some-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects an empty Bearer token', async () => {
    const res = await request(app).get('/protected').set('Authorization', 'Bearer ');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects invalid or expired access tokens', async () => {
    mocks.verifyAccessToken.mockRejectedValue(new Error('Invalid or expired token'));

    const res = await request(app).get('/protected').set('Authorization', 'Bearer invalid-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
  });

  it('rejects deactivated users, version mismatches, and missing tokenVersion when lookup is active', async () => {
    const userLookup = vi.fn();
    const strictApp = express();
    strictApp.get('/protected', authenticate(config, { userLookup }), (req, res) => {
      res.status(200).json({ user: (req as AuthenticatedRequest).user });
    });

    mocks.verifyAccessToken.mockResolvedValueOnce(authenticatedUser);
    expect(
      (await request(strictApp).get('/protected').set('Authorization', 'Bearer tok')).status,
    ).toBe(401);
    expect(userLookup).not.toHaveBeenCalled();

    const versioned = { ...authenticatedUser, tokenVersion: 2 };
    mocks.verifyAccessToken.mockResolvedValueOnce(versioned);
    userLookup.mockResolvedValueOnce({
      id: versioned.userId,
      role: versioned.role,
      clinicId: versioned.clinicId,
      isActive: false,
      tokenVersion: 2,
    });
    expect(
      (await request(strictApp).get('/protected').set('Authorization', 'Bearer tok')).status,
    ).toBe(401);

    mocks.verifyAccessToken.mockResolvedValueOnce(versioned);
    userLookup.mockResolvedValueOnce({
      id: versioned.userId,
      role: versioned.role,
      clinicId: versioned.clinicId,
      isActive: true,
      tokenVersion: 3,
    });
    expect(
      (await request(strictApp).get('/protected').set('Authorization', 'Bearer tok')).status,
    ).toBe(401);

    mocks.verifyAccessToken.mockResolvedValueOnce(versioned);
    userLookup.mockResolvedValueOnce({
      id: versioned.userId,
      role: UserRole.doctor,
      clinicId: versioned.clinicId,
      isActive: true,
      tokenVersion: 2,
    });
    const okRes = await request(strictApp).get('/protected').set('Authorization', 'Bearer tok');
    expect(okRes.status).toBe(200);
    expect(okRes.body.user).toEqual({
      userId: versioned.userId,
      role: UserRole.doctor,
      clinicId: versioned.clinicId,
      tokenVersion: 2,
    });
  });

  it('fails closed in production when no authUserLookup is registered', async () => {
    const prodConfig = loadConfig({
      NODE_ENV: 'production',
      WEB_ORIGIN: 'https://clivora.example.com',
      JWT_SECRET: TEST_JWT_SECRET,
      JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
      BREVO_API_KEY: 'xkeysib-test-only',
      EMAIL_FROM: 'noreply@clivora.example.com',
      OTP_SECRET: 'otp-hmac-secret-that-is-at-least-32-chars',
    });
    const prodApp = express();
    prodApp.get('/protected', authenticate(prodConfig), (_req, res) => res.status(200).end());
    mocks.verifyAccessToken.mockResolvedValueOnce({ ...authenticatedUser, tokenVersion: 0 });
    expect(
      (await request(prodApp).get('/protected').set('Authorization', 'Bearer tok')).status,
    ).toBe(500);
  });
});
