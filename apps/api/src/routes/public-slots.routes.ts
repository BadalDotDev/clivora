import {
  createPublicHoldSchema,
  holdOwnershipSchema,
  publicHoldIdParamSchema,
  publicHoldWithTokenResponseSchema,
  publicSlotsQuerySchema,
  publicSlotsResponseSchema,
  releasePublicHoldResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicHoldRateLimiter,
  createPublicHoldTargetRateLimiter,
  createPublicSlotsRateLimiter,
} from '../middleware/login-rate-limit';
import { createPublicHoldReleaseRateLimiter } from '../middleware/public-rate-limit';
import {
  HoldNotReleasableError,
  PublicResourceNotFoundError,
  SlotUnavailableError,
  type createSlotHoldService,
} from '../services/slot-hold.service';
import { formatScheduleValidationDetails } from './schedule-errors';

type SlotHoldService = ReturnType<typeof createSlotHoldService>;

export function createPublicSlotsRouter(slotHoldService: SlotHoldService) {
  const router = Router();
  const slotsRateLimiter = createPublicSlotsRateLimiter();
  const holdRateLimiter = createPublicHoldRateLimiter();
  const holdTargetRateLimiter = createPublicHoldTargetRateLimiter();
  const holdReleaseRateLimiter = createPublicHoldReleaseRateLimiter();

  router.get(
    '/slots',
    slotsRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = publicSlotsQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }

        const result = await slotHoldService.listPublicSlots(parsed.data);
        return res.status(200).json(publicSlotsResponseSchema.parse(result));
      } catch (error) {
        if (error instanceof PublicResourceNotFoundError) {
          return res.status(404).json({ error: 'not_found' });
        }

        next(error);
      }
    },
  );

  router.post(
    '/holds',
    holdRateLimiter,
    holdTargetRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = createPublicHoldSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }

        const result = await slotHoldService.createTemporaryHold(parsed.data);
        return res.status(201).json(publicHoldWithTokenResponseSchema.parse(result));
      } catch (error) {
        if (error instanceof PublicResourceNotFoundError) {
          return res.status(404).json({ error: 'not_found' });
        }
        if (error instanceof SlotUnavailableError) {
          return res.status(409).json({ error: 'slot_unavailable' });
        }

        next(error);
      }
    },
  );

  router.post(
    '/holds/:holdId/release',
    holdReleaseRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsedParams = publicHoldIdParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsedParams.error),
          });
        }

        const parsedBody = holdOwnershipSchema.safeParse(req.body);
        if (!parsedBody.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsedBody.error),
          });
        }

        const result = await slotHoldService.releaseTemporaryHold(
          parsedParams.data.holdId,
          parsedBody.data.holdToken,
        );
        return res.status(200).json(releasePublicHoldResponseSchema.parse(result));
      } catch (error) {
        if (error instanceof PublicResourceNotFoundError) {
          return res.status(404).json({ error: 'not_found' });
        }
        if (error instanceof HoldNotReleasableError) {
          return res.status(409).json({ error: 'hold_not_releasable' });
        }

        next(error);
      }
    },
  );

  return router;
}
