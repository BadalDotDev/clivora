import { lookupManagedBookingResponseSchema, lookupManagedBookingSchema } from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { createPublicBookingManageRateLimiter } from '../middleware/public-rate-limit';
import type { createBookingManageService } from '../services/booking-manage.service';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { formatScheduleValidationDetails } from './schedule-errors';

type BookingManageService = Pick<
  ReturnType<typeof createBookingManageService>,
  'lookupBookingByManageToken'
>;

export function createPublicBookingManageRouter(bookingManageService: BookingManageService) {
  const router = Router();
  const manageLimiter = createPublicBookingManageRateLimiter();

  router.post(
    '/manage/lookup',
    manageLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = lookupManagedBookingSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }

        const result = await bookingManageService.lookupBookingByManageToken(parsed.data);
        return res.status(200).json(lookupManagedBookingResponseSchema.parse(result));
      } catch (error) {
        if (error instanceof PublicResourceNotFoundError) {
          return res.status(404).json({ error: 'not_found' });
        }
        next(error);
      }
    },
  );

  return router;
}
