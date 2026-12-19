import { healthResponseSchema } from '@clivora/shared';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import { loadConfig } from './config';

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
