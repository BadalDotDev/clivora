import {
  publicClinicDetailResponseSchema,
  publicClinicListQuerySchema,
  publicClinicListResponseSchema,
  publicClinicSlugParamSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { createPublicCatalogRateLimiter } from '../middleware/public-rate-limit';
import type { createPublicCatalogService } from '../services/public-catalog.service';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { formatScheduleValidationDetails } from './schedule-errors';

type PublicCatalogService = ReturnType<typeof createPublicCatalogService>;

export function createPublicCatalogRouter(publicCatalogService: PublicCatalogService) {
  const router = Router();
  const catalogRateLimiter = createPublicCatalogRateLimiter();

  router.get(
    '/clinics',
    catalogRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsedQuery = publicClinicListQuerySchema.safeParse(req.query);
        if (!parsedQuery.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsedQuery.error),
          });
        }
        const result = await publicCatalogService.searchPublicClinics(parsedQuery.data);
        return res.status(200).json(publicClinicListResponseSchema.parse(result));
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/clinics/:slug',
    catalogRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = publicClinicSlugParamSchema.safeParse(req.params);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }

        const clinic = await publicCatalogService.getPublicClinicBySlug(parsed.data.slug);
        return res.status(200).json(publicClinicDetailResponseSchema.parse({ clinic }));
      } catch (error) {
        if (error instanceof PublicResourceNotFoundError) {
          return res.status(404).json({ error: 'not_found' });
        }

        next(error);
      }
    },
  );

  return router;
}
