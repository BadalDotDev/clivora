import { clinicIdParamSchema, createClinicSchema, updateClinicSchema } from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import {
  ClinicNotFoundError,
  ClinicSlugConflictError,
  type createClinicService,
} from '../services/clinic.service';

type ClinicService = ReturnType<typeof createClinicService>;

export function createPlatformClinicRouter(config: Config, clinicService: ClinicService) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('platform_admin'));

  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createClinicSchema.safeParse(req.body);

      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const clinic = await clinicService.createClinic(parsed.data);

      return res.status(201).json({ clinic });
    } catch (error) {
      if (error instanceof ClinicSlugConflictError) {
        return res.status(409).json({
          error: 'clinic_slug_already_exists',
        });
      }

      next(error);
    }
  });

  router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const clinics = await clinicService.listClinics();

      return res.status(200).json({ clinics });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedParams = clinicIdParamSchema.safeParse(req.params);

      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: parsedParams.error.flatten().fieldErrors,
        });
      }

      const parsedBody = updateClinicSchema.safeParse(req.body);

      if (!parsedBody.success) {
        const flattened = parsedBody.error.flatten();
        const details =
          flattened.formErrors.length > 0
            ? { ...flattened.fieldErrors, _form: flattened.formErrors }
            : flattened.fieldErrors;

        return res.status(400).json({
          error: 'validation_error',
          details,
        });
      }

      const clinic = await clinicService.updateClinic(parsedParams.data.id, parsedBody.data);

      return res.status(200).json({ clinic });
    } catch (error) {
      if (error instanceof ClinicNotFoundError) {
        return res.status(404).json({
          error: 'clinic_not_found',
        });
      }

      if (error instanceof ClinicSlugConflictError) {
        return res.status(409).json({
          error: 'clinic_slug_already_exists',
        });
      }

      next(error);
    }
  });

  return router;
}
