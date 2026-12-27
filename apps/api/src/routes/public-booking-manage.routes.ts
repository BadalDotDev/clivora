import {
  cancelManagedBookingResponseSchema,
  cancelManagedBookingSchema,
  lookupManagedBookingResponseSchema,
  lookupManagedBookingSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicBookingCancelRateLimiter,
  createPublicBookingManageRateLimiter,
} from '../middleware/public-rate-limit';
import type { createBookingCancelService } from '../services/booking-cancel.service';
import type { createBookingManageService } from '../services/booking-manage.service';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  CancellationWindowClosedError,
} from '../services/booking.errors';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { formatScheduleValidationDetails } from './schedule-errors';

type BookingManageService = Pick<
  ReturnType<typeof createBookingManageService>,
  'lookupBookingByManageToken'
> &
  Pick<ReturnType<typeof createBookingCancelService>, 'cancelBookingByManageToken'>;

function handleManageError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof PublicResourceNotFoundError) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (error instanceof BookingAlreadyCancelledError) {
    res.status(409).json({ error: 'booking_already_cancelled' });
    return;
  }
  if (error instanceof BookingNotCancellableError) {
    res.status(409).json({ error: 'booking_not_cancellable' });
    return;
  }
  if (error instanceof CancellationWindowClosedError) {
    res.status(409).json({ error: 'cancellation_window_closed' });
    return;
  }
  next(error);
}

export function createPublicBookingManageRouter(bookingManageService: BookingManageService) {
  const router = Router();
  const manageLimiter = createPublicBookingManageRateLimiter();
  const cancelLimiter = createPublicBookingCancelRateLimiter();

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
        handleManageError(error, res, next);
      }
    },
  );

  router.post(
    '/manage/cancel',
    cancelLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = cancelManagedBookingSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }

        const result = await bookingManageService.cancelBookingByManageToken(parsed.data);
        return res.status(200).json(cancelManagedBookingResponseSchema.parse(result));
      } catch (error) {
        handleManageError(error, res, next);
      }
    },
  );

  return router;
}
