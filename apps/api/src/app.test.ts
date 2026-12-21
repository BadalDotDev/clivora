import { healthResponseSchema } from '@clivora/shared';
import request from 'supertest';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createApp } from './app';
import { loadConfig } from './config';
import { prisma } from './lib/prisma';

vi.mock('./lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));

const TEST_JWT_SECRET = 'test-only-secret-that-is-at-least-32-characters';
const TEST_JWT_REFRESH_SECRET = 'test-only-refresh-secret-that-is-at-least-32-characters';

const config = loadConfig({
  NODE_ENV: 'test',
  WEB_ORIGIN: 'http://localhost:3000',
  JWT_SECRET: TEST_JWT_SECRET,
  JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
});

const app = createApp(config);

describe('GET /health', () => {
  it('returns a valid health response', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(healthResponseSchema.safeParse(res.body).success).toBe(true);
    expect(res.body.status).toBe('ok');
  });

  it('allows the configured web origin', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://localhost:3000');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('does not allow other origins', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://evil.example');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('unknown routes', () => {
  it('return 404 as JSON', async () => {
    const res = await request(app).get('/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not_found' });
  });
});

describe('centralized error handler', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(prisma.user.findUnique).mockReset();
  });

  it('returns 400 invalid_json for malformed JSON without logging request body or secrets', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secretPayload = '{"email":"secret@clivora.test","password":"super-secret-password"';

    const res = await request(app)
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send(secretPayload);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_json' });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('returns 500 internal_error and logs only safe error metadata for unexpected errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sensitiveMessage =
      'DB connection failed for postgres://user:secret@host/db email=doctor@clivora.test token=abc123';
    vi.mocked(prisma.user.findUnique).mockRejectedValueOnce(new Error(sensitiveMessage));

    const res = await request(app).post('/auth/login').send({
      email: 'doctor@clivora.test',
      password: 'SuperSecretPassword123!',
    });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'internal_error' });

    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith('[api] unhandled_error', {
      errorName: 'Error',
    });

    const logged = JSON.stringify(consoleErrorSpy.mock.calls);
    for (const sensitive of [
      sensitiveMessage,
      'secret',
      'doctor@clivora.test',
      'SuperSecretPassword123!',
      'abc123',
      'postgres://',
    ]) {
      expect(logged).not.toContain(sensitive);
    }
  });
});

describe('loadConfig', () => {
  it('uses defaults', () => {
    const loaded = loadConfig({
      JWT_SECRET: TEST_JWT_SECRET,
      JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
    });

    expect(loaded.port).toBe(4000);
    expect(loaded.webOrigin).toBe('http://localhost:3000');
  });

  it('rejects a missing JWT secret', () => {
    expect(() => loadConfig({})).toThrow(/Invalid environment/);
  });

  it('strips a trailing slash from WEB_ORIGIN', () => {
    expect(
      loadConfig({
        WEB_ORIGIN: 'https://clivora.example.com/',
        JWT_SECRET: TEST_JWT_SECRET,
        JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
      }).webOrigin,
    ).toBe('https://clivora.example.com');
  });

  it('rejects an invalid port', () => {
    expect(() =>
      loadConfig({
        PORT: 'abc',
        JWT_SECRET: TEST_JWT_SECRET,
        JWT_REFRESH_SECRET: TEST_JWT_REFRESH_SECRET,
      }),
    ).toThrow(/Invalid environment/);
  });
});
