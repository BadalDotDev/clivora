import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('POST /auth/login validation, failure, and rate limits', () => {
  it('rejects invalid request data', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it('performs password verification even when a user does not exist', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'unknown@clivora.test', password: 'some-password' });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'invalid_credentials' });
    expect(mocks.verifyPassword).toHaveBeenCalledWith('some-password', expect.any(String));
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects inactive users', async () => {
    mocks.findUnique.mockResolvedValue({ ...testUser, isActive: false });
    mocks.verifyPassword.mockResolvedValue(true);
    const res = await request(app)
      .post('/auth/login')
      .send({ email: testUser.email, password: 'correct-password' });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'invalid_credentials' });
    expect(mocks.verifyPassword).toHaveBeenCalledWith('correct-password', testUser.passwordHash);
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects incorrect passwords and does not reveal whether an email exists', async () => {
    mocks.findUnique.mockResolvedValue(null);
    const unknownUserResponse = await request(app)
      .post('/auth/login')
      .send({ email: 'unknown@clivora.test', password: 'some-password' });

    mocks.findUnique.mockResolvedValue(testUser);
    mocks.verifyPassword.mockResolvedValue(false);
    const wrongPasswordResponse = await request(app)
      .post('/auth/login')
      .send({ email: testUser.email, password: 'wrong-password' });

    expect(unknownUserResponse.status).toBe(401);
    expect(wrongPasswordResponse.status).toBe(401);
    expect(wrongPasswordResponse.body).toEqual({ error: 'invalid_credentials' });
    expect(unknownUserResponse.body).toEqual(wrongPasswordResponse.body);
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('passes unexpected database errors to the error handler', async () => {
    mocks.findUnique.mockRejectedValue(new Error('Database unavailable'));
    const res = await request(app)
      .post('/auth/login')
      .send({ email: testUser.email, password: 'correct-password' });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });

  it('allows the maximum number of login requests and blocks the next one', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/auth/login')
        .send({ email: 'unknown@clivora.test', password: 'wrong-password' });
      expect(res.status).toBe(401);
    }
    const blocked = await request(app)
      .post('/auth/login')
      .send({ email: 'unknown@clivora.test', password: 'wrong-password' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
    expect(mocks.findUnique).toHaveBeenCalledTimes(10);
  });

  it('uses CF-Connecting-IP instead of X-Forwarded-For for rate limiting', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/auth/login')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send({ email: 'unknown@clivora.test', password: 'wrong-password' });
      expect(res.status).toBe(401);
    }
    const blocked = await request(app)
      .post('/auth/login')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({ email: 'unknown@clivora.test', password: 'wrong-password' });
    expect(blocked.status).toBe(429);
    expect(mocks.findUnique).toHaveBeenCalledTimes(10);
  });

  it('does not apply the login rate limit to the /me endpoint', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);
    for (let i = 0; i < 10; i++) {
      await request(app)
        .post('/auth/login')
        .send({ email: 'unknown@clivora.test', password: 'wrong-password' });
    }
    mocks.verifyAccessToken.mockResolvedValue({
      userId: testUser.id,
      role: testUser.role,
      clinicId: testUser.clinicId,
    });
    mocks.findUnique.mockResolvedValue(testUser);
    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer valid-token');
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(testUser.id);
  });
});
