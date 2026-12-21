import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import cookieParser from 'cookie-parser';

// Create mock functions that can be shared with vi.mock factories.
const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  verifyPassword: vi.fn(),
  signAccessToken: vi.fn(),
  verifyAccessToken: vi.fn(),
  signRefreshToken: vi.fn(),
  verifyRefreshToken: vi.fn(),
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
  signRefreshToken: mocks.signRefreshToken,
  verifyRefreshToken: mocks.verifyRefreshToken,
}));

import { createAuthRouter } from './auth.routes';
import { InvalidResetTokenError } from '../services/password-reset.service';

const TEST_JWT_SECRET = 'test-only-secret-that-is-at-least-32-characters';
const TEST_JWT_REFRESH_SECRET = 'test-only-refresh-secret-that-is-at-least-32-characters';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: TEST_JWT_SECRET,
  JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
});

const testUser = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'admin@clivora.test',
  role: UserRole.clinic_admin,
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
  tokenVersion: 0,
  isActive: true,
  passwordHash: 'stored-bcrypt-hash',
};

const mockPasswordResetService = {
  requestPasswordReset: vi.fn(),
  completePasswordReset: vi.fn(),
};

function createTestApp() {
  const app = express();

  app.use(express.json());
  app.use(cookieParser());

  app.use('/auth', createAuthRouter(config, mockPasswordResetService));

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);

  return app;
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mockPasswordResetService.requestPasswordReset.mockResolvedValue(undefined);
  mockPasswordResetService.completePasswordReset.mockResolvedValue(undefined);
  app = createTestApp();
});

describe('POST /auth/login', () => {
  it('authenticates a user and returns an access token', async () => {
    mocks.findUnique.mockResolvedValue(testUser);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.signAccessToken.mockResolvedValue('test-access-token');
    mocks.signRefreshToken.mockResolvedValue('test-refresh-token');

    const res = await request(app).post('/auth/login').send({
      email: 'ADMIN@CLIVORA.TEST',
      password: 'correct-password',
    });

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('clivora_refresh_token='),
        expect.stringContaining('HttpOnly'),
        expect.stringContaining('SameSite=Lax'),
        expect.stringContaining('Path=/auth'),
      ]),
    );

    expect(res.headers?.['set-cookie']?.[0]).toContain('Max-Age=604800');
    expect(res.body).toEqual({
      accessToken: 'test-access-token',
      user: {
        id: testUser.id,
        email: testUser.email,
        role: testUser.role,
        clinicId: testUser.clinicId,
      },
    });

    // The password hash and tokenVersion must never be returned.
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.tokenVersion).toBeUndefined();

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

    expect(mocks.signRefreshToken).toHaveBeenCalledWith(
      {
        userId: testUser.id,
        tokenVersion: testUser.tokenVersion,
      },
      TEST_JWT_REFRESH_SECRET,
    );
  });

  it('authenticates a platform_admin without a clinic ID', async () => {
    const platformAdmin = {
      ...testUser,
      id: '770e8400-e29b-41d4-a716-446655440000',
      email: 'platform@clivora.test',
      role: UserRole.platform_admin,
      clinicId: null,
      tokenVersion: 2,
    };

    mocks.findUnique.mockResolvedValue(platformAdmin);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.signAccessToken.mockResolvedValue('platform-access-token');
    mocks.signRefreshToken.mockResolvedValue('platform-refresh-token');

    const res = await request(app).post('/auth/login').send({
      email: 'platform@clivora.test',
      password: 'correct-password',
    });

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringContaining('clivora_refresh_token=')]),
    );
    expect(res.body).toEqual({
      accessToken: 'platform-access-token',
      user: {
        id: platformAdmin.id,
        email: platformAdmin.email,
        role: UserRole.platform_admin,
        clinicId: null,
      },
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.tokenVersion).toBeUndefined();
    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: platformAdmin.id,
        role: UserRole.platform_admin,
        clinicId: null,
      },
      TEST_JWT_SECRET,
    );
    expect(mocks.signRefreshToken).toHaveBeenCalledWith(
      {
        userId: platformAdmin.id,
        tokenVersion: 2,
      },
      TEST_JWT_REFRESH_SECRET,
    );
  });

  it('authenticates a doctor with their clinic ID', async () => {
    const doctor = {
      ...testUser,
      id: '880e8400-e29b-41d4-a716-446655440000',
      email: 'doctor@clivora.test',
      role: UserRole.doctor,
      tokenVersion: 1,
    };

    mocks.findUnique.mockResolvedValue(doctor);
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.signAccessToken.mockResolvedValue('doctor-access-token');
    mocks.signRefreshToken.mockResolvedValue('doctor-refresh-token');

    const res = await request(app).post('/auth/login').send({
      email: 'doctor@clivora.test',
      password: 'correct-password',
    });

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringContaining('clivora_refresh_token=')]),
    );
    expect(res.body).toEqual({
      accessToken: 'doctor-access-token',
      user: {
        id: doctor.id,
        email: doctor.email,
        role: UserRole.doctor,
        clinicId: doctor.clinicId,
      },
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.tokenVersion).toBeUndefined();
    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: doctor.id,
        role: UserRole.doctor,
        clinicId: doctor.clinicId,
      },
      TEST_JWT_SECRET,
    );
    expect(mocks.signRefreshToken).toHaveBeenCalledWith(
      {
        userId: doctor.id,
        tokenVersion: 1,
      },
      TEST_JWT_REFRESH_SECRET,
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

  it('allows the maximum number of login requests and blocks the next one', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);

    // The first 10 requests should reach the login handler.
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post('/auth/login').send({
        email: 'unknown@clivora.test',
        password: 'wrong-password',
      });

      expect(res.status).toBe(401);
    }

    // The 11th request should be blocked by the rate limiter.
    const blockedResponse = await request(app).post('/auth/login').send({
      email: 'unknown@clivora.test',
      password: 'wrong-password',
    });

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');

    // The blocked request must not reach the database.
    expect(mocks.findUnique).toHaveBeenCalledTimes(10);
  });

  it('uses CF-Connecting-IP instead of X-Forwarded-For for rate limiting', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);

    // All requests come from the same trusted client IP,
    // but supply different X-Forwarded-For values.
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/auth/login')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send({
          email: 'unknown@clivora.test',
          password: 'wrong-password',
        });

      expect(res.status).toBe(401);
    }

    // Changing X-Forwarded-For must not bypass the limit.
    const blockedResponse = await request(app)
      .post('/auth/login')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({
        email: 'unknown@clivora.test',
        password: 'wrong-password',
      });

    expect(blockedResponse.status).toBe(429);
    expect(mocks.findUnique).toHaveBeenCalledTimes(10);
  });

  it('does not apply the login rate limit to the /me endpoint', async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);

    // Exhaust the login limit.
    for (let i = 0; i < 10; i++) {
      await request(app).post('/auth/login').send({
        email: 'unknown@clivora.test',
        password: 'wrong-password',
      });
    }

    mocks.verifyAccessToken.mockResolvedValue({
      userId: testUser.id,
      role: testUser.role,
      clinicId: testUser.clinicId,
    });
    mocks.findUnique.mockResolvedValue(testUser);

    // /me should still work despite the exhausted login limit.
    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(testUser.id);
  });
});

describe('POST /auth/refresh', () => {
  const validOrigin = config.webOrigin;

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
    expect(res.body).toEqual({
      accessToken: 'new-access-token',
    });

    expect(mocks.verifyRefreshToken).toHaveBeenCalledWith(
      'test-refresh-token',
      TEST_JWT_REFRESH_SECRET,
    );

    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { id: testUser.id },
      select: {
        id: true,
        role: true,
        clinicId: true,
        isActive: true,
        tokenVersion: true,
      },
    });

    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: testUser.id,
        role: testUser.role,
        clinicId: testUser.clinicId,
      },
      TEST_JWT_SECRET,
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

  it('rejects deactivated users', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValue({
      ...testUser,
      isActive: false,
    });

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects users that no longer exist', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects refresh tokens with missing or invalid tokenVersion claims', async () => {
    mocks.verifyRefreshToken.mockRejectedValue(new Error('Invalid tokenVersion claim'));

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=legacy-refresh-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('rejects refresh tokens with a mismatched tokenVersion', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: 0,
    });
    mocks.findUnique.mockResolvedValue({
      ...testUser,
      tokenVersion: 1,
    });

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=stale-refresh-token');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect(mocks.signAccessToken).not.toHaveBeenCalled();
  });

  it('invalidates a previously issued refresh token after tokenVersion increments', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: 0,
    });
    mocks.findUnique.mockResolvedValueOnce({
      ...testUser,
      tokenVersion: 0,
    });
    mocks.signAccessToken.mockResolvedValue('initial-access-token');

    const beforeResetRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(beforeResetRes.status).toBe(200);
    expect(beforeResetRes.body).toEqual({ accessToken: 'initial-access-token' });

    mocks.findUnique.mockResolvedValueOnce({
      ...testUser,
      tokenVersion: 1,
    });

    const afterResetRes = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(afterResetRes.status).toBe(401);
    expect(afterResetRes.body).toEqual({ error: 'unauthorized' });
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

  it('allows thirty valid-origin refresh requests and blocks the thirty-first using CF-Connecting-IP', async () => {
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

    const blockedResponse = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');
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
    const updatedUser = {
      ...testUser,
      role: UserRole.platform_admin,
      clinicId: null,
    };

    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
      tokenVersion: testUser.tokenVersion,
    });
    mocks.findUnique.mockResolvedValue(updatedUser);
    mocks.signAccessToken.mockResolvedValue('updated-access-token');

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', config.webOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBe('updated-access-token');

    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: testUser.id,
        role: UserRole.platform_admin,
        clinicId: null,
      },
      TEST_JWT_SECRET,
    );
  });
});

describe('POST /auth/logout', () => {
  it('clears the refresh cookie', async () => {
    const res = await request(app).post('/auth/logout').set('Origin', config.webOrigin);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'logged_out',
    });

    const cookies = res.headers['set-cookie'];

    expect(cookies).toBeDefined();
    expect(cookies?.[0]).toContain('clivora_refresh_token=');
    expect(cookies?.[0]).toContain('Expires=Thu, 01 Jan 1970');
    expect(cookies?.[0]).toContain('Path=/auth');
  });

  it('rejects requests without an Origin header', async () => {
    const res = await request(app).post('/auth/logout');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: 'invalid_origin',
    });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('rejects requests from an unexpected origin', async () => {
    const res = await request(app).post('/auth/logout').set('Origin', 'https://malicious.example');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: 'invalid_origin',
    });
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
      select: {
        id: true,
        email: true,
        role: true,
        clinicId: true,
        isActive: true,
      },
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

describe('POST /auth/forgot-password', () => {
  it('accepts a valid public request and normalizes the email', async () => {
    const res = await request(app).post('/auth/forgot-password').send({
      email: '  DOCTOR@CLIVORA.TEST  ',
    });

    expect(res.status).toBe(202);
    expect(res.body).toEqual({
      message: 'password_reset_requested',
    });
    expect(mockPasswordResetService.requestPasswordReset).toHaveBeenCalledWith(
      'doctor@clivora.test',
    );
  });

  it('returns the identical response for existing, unknown, and inactive account scenarios', async () => {
    const existingRes = await request(app).post('/auth/forgot-password').send({
      email: 'existing@clivora.test',
    });
    const unknownRes = await request(app).post('/auth/forgot-password').send({
      email: 'unknown@clivora.test',
    });
    const inactiveRes = await request(app).post('/auth/forgot-password').send({
      email: 'inactive@clivora.test',
    });

    expect(existingRes.status).toBe(202);
    expect(unknownRes.status).toBe(202);
    expect(inactiveRes.status).toBe(202);
    expect(existingRes.body).toEqual({ message: 'password_reset_requested' });
    expect(unknownRes.body).toEqual(existingRes.body);
    expect(inactiveRes.body).toEqual(existingRes.body);
  });

  it('rejects invalid email addresses', async () => {
    const res = await request(app).post('/auth/forgot-password').send({
      email: 'not-an-email',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mockPasswordResetService.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('rejects unexpected fields', async () => {
    const res = await request(app).post('/auth/forgot-password').send({
      email: 'doctor@clivora.test',
      clinicId: testUser.clinicId,
      role: UserRole.platform_admin,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_error');
    expect(mockPasswordResetService.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('allows five requests and blocks the sixth using CF-Connecting-IP', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/auth/forgot-password')
        .set('CF-Connecting-IP', '49.34.238.37')
        .set('X-Forwarded-For', `203.0.113.${i + 1}`)
        .send({
          email: 'doctor@clivora.test',
        });

      expect(res.status).toBe(202);
    }

    const blockedResponse = await request(app)
      .post('/auth/forgot-password')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({
        email: 'doctor@clivora.test',
      });

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');
    expect(mockPasswordResetService.requestPasswordReset).toHaveBeenCalledTimes(5);
  });

  it('does not block /auth/login or /auth/me when the forgot-password limit is exhausted', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app).post('/auth/forgot-password').send({
        email: 'doctor@clivora.test',
      });
    }

    mocks.findUnique.mockResolvedValue(null);
    mocks.verifyPassword.mockResolvedValue(false);

    const loginRes = await request(app).post('/auth/login').send({
      email: 'unknown@clivora.test',
      password: 'wrong-password',
    });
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

  it('returns a generic 500 for unexpected service errors', async () => {
    mockPasswordResetService.requestPasswordReset.mockRejectedValue(
      new Error('Database unavailable'),
    );

    const res = await request(app).post('/auth/forgot-password').send({
      email: 'doctor@clivora.test',
    });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });

  it('does not swallow token-cleanup failures and returns 500 instead of 202', async () => {
    mockPasswordResetService.requestPasswordReset.mockRejectedValue(
      new Error('Password reset token cleanup failed.'),
    );

    const res = await request(app).post('/auth/forgot-password').send({
      email: 'doctor@clivora.test',
    });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });
});

describe('POST /auth/reset-password', () => {
  const validToken = '0123456789abcdef'.repeat(4);
  const validBody = {
    token: validToken,
    password: 'NewPassword123!',
  };

  it('resets the password for a valid public request', async () => {
    const res = await request(app).post('/auth/reset-password').send(validBody);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'password_reset_complete',
    });
    expect(mockPasswordResetService.completePasswordReset).toHaveBeenCalledWith(validBody);
  });

  it('maps InvalidResetTokenError to a generic 400 response', async () => {
    mockPasswordResetService.completePasswordReset.mockRejectedValue(new InvalidResetTokenError());

    const res = await request(app).post('/auth/reset-password').send(validBody);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'invalid_or_expired_reset_token',
    });
  });

  it('rejects malformed tokens without calling the service', async () => {
    const malformedTokens = [
      '',
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64),
      ` ${validToken}`,
      `${validToken}\n`,
    ];

    for (const token of malformedTokens) {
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

    const blockedResponse = await request(app)
      .post('/auth/reset-password')
      .set('CF-Connecting-IP', '49.34.238.37')
      .set('X-Forwarded-For', '198.51.100.99')
      .send(validBody);

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body.error).toBe('too_many_requests');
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
