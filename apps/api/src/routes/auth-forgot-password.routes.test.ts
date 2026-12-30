import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import {
  createAuthTestApp,
  createMockPasswordResetService,
  resetAuthRouteMocks,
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

describe('POST /auth/forgot-password', () => {
  it('accepts a valid public request and normalizes the email', async () => {
    const res = await request(app)
      .post('/auth/forgot-password')
      .send({ email: '  DOCTOR@CLIVORA.TEST  ' });
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: 'password_reset_requested' });
    expect(mockPasswordResetService.requestPasswordReset).toHaveBeenCalledWith(
      'doctor@clivora.test',
    );
  });

  it('returns the identical response for existing, unknown, and inactive account scenarios', async () => {
    const existingRes = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'existing@clivora.test' });
    const unknownRes = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'unknown@clivora.test' });
    const inactiveRes = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'inactive@clivora.test' });
    expect(existingRes.status).toBe(202);
    expect(unknownRes.status).toBe(202);
    expect(inactiveRes.status).toBe(202);
    expect(existingRes.body).toEqual({ message: 'password_reset_requested' });
    expect(unknownRes.body).toEqual(existingRes.body);
    expect(inactiveRes.body).toEqual(existingRes.body);
  });

  it('rejects invalid email addresses and unexpected fields', async () => {
    const badEmail = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'not-an-email' });
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.error).toBe('validation_error');

    const extra = await request(app).post('/auth/forgot-password').send({
      email: 'doctor@clivora.test',
      clinicId: testUser.clinicId,
      role: UserRole.platform_admin,
    });
    expect(extra.status).toBe(400);
    expect(extra.body.error).toBe('validation_error');
    expect(mockPasswordResetService.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('allows five requests and blocks the sixth using CF-Connecting-IP', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/auth/forgot-password')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send({ email: 'doctor@clivora.test' });
      expect(res.status).toBe(202);
    }
    const blocked = await request(app)
      .post('/auth/forgot-password')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({ email: 'doctor@clivora.test' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
    expect(mockPasswordResetService.requestPasswordReset).toHaveBeenCalledTimes(5);
  });

  it('does not block /auth/login or /auth/me when forgot-password limit is exhausted', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app).post('/auth/forgot-password').send({ email: 'doctor@clivora.test' });
    }
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ email: 'unknown@clivora.test', password: 'wrong-password' });
    expect(loginRes.status).toBe(401);

    mocks.verifyAccessToken.mockResolvedValue({
      userId: testUser.id,
      role: testUser.role,
      clinicId: testUser.clinicId,
    });
    mocks.findUnique.mockResolvedValue(testUser);
    const meRes = await request(app).get('/auth/me').set('Authorization', 'Bearer valid-token');
    expect(meRes.status).toBe(200);
  });

  it('returns 500 for unexpected errors and token-cleanup failures', async () => {
    mockPasswordResetService.requestPasswordReset.mockRejectedValueOnce(
      new Error('Database unavailable'),
    );
    const dbRes = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'doctor@clivora.test' });
    expect(dbRes.status).toBe(500);
    expect(dbRes.body).toEqual({ error: 'internal_error' });

    mockPasswordResetService.requestPasswordReset.mockRejectedValueOnce(
      new Error('Password reset token cleanup failed.'),
    );
    const cleanupRes = await request(app)
      .post('/auth/forgot-password')
      .send({ email: 'doctor@clivora.test' });
    expect(cleanupRes.status).toBe(500);
    expect(cleanupRes.body).toEqual({ error: 'internal_error' });
  });
});
