import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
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
const validOrigin = testAuthConfig.webOrigin;
let app: ReturnType<typeof createAuthTestApp>;

beforeEach(() => {
  resetAuthRouteMocks(mocks, mockPasswordResetService);
  app = createAuthTestApp(createAuthRouter, mockPasswordResetService);
});

describe('POST /auth/refresh origin, limits, and claims', () => {
  it('rejects requests without an Origin header', async () => {
    const res = await request(app)
      .post('/auth/refresh')
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'invalid_origin' });
    expect(mocks.verifyRefreshToken).not.toHaveBeenCalled();
  });

  it('rejects requests from an unexpected origin', async () => {
    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', 'https://malicious.example')
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'invalid_origin' });
    expect(mocks.verifyRefreshToken).not.toHaveBeenCalled();
  });

  it('allows thirty valid-origin refreshes and blocks the thirty-first via CF-Connecting-IP', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValue(testUser);
    mocks.signAccessToken.mockResolvedValue('new-access-token');

    for (let i = 0; i < 30; i++) {
      const res = await request(app)
        .post('/auth/refresh')
        .set('Origin', validOrigin)
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .set('Cookie', 'clivora_refresh_token=test-refresh-token');
      expect(res.status).toBe(200);
    }

    const blocked = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
    expect(mocks.verifyRefreshToken).toHaveBeenCalledTimes(30);
  });

  it('rejects invalid-origin requests before consuming refresh rate-limit quota', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValue(testUser);
    mocks.signAccessToken.mockResolvedValue('new-access-token');

    for (let i = 0; i < 35; i++) {
      const res = await request(app)
        .post('/auth/refresh')
        .set('Origin', 'https://malicious.example')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('Cookie', 'clivora_refresh_token=test-refresh-token');
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'invalid_origin' });
    }

    const validRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(validRes.status).toBe(200);
    expect(validRes.body).toEqual({ accessToken: 'new-access-token' });
    expect(mocks.verifyRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('uses the latest role and clinic ID from the database', async () => {
    const updatedUser = { ...testUser, role: UserRole.platform_admin, clinicId: null };
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValue(updatedUser);
    mocks.signAccessToken.mockResolvedValue('updated-access-token');

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBe('updated-access-token');
    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: testUser.id,
        role: UserRole.platform_admin,
        clinicId: null,
        tokenVersion: testUser.tokenVersion + 1,
      },
      TEST_JWT_SECRET,
    );
  });
});
