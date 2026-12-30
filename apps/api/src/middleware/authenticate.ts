import type { NextFunction, Request, Response } from 'express';
import type { Config } from '../config';
import { verifyAccessToken } from '../services/jwt.service';
import type { UserRole as UserRoleType } from '../../generated/prisma/enums';

export type AuthenticatedUser = {
  userId: string;
  role: UserRoleType;
  clinicId: string | null;
  tokenVersion?: number;
};

export type AuthUserState = {
  id: string;
  role: UserRoleType;
  clinicId: string | null;
  isActive: boolean;
  tokenVersion: number;
};

export type AuthUserLookup = (userId: string) => Promise<AuthUserState | null>;

export type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

export type AuthenticateOptions = {
  userLookup?: AuthUserLookup;
};

export function authenticate(config: Config, options?: AuthenticateOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    const token = authorization.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    let claims: AuthenticatedUser;
    try {
      claims = await verifyAccessToken(token, config.jwtSecret);
    } catch {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    const userLookup =
      options?.userLookup ?? (req.app.locals.authUserLookup as AuthUserLookup | undefined);
    if (!userLookup) {
      // Fail closed in production so deactivated or revoked accounts cannot bypass checks.
      if (config.nodeEnv === 'production') {
        res.status(500).json({ error: 'internal_error' });
        return;
      }
      (req as AuthenticatedRequest).user = claims;
      next();
      return;
    }

    if (claims.tokenVersion === undefined) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    try {
      const dbUser = await userLookup(claims.userId);
      if (!dbUser || !dbUser.isActive || dbUser.tokenVersion !== claims.tokenVersion) {
        res.status(401).json({ error: 'unauthorized' });
        return;
      }
      (req as AuthenticatedRequest).user = {
        userId: dbUser.id,
        role: dbUser.role,
        clinicId: dbUser.clinicId,
        tokenVersion: dbUser.tokenVersion,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
