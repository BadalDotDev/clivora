import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { InvalidResetTokenError } from '../services/password-reset.service';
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
const validToken = '0123456789abcdef'.repeat(4);
const validBody = { token: validToken, password: 'NewPassword123!' };
let app: ReturnType<typeof createAuthTestApp>;

beforeEach(() => {
  resetAuthRouteMocks(mocks, mockPasswordResetService);
  app = createAuthTestApp(createAuthRouter, mockPasswordResetService);
});

describe('POST /auth/reset-password', () => {
  it('resets the password for a valid public request', async () => {
    const res = await request(app).post('/auth/reset-password').send(validBody);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'password_reset_complete' });
    expect(mockPasswordResetService.completePasswordReset).toHaveBeenCalledWith(validBody);
  });

  it('maps InvalidResetTokenError to a generic 400 response', async () => {
    mockPasswordResetService.completePasswordReset.mockRejectedValue(new InvalidResetTokenError());
    const res = await request(app).post('/auth/reset-password').send(validBody);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_or_expired_reset_token' });
  });

  it('rejects malformed tokens without calling the service', async () => {
    const malformed = [
      '',
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64),
      ` ${validToken}`,
      `${validToken}\n`,
    ];
    for (const token of malformed) {
      const res = await request(app)
        .post('/auth/reset-password')
        .send({ ...validBody, token });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }
    expect(mockPasswordResetService.completePasswordReset).not.toHaveBeenCalled();
  });

  it('rejects weak or oversized passwords without calling the service', async () => {
    const shortRes = await request(app)
      .post('/auth/reset-password')
      .send({ ...validBody, password: 'a'.repeat(7) });
    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error).toBe('validation_error');

    const longRes = await request(app)
      .post('/auth/reset-password')
      .send({ ...validBody, password: 'a'.repeat(73) });
    expect(longRes.status).toBe(400);
    expect(longRes.body.error).toBe('validation_error');
    expect(mockPasswordResetService.completePasswordReset).not.toHaveBeenCalled();
  });

  it('rejects unexpected fields without calling the service', async () => {
    const res = await request(app)
      .post('/auth/reset-password')
      .send({
        ...validBody,
        email: 'doctor@clivora.test',
        clinicId: testUser.clinicId,
        role: UserRole.clinic_admin,
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mockPasswordResetService.completePasswordReset).not.toHaveBeenCalled();
  });

  it('allows ten requests and blocks the eleventh using CF-Connecting-IP', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/auth/reset-password')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send(validBody);
      expect(res.status).toBe(200);
    }
    const blocked = await request(app)
      .post('/auth/reset-password')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send(validBody);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
    expect(mockPasswordResetService.completePasswordReset).toHaveBeenCalledTimes(10);
  });

  it('returns a generic 500 for unexpected service errors', async () => {
    mockPasswordResetService.completePasswordReset.mockRejectedValue(
      new Error('Database unavailable'),
    );
    const res = await request(app).post('/auth/reset-password').send(validBody);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});
