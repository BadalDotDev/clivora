import {
  historyOtpRequestResponseSchema,
  historyOtpRequestSchema,
  historyOtpVerifySchema,
  historyVerifyResponseSchema,
  lookupManagedBookingSchema,
  managedPostConsultationResponseSchema,
  submitFeedbackResponseSchema,
  submitFeedbackSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicHistoryEmailRequestRateLimiter,
  createPublicHistoryEmailVerifyRateLimiter,
  createPublicHistoryRequestRateLimiter,
  createPublicHistoryVerifyRateLimiter,
  createPublicPostConsultationRateLimiter,
} from '../middleware/post-consultation-rate-limit';
import type { createBookingHistoryService } from '../services/booking-history.service';
import {
  FeedbackAlreadySubmittedError,
  FeedbackNotAllowedError,
  HistoryOtpInvalidError,
  PrescriptionNotFoundError,
} from '../services/post-consultation.helpers';
import type { createPublicPostConsultationService } from '../services/public-post-consultation.service';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { formatScheduleValidationDetails } from './schedule-errors';

type PublicPostConsultationService = ReturnType<typeof createPublicPostConsultationService>;
type BookingHistoryService = ReturnType<typeof createBookingHistoryService>;

function handlePublicError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof PublicResourceNotFoundError || error instanceof PrescriptionNotFoundError) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (error instanceof FeedbackAlreadySubmittedError) {
    res.status(409).json({ error: 'feedback_already_submitted' });
    return;
  }
  if (error instanceof FeedbackNotAllowedError) {
    res.status(409).json({ error: 'feedback_not_allowed' });
    return;
  }
  if (error instanceof HistoryOtpInvalidError) {
    res.status(401).json({ error: 'invalid_or_expired_otp' });
    return;
  }
  next(error);
}

export function createPublicPostConsultationRouter(
  postService: PublicPostConsultationService,
  historyService: BookingHistoryService,
) {
  const router = Router();
  const postLimiter = createPublicPostConsultationRateLimiter();
  const historyReqLimiter = createPublicHistoryRequestRateLimiter();
  const historyEmailReqLimiter = createPublicHistoryEmailRequestRateLimiter();
  const historyVerifyLimiter = createPublicHistoryVerifyRateLimiter();
  const historyEmailVerifyLimiter = createPublicHistoryEmailVerifyRateLimiter();

  router.use(
    ['/manage/post-consultation', '/manage/prescription', '/manage/feedback', '/history'],
    (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    },
  );

  router.post(
    '/manage/post-consultation',
    postLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = lookupManagedBookingSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await postService.getManagedPostConsultation(parsed.data);
        return res.status(200).json(managedPostConsultationResponseSchema.parse(result));
      } catch (error) {
        handlePublicError(error, res, next);
      }
    },
  );

  router.post(
    '/manage/prescription/pdf',
    postLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = lookupManagedBookingSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const { bookingReference, buffer } = await postService.getManagedPrescriptionPdf(
          parsed.data,
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="prescription-${bookingReference}.pdf"`,
        );
        res.setHeader('Content-Length', String(buffer.length));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).send(buffer);
      } catch (error) {
        handlePublicError(error, res, next);
      }
    },
  );

  router.post(
    '/manage/feedback',
    postLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = submitFeedbackSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await postService.submitFeedback(parsed.data);
        return res.status(201).json(submitFeedbackResponseSchema.parse(result));
      } catch (error) {
        handlePublicError(error, res, next);
      }
    },
  );

  router.post(
    '/history/request',
    historyReqLimiter,
    historyEmailReqLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = historyOtpRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await historyService.requestHistoryOtp(parsed.data);
        return res.status(202).json(historyOtpRequestResponseSchema.parse(result));
      } catch (error) {
        handlePublicError(error, res, next);
      }
    },
  );

  router.post(
    '/history/verify',
    historyVerifyLimiter,
    historyEmailVerifyLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = historyOtpVerifySchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await historyService.verifyHistoryOtp(parsed.data);
        return res.status(200).json(historyVerifyResponseSchema.parse(result));
      } catch (error) {
        handlePublicError(error, res, next);
      }
    },
  );

  return router;
}
