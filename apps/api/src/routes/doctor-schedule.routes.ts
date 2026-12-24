import {
  availabilityListResponseSchema,
  createDoctorTimeOffSchema,
  doctorAssignedBranchesResponseSchema,
  replaceAvailabilitySchema,
  timeOffCreatedResponseSchema,
  timeOffIdParamSchema,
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

export function createDoctorScheduleRouter(
  config: Config,
  availabilityService: AvailabilityService,
  timeOffService: TimeOffService,
) {
  const router = Router();

  router.use(authenticate(config), authorizeRoles('doctor'), requireClinicContext);

  router.get('/branches', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const doctorId = await availabilityService.resolveDoctorIdForUser(clinicId, userId);
      const branches = await availabilityService.listAssignedBranches(clinicId, doctorId);
      return res.status(200).json(doctorAssignedBranchesResponseSchema.parse({ branches }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.get('/availability', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const doctorId = await availabilityService.resolveDoctorIdForUser(clinicId, userId);
      const rules = await availabilityService.listAvailability(clinicId, doctorId);
      return res.status(200).json(availabilityListResponseSchema.parse({ rules }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.put('/availability', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsed = replaceAvailabilitySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }

      const doctorId = await availabilityService.resolveDoctorIdForUser(clinicId, userId);
      const rules = await availabilityService.replaceAvailability(
        clinicId,
        doctorId,
        userId,
        parsed.data,
      );
      return res.status(200).json(availabilityListResponseSchema.parse({ rules }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.get('/time-off', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const doctorId = await availabilityService.resolveDoctorIdForUser(clinicId, userId);
      const [timeOffs, clinicTimezone] = await Promise.all([
        timeOffService.listDoctorTimeOff(clinicId, doctorId),
        timeOffService.getClinicTimezone(clinicId),
      ]);
      return res.status(200).json(timeOffListResponseSchema.parse({ timeOffs, clinicTimezone }));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.post('/time-off', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });

      const parsed = createDoctorTimeOffSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }

      const doctorId = await availabilityService.resolveDoctorIdForUser(clinicId, userId);
      const result = await timeOffService.createDoctorTimeOff(
        clinicId,
        doctorId,
        userId,
        parsed.data,
      );
      return res.status(201).json(timeOffCreatedResponseSchema.parse(result));
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  router.delete('/time-off/:id', async (req: Request, res: Response, next: NextFunction) => {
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

      const doctorId = await availabilityService.resolveDoctorIdForUser(clinicId, userId);
      await timeOffService.deleteDoctorTimeOff(clinicId, doctorId, parsed.data.id, userId);
      return res.status(204).send();
    } catch (error) {
      handleScheduleError(error, res, next);
    }
  });

  return router;
}
