import { loginSchema } from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { prisma } from '../lib/prisma';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import {
  createLoginRateLimiter,
  createRefreshTokenRateLimiter,
} from '../middleware/login-rate-limit';
import { verifyRefreshToken, type RefreshTokenPayload } from '../services/jwt.service';
import { verifyPassword } from '../services/password.service';
import {
  clearRefreshCookie,
  DUMMY_PASSWORD_HASH,
  getRefreshCookieOptions,
  hasValidOrigin,
  issueSessionTokens,
  REFRESH_COOKIE_NAME,
  registerPasswordResetRoutes,
  requireValidOrigin,
  rotateRefreshTokenVersion,
  type PasswordResetService,
} from './auth.helpers';

export function createAuthRouter(config: Config, passwordResetService: PasswordResetService) {
  const router = Router();
  const loginRateLimiter = createLoginRateLimiter();
  const refreshTokenRateLimiter = createRefreshTokenRateLimiter();

  router.post(
    '/login',
    loginRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = loginSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: parsed.error.flatten().fieldErrors,
          });
        }

        const { email, password } = parsed.data;
        const user = await prisma.user.findUnique({ where: { email } });
        const passwordIsValid = await verifyPassword(
          password,
          user?.passwordHash ?? DUMMY_PASSWORD_HASH,
        );
        if (!user || !user.isActive || !passwordIsValid) {
          return res.status(401).json({ error: 'invalid_credentials' });
        }

        const { accessToken, refreshToken } = await issueSessionTokens(config, user);

        res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(config));
        return res.status(200).json({
          accessToken,
          user: {
            id: user.id,
            email: user.email,
            role: user.role,
            clinicId: user.clinicId,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Validate Origin before rate limiting so invalid-origin requests cannot exhaust refresh quota.
  router.post(
    '/refresh',
    requireValidOrigin(config),
    refreshTokenRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
        if (!refreshToken) {
          return res.status(401).json({ error: 'unauthorized' });
        }

        let tokenPayload: RefreshTokenPayload;
        try {
          tokenPayload = await verifyRefreshToken(refreshToken, config.jwtRefreshSecret);
        } catch {
          return res.status(401).json({ error: 'unauthorized' });
        }

        // Atomically rotate tokenVersion so a replayed refresh cookie cannot be reused.
        const rotated = await rotateRefreshTokenVersion(
          prisma,
          tokenPayload.userId,
          tokenPayload.tokenVersion,
        );

        if (!rotated) {
          return res.status(401).json({ error: 'unauthorized' });
        }

        const { accessToken, refreshToken: nextRefreshToken } = await issueSessionTokens(
          config,
          rotated,
        );

        res.cookie(REFRESH_COOKIE_NAME, nextRefreshToken, getRefreshCookieOptions(config));
        return res.status(200).json({ accessToken });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!hasValidOrigin(req, config)) {
        return res.status(403).json({ error: 'invalid_origin' });
      }

      const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
      clearRefreshCookie(res, config);

      let payload: RefreshTokenPayload | null = null;
      if (refreshToken) {
        try {
          payload = await verifyRefreshToken(refreshToken, config.jwtRefreshSecret);
        } catch {
          payload = null;
        }
      }
      if (payload) {
        await prisma.user.updateMany({
          where: { id: payload.userId, tokenVersion: payload.tokenVersion },
          data: { tokenVersion: { increment: 1 } },
        });
      }
      return res.status(200).json({ message: 'logged_out' });
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/me',
    authenticate(config),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const authReq = req as AuthenticatedRequest;
        const user = await prisma.user.findUnique({
          where: { id: authReq.user.userId },
          select: { id: true, email: true, role: true, clinicId: true, isActive: true },
        });
        if (!user || !user.isActive) {
          return res.status(401).json({ error: 'unauthorized' });
        }
        return res.status(200).json({
          user: { id: user.id, email: user.email, role: user.role, clinicId: user.clinicId },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  registerPasswordResetRoutes(router, passwordResetService);
  return router;
}
