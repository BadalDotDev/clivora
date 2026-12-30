import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';

const m = vi.hoisted(() => ({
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
    user: { findUnique: m.findUnique, updateMany: m.updateMany },
    $transaction: m.transaction,
  },
}));
vi.mock('../services/password.service', () => ({ verifyPassword: m.verifyPassword }));
vi.mock('../services/jwt.service', () => ({
  signAccessToken: m.signAccessToken,
  verifyAccessToken: m.verifyAccessToken,
  signRefreshToken: m.signRefreshToken,
  verifyRefreshToken: m.verifyRefreshToken,
}));

import { createAuthRouter } from './auth.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});
const user = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'admin@clivora.test',
  role: UserRole.clinic_admin,
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
  tokenVersion: 1,
  isActive: true,
};
const resetSvc = { requestPasswordReset: vi.fn(), completePasswordReset: vi.fn() };

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/auth', createAuthRouter(config, resetSvc));
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.findUnique.mockResolvedValue(user);
  m.updateMany.mockResolvedValue({ count: 1 });
  m.transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
    cb({ user: { findUnique: m.findUnique, updateMany: m.updateMany } }),
  );
  m.signAccessToken.mockResolvedValue('next-access-token');
  m.signRefreshToken.mockResolvedValue('next-refresh-token');
});

describe('auth session revocation and refresh rotation', () => {
  it('revokes refresh/access sessions server-side on logout with conditional tokenVersion check', async () => {
    m.verifyRefreshToken.mockResolvedValueOnce({ userId: user.id, tokenVersion: 1 });
    const res = await request(makeApp())
      .post('/auth/logout')
      .set('Origin', config.webOrigin)
      .set('Cookie', 'clivora_refresh_token=old-token');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'logged_out' });
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { id: user.id, tokenVersion: 1 },
      data: { tokenVersion: { increment: 1 } },
    });
    expect(res.headers['set-cookie']?.[0]).toContain('Expires=Thu, 01 Jan 1970');
  });

  it('ignores invalid refresh cookies on logout without throwing or incrementing tokenVersion', async () => {
    m.verifyRefreshToken.mockRejectedValueOnce(new Error('expired'));
    const res = await request(makeApp())
      .post('/auth/logout')
      .set('Origin', config.webOrigin)
      .set('Cookie', 'clivora_refresh_token=stale-token');

    expect(res.status).toBe(200);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it('rotates refresh cookie atomically and rejects replay of the previous tokenVersion', async () => {
    const app = makeApp();
    m.verifyRefreshToken.mockResolvedValue({ userId: user.id, tokenVersion: 1 });

    const first = await request(app)
      .post('/auth/refresh')
      .set('Origin', config.webOrigin)
      .set('Cookie', 'clivora_refresh_token=v1-token');
    expect(first.status).toBe(200);
    expect(first.headers['set-cookie']?.[0]).toContain('clivora_refresh_token=next-refresh-token');
    expect(m.signAccessToken).toHaveBeenCalledWith(
      { userId: user.id, role: user.role, clinicId: user.clinicId, tokenVersion: 2 },
      config.jwtSecret,
    );
    expect(m.signRefreshToken).toHaveBeenCalledWith(
      { userId: user.id, tokenVersion: 2 },
      config.jwtRefreshSecret,
    );

    m.updateMany.mockResolvedValueOnce({ count: 0 });
    const replay = await request(app)
      .post('/auth/refresh')
      .set('Origin', config.webOrigin)
      .set('Cookie', 'clivora_refresh_token=v1-token');
    expect(replay.status).toBe(401);
    expect(replay.body).toEqual({ error: 'unauthorized' });
    expect(m.signAccessToken).toHaveBeenCalledTimes(1);
  });

  it('rejects refresh for deactivated users without rotating tokenVersion', async () => {
    m.verifyRefreshToken.mockResolvedValueOnce({ userId: user.id, tokenVersion: 1 });
    m.findUnique.mockResolvedValueOnce({ ...user, isActive: false });
    const res = await request(makeApp())
      .post('/auth/refresh')
      .set('Origin', config.webOrigin)
      .set('Cookie', 'clivora_refresh_token=v1-token');
    expect(res.status).toBe(401);
    expect(m.updateMany).not.toHaveBeenCalled();
  });
});
