import {
  createClinicClosureSchema,
  timeOffCreatedResponseSchema,
  timeOffIdParamSchema,
  timeOffListResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import type { createTimeOffService } from '../services/time-off.service';
import {
  formatScheduleValidationDetails,
  getAuthenticatedUser,
  handleScheduleError,
  requireClinicContext,
} from './schedule-errors';

type TimeOffService = ReturnType<typeof createTimeOffService>;

export function createClinicClosuresRouter(config: Config, timeOffService: TimeOffService) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('clinic_admin'), requireClinicContext);

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const timeOffs = await timeOffService.listClinicClosures(clinicId);
      return res.status(200).json(timeOffListResponseSchema.parse({ timeOffs }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsed = createClinicClosureSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }

      const result = await timeOffService.createClinicClosure(clinicId, userId, parsed.data);
      return res.status(201).json(timeOffCreatedResponseSchema.parse(result));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsed = timeOffIdParamSchema.safeParse(req.params);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }

      await timeOffService.deleteClinicClosure(clinicId, parsed.data.id, userId);
      return res.status(204).send();
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  return router;
}
