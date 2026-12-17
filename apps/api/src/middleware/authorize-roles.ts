import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../../generated/prisma/enums';
import type { AuthenticatedRequest } from './authenticate';

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authReq = req as AuthenticatedRequest;

    // Authentication middleware must run before this middleware.
    if (!authReq.user) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    // Check whether the authenticated user's role is permitted.
    if (!allowedRoles.includes(authReq.user.role)) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }

    next();
  };
}
