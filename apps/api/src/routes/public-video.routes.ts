import {
  patientVideoAuthSchema,
  videoJoinResponseSchema,
  videoRecoveryRequestResponseSchema,
  videoRecoveryRequestSchema,
  videoRecoveryVerifySchema,
  videoStatusResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicVideoJoinRateLimiter,
  createPublicVideoRecoveryRequestEmailRateLimiter,
  createPublicVideoRecoveryRequestIpRateLimiter,
  createPublicVideoRecoveryVerifyRateLimiter,
  createPublicVideoStatusRateLimiter,
} from '../middleware/video-rate-limit';
import type { createVideoConsultationService } from '../services/video-consultation.service';
import type { createVideoRecoveryService } from '../services/video-recovery.service';
import { formatScheduleValidationDetails } from './schedule-errors';
import { handleVideoError } from './video-consultation-errors';

type VideoService = ReturnType<typeof createVideoConsultationService>;
type RecoveryService = ReturnType<typeof createVideoRecoveryService>;

export function createPublicVideoRouter(service: VideoService, recoveryService: RecoveryService) {
  const router = Router();
  const statusLimiter = createPublicVideoStatusRateLimiter();
  const joinLimiter = createPublicVideoJoinRateLimiter();
  const recoveryReqIpLimiter = createPublicVideoRecoveryRequestIpRateLimiter();
  const recoveryReqEmailLimiter = createPublicVideoRecoveryRequestEmailRateLimiter();
  const recoveryVerifyLimiter = createPublicVideoRecoveryVerifyRateLimiter();

  router.post('/status', statusLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = patientVideoAuthSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }
      const result = await service.getPatientStatus(parsed.data);
      return res.status(200).json(videoStatusResponseSchema.parse(result));
    } catch (error) {
      handleVideoError(error, res, next);
    }
  });

  router.post('/join', joinLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = patientVideoAuthSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'validation_error',
          details: formatScheduleValidationDetails(parsed.error),
        });
      }
      const result = await service.joinAsPatient(parsed.data);
      return res.status(200).json(videoJoinResponseSchema.parse(result));
    } catch (error) {
      handleVideoError(error, res, next);
    }
  });

  router.post(
    '/recovery/request',
    recoveryReqIpLimiter,
    recoveryReqEmailLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = videoRecoveryRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await recoveryService.requestRecoveryOtp(parsed.data);
        return res.status(202).json(videoRecoveryRequestResponseSchema.parse(result));
      } catch (error) {
        handleVideoError(error, res, next);
      }
    },
  );

  router.post(
    '/recovery/verify',
    recoveryVerifyLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = videoRecoveryVerifySchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await recoveryService.verifyRecoveryOtp(parsed.data);
        return res.status(200).json(videoJoinResponseSchema.parse(result));
      } catch (error) {
        handleVideoError(error, res, next);
      }
    },
  );

  return router;
}
