import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import {
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from './jwt.service';

const TEST_SECRET = 'test-only-secret-that-is-at-least-32-characters';

const testUser = {
  userId: '550e8400-e29b-41d4-a716-446655440000',
  role: UserRole.clinic_admin,
  clinicId: '660e8400-e29b-41d4-a716-446655440000',
};

describe('signAccessToken', () => {
  it('creates a verifiable access token', async () => {
    const token = await signAccessToken(testUser, TEST_SECRET);

    expect(typeof token).toBe('string');

    const decoded = await verifyAccessToken(token, TEST_SECRET);

    expect(decoded).toEqual(testUser);
  });

  it('preserves the user role and clinic ID', async () => {
    const token = await signAccessToken(
      {
        ...testUser,
        role: UserRole.doctor,
      },
      TEST_SECRET,
    );

    const decoded = await verifyAccessToken(token, TEST_SECRET);

    expect(decoded.role).toBe(UserRole.doctor);
    expect(decoded.clinicId).toBe(testUser.clinicId);
  });

  it('supports platform admins without a clinic ID', async () => {
    const token = await signAccessToken(
      {
        userId: testUser.userId,
        role: UserRole.platform_admin,
        clinicId: null,
      },
      TEST_SECRET,
    );

    const decoded = await verifyAccessToken(token, TEST_SECRET);

    expect(decoded.role).toBe(UserRole.platform_admin);
    expect(decoded.clinicId).toBeNull();
  });
});

describe('verifyAccessToken', () => {
  it('rejects a token signed with a different secret', async () => {
    const token = await signAccessToken(testUser, TEST_SECRET);

    await expect(
      verifyAccessToken(token, 'another-secret-that-is-at-least-32-chars'),
    ).rejects.toThrow();
  });

  it('rejects a tampered token', async () => {
    const token = await signAccessToken(testUser, TEST_SECRET);
    const tamperedToken = `${token.slice(0, -5)}xxxxx`;

    await expect(verifyAccessToken(tamperedToken, TEST_SECRET)).rejects.toThrow();
  });

  it('rejects expired tokens', async () => {
    const token = await new SignJWT({
      role: testUser.role,
      clinicId: testUser.clinicId,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(testUser.userId)
      .setIssuer('clivora-api')
      .setAudience('clivora-web')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 120)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(TEST_SECRET));

    await expect(verifyAccessToken(token, TEST_SECRET)).rejects.toThrow();
  });

  it('rejects tokens with invalid roles', async () => {
    const token = await new SignJWT({
      role: 'super_admin',
      clinicId: testUser.clinicId,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(testUser.userId)
      .setIssuer('clivora-api')
      .setAudience('clivora-web')
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(TEST_SECRET));

    await expect(verifyAccessToken(token, TEST_SECRET)).rejects.toThrow();
  });
});

describe('signRefreshToken', () => {
  it('creates a verifiable refresh token with tokenVersion zero', async () => {
    const token = await signRefreshToken({ userId: testUser.userId, tokenVersion: 0 }, TEST_SECRET);

    const decoded = await verifyRefreshToken(token, TEST_SECRET);

    expect(decoded).toEqual({
      userId: testUser.userId,
      tokenVersion: 0,
    });
  });

  it('creates a verifiable refresh token with a non-zero tokenVersion', async () => {
    const token = await signRefreshToken({ userId: testUser.userId, tokenVersion: 3 }, TEST_SECRET);

    const decoded = await verifyRefreshToken(token, TEST_SECRET);

    expect(decoded).toEqual({
      userId: testUser.userId,
      tokenVersion: 3,
    });
  });

  it('rejects a refresh token signed with a different secret', async () => {
    const token = await signRefreshToken({ userId: testUser.userId, tokenVersion: 0 }, TEST_SECRET);

    await expect(
      verifyRefreshToken(token, 'another-secret-that-is-at-least-32-chars'),
    ).rejects.toThrow();
  });

  it('rejects an access token used as a refresh token', async () => {
    const token = await signAccessToken(testUser, TEST_SECRET);

    await expect(verifyRefreshToken(token, TEST_SECRET)).rejects.toThrow();
  });

  it('rejects an expired refresh token', async () => {
    const token = await new SignJWT({ tokenVersion: 0 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(testUser.userId)
      .setIssuer('clivora-api')
      .setAudience('clivora-web-refresh')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 120)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(TEST_SECRET));

    await expect(verifyRefreshToken(token, TEST_SECRET)).rejects.toThrow();
  });

  it('rejects a refresh token used as an access token', async () => {
    const token = await signRefreshToken({ userId: testUser.userId, tokenVersion: 0 }, TEST_SECRET);

    await expect(verifyAccessToken(token, TEST_SECRET)).rejects.toThrow();
  });

  it('rejects a refresh token without an expiration claim', async () => {
    const token = await new SignJWT({ tokenVersion: 0 })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(testUser.userId)
      .setIssuer('clivora-api')
      .setAudience('clivora-web-refresh')
      .setIssuedAt()
      .sign(new TextEncoder().encode(TEST_SECRET));

    await expect(verifyRefreshToken(token, TEST_SECRET)).rejects.toThrow();
  });

  it('rejects a refresh token without tokenVersion', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(testUser.userId)
      .setIssuer('clivora-api')
      .setAudience('clivora-web-refresh')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(new TextEncoder().encode(TEST_SECRET));

    await expect(verifyRefreshToken(token, TEST_SECRET)).rejects.toThrow();
  });

  it('rejects refresh tokens with negative, floating-point, string, or null tokenVersion', async () => {
    const invalidVersions: unknown[] = [-1, 1.5, '0', null];

    for (const tokenVersion of invalidVersions) {
      const token = await new SignJWT({ tokenVersion })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(testUser.userId)
        .setIssuer('clivora-api')
        .setAudience('clivora-web-refresh')
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(new TextEncoder().encode(TEST_SECRET));

      await expect(verifyRefreshToken(token, TEST_SECRET)).rejects.toThrow();
    }
  });
});
