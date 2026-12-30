import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { UserRole, type UserRole as UserRoleType } from '../../generated/prisma/enums';

const JWT_ISSUER = 'clivora-api';
const JWT_AUDIENCE = 'clivora-web';
const JWT_REFRESH_AUDIENCE = 'clivora-web-refresh';

const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY = '7d';

const accessTokenClaimsSchema = z.object({
  sub: z.string().min(1),
  role: z.nativeEnum(UserRole),
  clinicId: z.string().uuid().nullable(),
  tokenVersion: z.number().int().min(0).optional(),
});

const refreshTokenClaimsSchema = z.object({
  sub: z.string().min(1),
  exp: z.number(),
  tokenVersion: z.number().int().min(0),
});

export type AccessTokenPayload = {
  userId: string;
  role: UserRoleType;
  clinicId: string | null;
  tokenVersion?: number;
};

export type RefreshTokenPayload = {
  userId: string;
  tokenVersion: number;
};

function getSecretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/**
 * Creates a signed JWT access token for an authenticated user.
 */
export async function signAccessToken(user: AccessTokenPayload, secret: string): Promise<string> {
  return new SignJWT({
    role: user.role,
    clinicId: user.clinicId,
    ...(user.tokenVersion !== undefined ? { tokenVersion: user.tokenVersion } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_EXPIRY)
    .sign(getSecretKey(secret));
}

/**
 * Verifies a JWT access token and validates its application-specific claims.
 */
export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, getSecretKey(secret), {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  const claims = accessTokenClaimsSchema.parse(payload);

  return {
    userId: claims.sub,
    role: claims.role,
    clinicId: claims.clinicId,
    ...(claims.tokenVersion !== undefined ? { tokenVersion: claims.tokenVersion } : {}),
  };
}

/**
 * Creates a signed JWT refresh token for an authenticated user.
 */
export async function signRefreshToken(
  payload: RefreshTokenPayload,
  secret: string,
): Promise<string> {
  return new SignJWT({
    tokenVersion: payload.tokenVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_REFRESH_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(REFRESH_TOKEN_EXPIRY)
    .sign(getSecretKey(secret));
}

/**
 * Verifies a JWT refresh token and validates its subject and token version.
 */
export async function verifyRefreshToken(
  token: string,
  secret: string,
): Promise<RefreshTokenPayload> {
  const { payload } = await jwtVerify(token, getSecretKey(secret), {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_REFRESH_AUDIENCE,
  });

  const claims = refreshTokenClaimsSchema.parse(payload);

  return {
    userId: claims.sub,
    tokenVersion: claims.tokenVersion,
  };
}
