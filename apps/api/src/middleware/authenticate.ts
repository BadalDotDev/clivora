import type { NextFunction, Request, Response } from 'express';
import type { Config } from '../config';
import { verifyAccessToken } from '../services/jwt.service';
import type { UserRole as UserRoleType } from '../../generated/prisma/enums';

export type AuthenticatedUser = {
  userId: string;
  role: UserRoleType;
  clinicId: string | null;
};

export type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

export function authenticate(config: Config) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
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

      const user = await verifyAccessToken(token, config.jwtSecret);

      (req as AuthenticatedRequest).user = user;

      next();
    } catch {
      res.status(401).json({ error: 'unauthorized' });
    }
  };
}
