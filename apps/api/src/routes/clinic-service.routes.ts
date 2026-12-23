import {
  createServiceSchema,
  serviceIdParamSchema,
  serviceListResponseSchema,
  serviceResponseSchema,
  updateServiceSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { z } from 'zod';
import type { Config } from '../config';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import {
  ServiceNotFoundError,
  ServiceVisitTypeConflictError,
  type createServiceService,
} from '../services/service.service';

type ServiceService = ReturnType<typeof createServiceService>;

function getAuthenticatedClinicId(req: Request): string | null {
  return (req as AuthenticatedRequest).user?.clinicId ?? null;
}

function requireClinicContext(req: Request, res: Response, next: NextFunction): void {
  if (!getAuthenticatedClinicId(req)) {
    res.status(403).json({ error: 'forbidden' });
    return;
  }

  next();
}

function formatValidationDetails(error: z.ZodError): Record<string, string[]> {
  const flattened = error.flatten();
  const fieldErrors: Record<string, string[]> = {};

  for (const [key, value] of Object.entries(flattened.fieldErrors)) {
    if (Array.isArray(value) && value.length > 0) {
      fieldErrors[key] = value;
    }
  }

  if (flattened.formErrors.length > 0) {
    fieldErrors._form = [...(fieldErrors._form ?? []), ...flattened.formErrors];
  }

  return fieldErrors;
}

export function createClinicServiceRouter(config: Config, serviceService: ServiceService) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('clinic_admin'), requireClinicContext);

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const services = await serviceService.listServices(clinicId);
      const response = serviceListResponseSchema.parse({ services });

      return res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsed = createServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsed.error),
        });
      }

      const service = await serviceService.createService(clinicId, parsed.data);
      const response = serviceResponseSchema.parse({ service });

      return res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsedParams = serviceIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedParams.error),
        });
      }

      const parsedBody = updateServiceSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedBody.error),
        });
      }

      const service = await serviceService.updateService(
        clinicId,
        parsedParams.data.id,
        parsedBody.data,
      );
      const response = serviceResponseSchema.parse({ service });

      return res.status(200).json(response);
    } catch (error) {
      if (error instanceof ServiceNotFoundError) {
        return res.status(404).json({
          error: 'service_not_found',
        });
      }

      if (error instanceof ServiceVisitTypeConflictError) {
        return res.status(409).json({
          error: 'service_visit_type_conflict',
        });
      }

      next(error);
    }
  });

  return router;
}
