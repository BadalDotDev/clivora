import {
  confirmBookingResponseSchema,
  confirmBookingSchema,
  requestBookingOtpResponseSchema,
  requestBookingOtpSchema,
  verifyBookingOtpResponseSchema,
  verifyBookingOtpSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicBookingConfirmRateLimiter,
  createPublicOtpEmailRateLimiter,
  createPublicOtpRequestRateLimiter,
  createPublicOtpVerifyRateLimiter,
} from '../middleware/public-rate-limit';
import type { createBookingConfirmService } from '../services/booking-confirm.service';
import type { createBookingOtpService } from '../services/booking-otp.service';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
  InvalidOtpError,
  OtpAttemptsExceededError,
  OtpDeliveryError,
  OtpExpiredError,
  OtpRequiredError,
  OtpResendCooldownError,
  PaymentRequiredError,
} from '../services/booking.errors';
import { OtpConfigurationError } from '../services/otp-crypto';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { formatScheduleValidationDetails } from './schedule-errors';

type BookingOtpService = ReturnType<typeof createBookingOtpService>;
type BookingConfirmService = ReturnType<typeof createBookingConfirmService>;

function handleBookingError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof PublicResourceNotFoundError) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (error instanceof HoldExpiredError) {
    res.status(409).json({ error: 'hold_expired' });
    return;
  }
  if (error instanceof HoldNotActiveError) {
    res.status(409).json({ error: 'hold_not_active' });
    return;
  }
  if (error instanceof BookingAlreadyConfirmedError) {
    res.status(409).json({ error: 'booking_already_confirmed' });
    return;
  }
  if (error instanceof PaymentRequiredError) {
    res.status(409).json({ error: 'payment_required' });
    return;
  }
  if (error instanceof OtpRequiredError) {
    res.status(403).json({ error: 'otp_required' });
    return;
  }
  if (error instanceof InvalidOtpError) {
    res.status(400).json({ error: 'invalid_otp' });
    return;
  }
  if (error instanceof OtpExpiredError) {
    res.status(400).json({ error: 'otp_expired' });
    return;
  }
  if (error instanceof OtpAttemptsExceededError) {
    res.status(429).json({ error: 'otp_attempts_exceeded' });
    return;
  }
  if (error instanceof OtpResendCooldownError) {
    res.status(429).json({ error: 'otp_cooldown' });
    return;
  }
  if (error instanceof OtpDeliveryError) {
    res.status(503).json({ error: 'email_delivery_unavailable' });
    return;
  }
  if (error instanceof OtpConfigurationError) {
    res.status(503).json({ error: 'otp_unavailable' });
    return;
  }
  next(error);
}

export function createPublicBookingsRouter(
  bookingOtpService: BookingOtpService,
  bookingConfirmService: BookingConfirmService,
) {
  const router = Router();
  const otpRequestLimiter = createPublicOtpRequestRateLimiter();
  const otpEmailLimiter = createPublicOtpEmailRateLimiter();
  const otpVerifyLimiter = createPublicOtpVerifyRateLimiter();
  const confirmLimiter = createPublicBookingConfirmRateLimiter();

  router.post(
    '/otp/request',
    otpRequestLimiter,
    otpEmailLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = requestBookingOtpSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await bookingOtpService.requestBookingOtp(parsed.data);
        return res.status(200).json(requestBookingOtpResponseSchema.parse(result));
      } catch (error) {
        handleBookingError(error, res, next);
      }
    },
  );

  router.post(
    '/otp/verify',
    otpVerifyLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = verifyBookingOtpSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await bookingOtpService.verifyBookingOtp(parsed.data);
        return res.status(200).json(verifyBookingOtpResponseSchema.parse(result));
      } catch (error) {
        handleBookingError(error, res, next);
      }
    },
  );

  router.post(
    '/confirm',
    confirmLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = confirmBookingSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await bookingConfirmService.confirmPayAtClinicBooking(parsed.data);
        return res.status(201).json(confirmBookingResponseSchema.parse(result));
      } catch (error) {
        handleBookingError(error, res, next);
      }
    },
  );

  return router;
}
