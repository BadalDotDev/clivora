import { forgotPasswordSchema, resetPasswordSchema } from '@clivora/shared';
import type { NextFunction, Request, Response, Router } from 'express';
import type { Config } from '../config';
import {
  createForgotPasswordRateLimiter,
  createResetPasswordRateLimiter,
} from '../middleware/login-rate-limit';
import type { PrismaClient } from '../../generated/prisma/client';
import type { UserRole as UserRoleType } from '../../generated/prisma/enums';
import { signAccessToken, signRefreshToken } from '../services/jwt.service';
import {
  InvalidResetTokenError,
  type createPasswordResetService,
} from '../services/password-reset.service';

export async function issueSessionTokens(
  config: Config,
  user: { id: string; role: UserRoleType; clinicId: string | null; tokenVersion: number },
): Promise<{ accessToken: string; refreshToken: string }> {
  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken(
      {
        userId: user.id,
        role: user.role,
        clinicId: user.clinicId,
        tokenVersion: user.tokenVersion,
      },
      config.jwtSecret,
    ),
    signRefreshToken({ userId: user.id, tokenVersion: user.tokenVersion }, config.jwtRefreshSecret),
  ]);
  return { accessToken, refreshToken };
}

export type RotatedRefreshUser = {
  id: string;
  role: UserRoleType;
  clinicId: string | null;
  tokenVersion: number;
};

export async function rotateRefreshTokenVersion(
  prisma: Pick<PrismaClient, '$transaction'>,
  userId: string,
  expectedTokenVersion: number,
): Promise<RotatedRefreshUser | null> {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, clinicId: true, isActive: true, tokenVersion: true },
    });
    if (!user || !user.isActive || user.tokenVersion !== expectedTokenVersion) {
      return null;
    }
    const updated = await tx.user.updateMany({
      where: { id: user.id, isActive: true, tokenVersion: expectedTokenVersion },
      data: { tokenVersion: { increment: 1 } },
    });
    if (updated.count !== 1) return null;
    return {
      id: user.id,
      role: user.role,
      clinicId: user.clinicId,
      tokenVersion: user.tokenVersion + 1,
    };
  });
}

export type PasswordResetService = ReturnType<typeof createPasswordResetService>;

export const DUMMY_PASSWORD_HASH = '$2b$12$JACtLQc4QZa3pBPUokYQ1uHdEtMAcR5wLF/87W7yMTD6Cigf/mLbi';
export const REFRESH_COOKIE_NAME = 'clivora_refresh_token';
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export function getRefreshCookieOptions(config: Config) {
  return {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: config.nodeEnv === 'production' ? ('none' as const) : ('lax' as const),
    path: '/auth',
    maxAge: REFRESH_TOKEN_MAX_AGE,
  };
}

export function clearRefreshCookie(res: Response, config: Config): void {
  const { httpOnly, secure, sameSite, path } = getRefreshCookieOptions(config);
  res.clearCookie(REFRESH_COOKIE_NAME, { httpOnly, secure, sameSite, path });
}

export function hasValidOrigin(req: Request, config: Config): boolean {
  return req.get('origin') === config.webOrigin;
}

export function requireValidOrigin(config: Config) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!hasValidOrigin(req, config)) {
      res.status(403).json({ error: 'invalid_origin' });
      return;
    }
    next();
  };
}

export function registerPasswordResetRoutes(
  router: Router,
  passwordResetService: PasswordResetService,
): void {
  const forgotPasswordRateLimiter = createForgotPasswordRateLimiter();
  const resetPasswordRateLimiter = createResetPasswordRateLimiter();

  router.post(
    '/forgot-password',
    forgotPasswordRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = forgotPasswordSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: parsed.error.flatten().fieldErrors,
          });
        }
        await passwordResetService.requestPasswordReset(parsed.data.email);
        return res.status(202).json({ message: 'password_reset_requested' });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/reset-password',
    resetPasswordRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = resetPasswordSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: parsed.error.flatten().fieldErrors,
          });
        }
        await passwordResetService.completePasswordReset(parsed.data);
        return res.status(200).json({ message: 'password_reset_complete' });
      } catch (error) {
        if (error instanceof InvalidResetTokenError) {
          return res.status(400).json({ error: 'invalid_or_expired_reset_token' });
        }
        next(error);
      }
    },
  );
}
