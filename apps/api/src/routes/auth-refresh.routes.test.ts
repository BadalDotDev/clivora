import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAuthTestApp,
  createMockPasswordResetService,
  resetAuthRouteMocks,
  TEST_JWT_REFRESH_SECRET,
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

describe('POST /auth/refresh core behavior', () => {
  it('returns a new access token with a valid refresh cookie', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValue(testUser);
    mocks.signAccessToken.mockResolvedValue('new-access-token');

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accessToken: 'new-access-token' });
    expect(mocks.verifyRefreshToken).toHaveBeenCalledWith(
      'test-refresh-token',
      TEST_JWT_REFRESH_SECRET,
    );
    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { id: testUser.id },
      select: { id: true, role: true, clinicId: true, isActive: true, tokenVersion: true },
    });
    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: testUser.id,
        role: testUser.role,
        clinicId: testUser.clinicId,
        tokenVersion: testUser.tokenVersion + 1,
      },
      TEST_JWT_SECRET,
    );
    expect(mocks.signRefreshToken).toHaveBeenCalledWith(
      { userId: testUser.id, tokenVersion: testUser.tokenVersion + 1 },
      TEST_JWT_REFRESH_SECRET,
    );
  });

  it('rejects requests without a refresh cookie', async () => {
    const res = await request(app).post('/auth/refresh').set('Origin', validOrigin);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.verifyRefreshToken).not.toHaveBeenCalled();
  });

  it('rejects invalid refresh tokens', async () => {
    mocks.verifyRefreshToken.mockRejectedValue(new Error('Invalid token'));
    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=invalid-token');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it('rejects deactivated and deleted users', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValueOnce({ ...testUser, isActive: false });
    const inactiveRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(inactiveRes.status).toBe(401);
    expect(inactiveRes.body).toEqual({ error: 'unauthorized' });

    mocks.findUnique.mockResolvedValueOnce(null);
    const missingRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(missingRes.status).toBe(401);
    expect(missingRes.body).toEqual({ error: 'unauthorized' });
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects missing, invalid, or mismatched tokenVersion claims', async () => {
    mocks.verifyRefreshToken.mockRejectedValueOnce(new Error('Invalid tokenVersion claim'));
    const legacyRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=legacy-refresh-token');
    expect(legacyRes.status).toBe(401);
    expect(legacyRes.body).toEqual({ error: 'unauthorized' });
    expect(mocks.findUnique).not.toHaveBeenCalled();

    mocks.verifyRefreshToken.mockResolvedValueOnce({ userId: testUser.id, tokenVersion: 0 });
    mocks.findUnique.mockResolvedValueOnce({ ...testUser, tokenVersion: 1 });
    const staleRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=stale-refresh-token');
    expect(staleRes.status).toBe(401);
    expect(staleRes.body).toEqual({ error: 'unauthorized' });
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('invalidates a previously issued refresh token after tokenVersion increments', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({ userId: testUser.id, tokenVersion: 0 });
    mocks.findUnique.mockResolvedValueOnce({ ...testUser, tokenVersion: 0 });
    mocks.signAccessToken.mockResolvedValue('initial-access-token');

    const beforeRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(beforeRes.status).toBe(200);
    expect(beforeRes.body).toEqual({ accessToken: 'initial-access-token' });

    mocks.findUnique.mockResolvedValueOnce({ ...testUser, tokenVersion: 1 });
    const afterRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(afterRes.status).toBe(401);
    expect(afterRes.body).toEqual({ error: 'unauthorized' });
    expect(mocks.signAccessToken).toHaveBeenCalledTimes(1);
  });

  it('passes unexpected database errors to the error handler', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockRejectedValue(new Error('Database unavailable'));
    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
