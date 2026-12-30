import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAuthTestApp,
  createMockPasswordResetService,
  resetAuthRouteMocks,
  TEST_JWT_SECRET,
  testAuthConfig,
  testUser,
} from './auth.routes.test-utils';

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  transaction: vi.fn(),
  verifyPassword: vi.fn(),
  signAccessToken: vi.fn(),
  verifyAccessToken: vi.fn(),
  signRefreshToken: vi.fn(),
  verifyRefreshToken: vi.fn(),
}));

vi.mock('../lib/prisma', () => ({
  prisma: {
    user: { findUnique: mocks.findUnique, updateMany: mocks.updateMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock('../services/password.service', () => ({ verifyPassword: mocks.verifyPassword }));
vi.mock('../services/jwt.service', () => ({
  signAccessToken: mocks.signAccessToken,
  verifyAccessToken: mocks.verifyAccessToken,
  signRefreshToken: mocks.signRefreshToken,
  verifyRefreshToken: mocks.verifyRefreshToken,
}));

import { createAuthRouter } from './auth.routes';

const mockPasswordResetService = createMockPasswordResetService();
let app: ReturnType<typeof createAuthTestApp>;

beforeEach(() => {
  resetAuthRouteMocks(mocks, mockPasswordResetService);
  app = createAuthTestApp(createAuthRouter, mockPasswordResetService);
});

describe('POST /auth/logout', () => {
  it('clears the refresh cookie', async () => {
    const res = await request(app).post('/auth/logout').set('Origin', testAuthConfig.webOrigin);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'logged_out' });
    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies?.[0]).toContain('clivora_refresh_token=');
    expect(cookies?.[0]).toContain('Expires=Thu, 01 Jan 1970');
    expect(cookies?.[0]).toContain('Path=/auth');
  });

  it('rejects requests without an Origin header', async () => {
    const res = await request(app).post('/auth/logout');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'invalid_origin' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('rejects requests from an unexpected origin', async () => {
    const res = await request(app).post('/auth/logout').set('Origin', 'https://malicious.example');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'invalid_origin' });
    expect(res.headers['set-cookie']).toBeUndefined();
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
      select: { id: true, email: true, role: true, clinicId: true, isActive: true },
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.tokenVersion).toBeUndefined();
  });

  it('rejects requests without an access token', async () => {
    const res = await request(app).get('/auth/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it('rejects deactivated users', async () => {
    mocks.verifyAccessToken.mockResolvedValue(authenticatedUser);
    mocks.findUnique.mockResolvedValue({ ...testUser, isActive: false });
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
