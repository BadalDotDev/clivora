import {
  cancelManagedBookingResponseSchema,
  cancelManagedBookingSchema,
  lookupManagedBookingResponseSchema,
  lookupManagedBookingSchema,
  rescheduleManagedBookingResponseSchema,
  rescheduleManagedBookingSchema,
  rescheduleSlotsRequestSchema,
  rescheduleSlotsResponseSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicBookingCancelRateLimiter,
  createPublicBookingManageRateLimiter,
  createPublicBookingRescheduleRateLimiter,
  createPublicBookingRescheduleSlotsRateLimiter,
} from '../middleware/public-rate-limit';
import type { createBookingCancelService } from '../services/booking-cancel.service';
import type { createBookingManageService } from '../services/booking-manage.service';
import type { createBookingRescheduleService } from '../services/booking-reschedule.service';
import {
  BookingAlreadyCancelledError,
  BookingNotCancellableError,
  BookingNotReschedulableError,
  CancellationWindowClosedError,
  RescheduleConflictError,
  RescheduleWindowClosedError,
} from '../services/booking.errors';
import { PublicResourceNotFoundError, SlotUnavailableError } from '../services/slot-hold.helpers';
import { formatScheduleValidationDetails } from './schedule-errors';

type BookingManageService = Pick<
  ReturnType<typeof createBookingManageService>,
  'lookupBookingByManageToken'
> &
  Pick<ReturnType<typeof createBookingCancelService>, 'cancelBookingByManageToken'> &
  Pick<
    ReturnType<typeof createBookingRescheduleService>,
    'listRescheduleSlots' | 'rescheduleBookingByManageToken'
  >;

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
  if (error instanceof BookingNotReschedulableError) {
    res.status(409).json({ error: 'booking_not_reschedulable' });
    return;
  }
  if (error instanceof RescheduleWindowClosedError) {
    res.status(409).json({ error: 'reschedule_window_closed' });
    return;
  }
  if (error instanceof RescheduleConflictError) {
    res.status(409).json({ error: 'reschedule_conflict' });
    return;
  }
  if (error instanceof SlotUnavailableError) {
    res.status(409).json({ error: 'slot_unavailable' });
    return;
  }
  next(error);
}

export function createPublicBookingManageRouter(bookingManageService: BookingManageService) {
  const router = Router();
  const manageLimiter = createPublicBookingManageRateLimiter();
  const cancelLimiter = createPublicBookingCancelRateLimiter();
  const rescheduleSlotsLimiter = createPublicBookingRescheduleSlotsRateLimiter();
  const rescheduleLimiter = createPublicBookingRescheduleRateLimiter();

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

  router.post(
    '/manage/reschedule-slots',
    rescheduleSlotsLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = rescheduleSlotsRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }

        const result = await bookingManageService.listRescheduleSlots(parsed.data);
        return res.status(200).json(rescheduleSlotsResponseSchema.parse(result));
      } catch (error) {
        handleManageError(error, res, next);
      }
    },
  );

  router.post(
    '/manage/reschedule',
    rescheduleLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = rescheduleManagedBookingSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }

        const result = await bookingManageService.rescheduleBookingByManageToken(parsed.data);
        return res.status(200).json(rescheduleManagedBookingResponseSchema.parse(result));
      } catch (error) {
        handleManageError(error, res, next);
      }
    },
  );

  return router;
}
