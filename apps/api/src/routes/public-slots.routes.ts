import {
  createPublicHoldSchema,
  publicHoldResponseSchema,
  publicSlotsQuerySchema,
  publicSlotsResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicHoldRateLimiter,
  createPublicHoldTargetRateLimiter,
  createPublicSlotsRateLimiter,
} from '../middleware/login-rate-limit';
import {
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

        const hold = await slotHoldService.createTemporaryHold(parsed.data);
        return res.status(201).json(publicHoldResponseSchema.parse({ hold }));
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

  return router;
}
