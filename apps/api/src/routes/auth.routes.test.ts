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
  isActive: true,
  passwordHash: 'stored-bcrypt-hash',
};

function createTestApp() {
  const app = express();

  app.use(express.json());
  app.use(cookieParser());

  app.use('/auth', createAuthRouter(config));

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };

  app.use(errorHandler);

  return app;
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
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

  it('passes unexpected database errors to the error handler', async () => {
    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
    });
    mocks.findUnique.mockRejectedValue(new Error('Database unavailable'));

    const res = await request(app)
      .post('/auth/refresh')
      .set('Origin', validOrigin)
      .set('Cookie', 'clivora_refresh_token=test-refresh-token');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });
  });

  it('uses the latest role and clinic ID from the database', async () => {
    const updatedUser = {
      ...testUser,
      role: UserRole.platform_admin,
      clinicId: null,
    };

    mocks.verifyRefreshToken.mockResolvedValue({
      userId: testUser.id,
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
