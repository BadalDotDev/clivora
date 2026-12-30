import { createHash, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import type { createMaintenanceCleanupService } from '../services/maintenance-cleanup.service';

type MaintenanceService = Pick<ReturnType<typeof createMaintenanceCleanupService>, 'runCleanup'>;

const ZERO_DIGEST = Buffer.alloc(32);

function extractBearerToken(header: string | undefined): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function isValidMaintenanceToken(supplied: string | null, expected: string): boolean {
  const expectedDigest = createHash('sha256').update(expected).digest();
  const suppliedDigest = supplied ? createHash('sha256').update(supplied).digest() : ZERO_DIGEST;
  const matches = timingSafeEqual(expectedDigest, suppliedDigest);
  return supplied !== null && matches;
}

export function createMaintenanceRouter(config: Config, service: MaintenanceService) {
  const router = Router();

  router.post('/cleanup', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const configuredToken = config.maintenanceToken?.trim();
      if (!configuredToken) {
        return res.status(503).json({ error: 'maintenance_unavailable' });
      }

      const supplied = extractBearerToken(req.headers.authorization);
      if (!isValidMaintenanceToken(supplied, configuredToken)) {
        return res.status(401).json({ error: 'unauthorized' });
      }

      await service.runCleanup();
      return res.status(200).json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
