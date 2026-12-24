import { clinicResponseSchema, updateClinicSettingsSchema } from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { z } from 'zod';
import type { Config } from '../config';
import { authenticate, type AuthenticatedRequest } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import type { createClinicSettingsService } from '../services/clinic-settings.service';
import { ClinicNotFoundError } from '../services/clinic.service';

type ClinicSettingsService = ReturnType<typeof createClinicSettingsService>;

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

export function createClinicSettingsRouter(
  config: Config,
  clinicSettingsService: ClinicSettingsService,
) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('clinic_admin'), requireClinicContext);

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const clinic = await clinicSettingsService.getClinicSettings(clinicId);
      const response = clinicResponseSchema.parse({ clinic });

      return res.status(200).json(response);
    } catch (error) {
      if (error instanceof ClinicNotFoundError) {
        return res.status(404).json({ error: 'clinic_not_found' });
      }

      next(error);
    }
  });

  router.patch('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clinicId = getAuthenticatedClinicId(req);
      if (!clinicId) {
        return res.status(403).json({ error: 'forbidden' });
      }

      const parsedBody = updateClinicSettingsSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatValidationDetails(parsedBody.error),
        });
      }

      const clinic = await clinicSettingsService.updateClinicSettings(clinicId, parsedBody.data);
      const response = clinicResponseSchema.parse({ clinic });

      return res.status(200).json(response);
    } catch (error) {
      if (error instanceof ClinicNotFoundError) {
        return res.status(404).json({ error: 'clinic_not_found' });
      }

      next(error);
    }
  });

  return router;
}
