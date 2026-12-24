import {
  availabilityListResponseSchema,
  createDoctorTimeOffSchema,
  doctorIdParamSchema,
  doctorTimeOffParamSchema,
  replaceAvailabilitySchema,
  timeOffCreatedResponseSchema,
  timeOffListResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import type { createAvailabilityService } from '../services/availability.service';
import type { createTimeOffService } from '../services/time-off.service';
import {
  formatScheduleValidationDetails,
  getAuthenticatedUser,
  handleScheduleError,
  requireClinicContext,
} from './schedule-errors';

type AvailabilityService = ReturnType<typeof createAvailabilityService>;
type TimeOffService = ReturnType<typeof createTimeOffService>;

export function createClinicScheduleRouter(
  config: Config,
  availabilityService: AvailabilityService,
  timeOffService: TimeOffService,
) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('clinic_admin'), requireClinicContext);

  router.get('/:id/availability', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsedParams = doctorIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsedParams.error),
        });
      }

      const rules = await availabilityService.listAvailability(clinicId, parsedParams.data.id);
      return res.status(200).json(availabilityListResponseSchema.parse({ rules }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.put('/:id/availability', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsedParams = doctorIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsedParams.error),
        });
      }

      const parsedBody = replaceAvailabilitySchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsedBody.error),
        });
      }

      const rules = await availabilityService.replaceAvailability(
        clinicId,
        parsedParams.data.id,
        userId,
        parsedBody.data,
      );
      return res.status(200).json(availabilityListResponseSchema.parse({ rules }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.get('/:id/time-off', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsedParams = doctorIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsedParams.error),
        });
      }

      const timeOffs = await timeOffService.listDoctorTimeOff(clinicId, parsedParams.data.id);
      return res.status(200).json(timeOffListResponseSchema.parse({ timeOffs }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.post('/:id/time-off', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsedParams = doctorIdParamSchema.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsedParams.error),
        });
      }

      const parsedBody = createDoctorTimeOffSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsedBody.error),
        });
      }

      const result = await timeOffService.createDoctorTimeOff(
        clinicId,
        parsedParams.data.id,
        userId,
        parsedBody.data,
      );
      return res.status(201).json(timeOffCreatedResponseSchema.parse(result));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.delete(
    '/:id/time-off/:timeOffId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });

        const parsedParams = doctorTimeOffParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsedParams.error),
          });
        }

        await timeOffService.deleteDoctorTimeOff(
          clinicId,
          parsedParams.data.id,
          parsedParams.data.timeOffId,
          userId,
        );
        return res.status(204).send();
      } catch (error) {
        handleScheduleError(error, res, next);
      }
    },
  );

  return router;
}
