import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import {
  createAuthTestApp,
  createMockPasswordResetService,
  resetAuthRouteMocks,
  TEST_JWT_REFRESH_SECRET,
  TEST_JWT_SECRET,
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
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.tokenVersion).toBeUndefined();
    expect(mocks.findUnique).toHaveBeenCalledWith({ where: { email: 'admin@clivora.test' } });
    expect(mocks.verifyPassword).toHaveBeenCalledWith('correct-password', testUser.passwordHash);
    expect(mocks.signAccessToken).toHaveBeenCalledWith(
      {
        userId: testUser.id,
        role: testUser.role,
        clinicId: testUser.clinicId,
        tokenVersion: testUser.tokenVersion,
      },
      TEST_JWT_SECRET,
    );
    expect(mocks.signRefreshToken).toHaveBeenCalledWith(
      { userId: testUser.id, tokenVersion: testUser.tokenVersion },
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

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'platform@clivora.test', password: 'correct-password' });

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
      { userId: platformAdmin.id, role: UserRole.platform_admin, clinicId: null, tokenVersion: 2 },
      TEST_JWT_SECRET,
    );
    expect(mocks.signRefreshToken).toHaveBeenCalledWith(
      { userId: platformAdmin.id, tokenVersion: 2 },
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

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'doctor@clivora.test', password: 'correct-password' });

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
      { userId: doctor.id, role: UserRole.doctor, clinicId: doctor.clinicId, tokenVersion: 1 },
      TEST_JWT_SECRET,
    );
    expect(mocks.signRefreshToken).toHaveBeenCalledWith(
      { userId: doctor.id, tokenVersion: 1 },
      TEST_JWT_REFRESH_SECRET,
    );
  });
});
