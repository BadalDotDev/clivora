import {
  clinicAppointmentIdParamSchema,
  videoEndResponseSchema,
  videoJoinResponseSchema,
  videoStatusResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Config } from '../config';
import { authenticate } from '../middleware/authenticate';
import { authorizeRoles } from '../middleware/authorize-roles';
import { createDoctorVideoJoinRateLimiter } from '../middleware/video-rate-limit';
import type { createVideoConsultationService } from '../services/video-consultation.service';
import {
  formatScheduleValidationDetails,
  getAuthenticatedUser,
  requireClinicContext,
} from './schedule-errors';
import { handleVideoError } from './video-consultation-errors';

type VideoService = ReturnType<typeof createVideoConsultationService>;

export function createDoctorVideoRouter(config: Config, service: VideoService) {
  const router = Router();
  const joinLimiter = createDoctorVideoJoinRateLimiter();
  router.use(authenticate(config), authorizeRoles('doctor'), requireClinicContext);

  router.get('/appointments/:id/video', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, clinicId } = getAuthenticatedUser(req);
      if (!clinicId) return res.status(403).json({ error: 'forbidden' });
      const parsed = clinicAppointmentIdParamSchema.safeParse(req.params);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }
      const result = await service.getDoctorStatus(clinicId, userId, parsed.data.id);
      return res.status(200).json(videoStatusResponseSchema.parse(result));
    } catch (error) {
      handleVideoError(error, res, next);
    }
  });

  router.post(
    '/appointments/:id/video/join',
    joinLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });
        const parsed = clinicAppointmentIdParamSchema.safeParse(req.params);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await service.joinAsDoctor(clinicId, userId, parsed.data.id);
        return res.status(200).json(videoJoinResponseSchema.parse(result));
      } catch (error) {
        handleVideoError(error, res, next);
      }
    },
  );

  router.post(
    '/appointments/:id/video/end',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { userId, clinicId } = getAuthenticatedUser(req);
        if (!clinicId) return res.status(403).json({ error: 'forbidden' });
        const parsed = clinicAppointmentIdParamSchema.safeParse(req.params);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await service.endAsDoctor(clinicId, userId, parsed.data.id);
        return res.status(200).json(videoEndResponseSchema.parse(result));
      } catch (error) {
        handleVideoError(error, res, next);
      }
    },
  );

  return router;
}
