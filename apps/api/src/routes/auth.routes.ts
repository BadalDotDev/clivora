import { loginSchema } from '@clivora/shared';
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { Config } from '../config';
import { prisma } from '../lib/prisma';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../services/jwt.service';
import { verifyPassword } from '../services/password.service';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { createLoginRateLimiter } from '../middleware/login-rate-limit';

const DUMMY_PASSWORD_HASH = '$2b$12$JACtLQc4QZa3pBPUokYQ1uHdEtMAcR5wLF/87W7yMTD6Cigf/mLbi';

const REFRESH_COOKIE_NAME = 'clivora_refresh_token';
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function getRefreshCookieOptions(config: Config) {
  return {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: config.nodeEnv === 'production' ? ('none' as const) : ('lax' as const),
    path: '/auth',
    maxAge: REFRESH_TOKEN_MAX_AGE,
  };
}

function hasValidOrigin(req: Request, config: Config): boolean {
  return req.get('origin') === config.webOrigin;
}

export function createAuthRouter(config: Config) {
  const router = Router();
  const loginRateLimiter = createLoginRateLimiter();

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

        const user = await prisma.user.findUnique({
          where: { email },
        });

        const passwordIsValid = await verifyPassword(
          password,
          user?.passwordHash ?? DUMMY_PASSWORD_HASH,
        );

        if (!user || !user.isActive || !passwordIsValid) {
          return res.status(401).json({
            error: 'invalid_credentials',
          });
        }

        const accessToken = await signAccessToken(
          {
            userId: user.id,
            role: user.role,
            clinicId: user.clinicId,
          },
          config.jwtSecret,
        );

        const refreshToken = await signRefreshToken(user.id, config.jwtRefreshSecret);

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

  router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Cookie-authenticated endpoints must reject unknown origins.
      if (!hasValidOrigin(req, config)) {
        return res.status(403).json({
          error: 'invalid_origin',
        });
      }

      const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

      if (!refreshToken) {
        return res.status(401).json({
          error: 'unauthorized',
        });
      }

      let tokenPayload;

      try {
        tokenPayload = await verifyRefreshToken(refreshToken, config.jwtRefreshSecret);
      } catch {
        return res.status(401).json({
          error: 'unauthorized',
        });
      }

      // Use the database as the source of truth for the user's current role.
      const user = await prisma.user.findUnique({
        where: {
          id: tokenPayload.userId,
        },
        select: {
          id: true,
          role: true,
          clinicId: true,
          isActive: true,
        },
      });

      if (!user || !user.isActive) {
        return res.status(401).json({
          error: 'unauthorized',
        });
      }

      const accessToken = await signAccessToken(
        {
          userId: user.id,
          role: user.role,
          clinicId: user.clinicId,
        },
        config.jwtSecret,
      );

      return res.status(200).json({
        accessToken,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', (req: Request, res: Response) => {
    if (!hasValidOrigin(req, config)) {
      return res.status(403).json({
        error: 'invalid_origin',
      });
    }

    const { httpOnly, secure, sameSite, path } = getRefreshCookieOptions(config);

    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly,
      secure,
      sameSite,
      path,
    });

    return res.status(200).json({
      message: 'logged_out',
    });
  });

  router.get(
    '/me',
    authenticate(config),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const authReq = req as AuthenticatedRequest;

        const user = await prisma.user.findUnique({
          where: {
            id: authReq.user.userId,
          },
          select: {
            id: true,
            email: true,
            role: true,
            clinicId: true,
            isActive: true,
          },
        });

        if (!user || !user.isActive) {
          return res.status(401).json({
            error: 'unauthorized',
          });
        }

        return res.status(200).json({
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

  return router;
}
