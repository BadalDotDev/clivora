import { loginSchema } from '@clivora/shared';
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { Config } from '../config';
import { prisma } from '../lib/prisma';
import { signAccessToken } from '../services/jwt.service';
import { verifyPassword } from '../services/password.service';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { createLoginRateLimiter } from '../middleware/login-rate-limit';

const DUMMY_PASSWORD_HASH = '$2b$12$JACtLQc4QZa3pBPUokYQ1uHdEtMAcR5wLF/87W7yMTD6Cigf/mLbi';

export function createAuthRouter(config: Config) {
  const router = Router();
  const loginRateLimiter = createLoginRateLimiter();

  router.post(
    '/login',
    loginRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        // 1. Validate the incoming request body.
        const parsed = loginSchema.safeParse(req.body);

        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: parsed.error.flatten().fieldErrors,
          });
        }

        const { email, password } = parsed.data;

        // 2. Find the user by their normalized email.
        const user = await prisma.user.findUnique({
          where: { email },
        });

        // 3. Always perform password verification.
        // Use a dummy hash when the account doesn't exist.
        const passwordIsValid = await verifyPassword(
          password,
          user?.passwordHash ?? DUMMY_PASSWORD_HASH,
        );

        // 4. Reject missing, inactive, or incorrectly authenticated users.
        if (!user || !user.isActive || !passwordIsValid) {
          return res.status(401).json({
            error: 'invalid_credentials',
          });
        }

        // 5. Generate an access token.
        const accessToken = await signAccessToken(
          {
            userId: user.id,
            role: user.role,
            clinicId: user.clinicId,
          },
          config.jwtSecret,
        );

        // 6. Return the token and safe user information.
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

  router.get(
    '/me',
    authenticate(config),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const authReq = req as AuthenticatedRequest;

        // Fetch the latest user state from the database.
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

        // Reject deleted or deactivated accounts.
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
