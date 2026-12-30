import {
  bookingPaymentOrderResponseSchema,
  createBookingPaymentOrderSchema,
  verifyBookingPaymentResponseSchema,
  verifyBookingPaymentSchema,
} from '@clivora/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPublicPaymentOrderRateLimiter,
  createPublicPaymentVerifyRateLimiter,
} from '../middleware/public-rate-limit';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
  OtpRequiredError,
} from '../services/booking.errors';
import { getSafeErrorLogMeta } from '../services/email.service';
import type { createPaymentOrderService } from '../services/payment-order.service';
import type { createPaymentVerifyService } from '../services/payment-verify.service';
import {
  HoldExpiringSoonError,
  InvalidPaymentModeError,
  InvalidPaymentSignatureError,
  MinimumPaymentAmountError,
  PaymentAmountChangedError,
  PaymentNotCapturedError,
  PaymentOrderMismatchError,
  PaymentVerificationMismatchError,
} from '../services/payment.errors';
import { RazorpayConfigurationError } from '../services/razorpay-http';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { formatScheduleValidationDetails } from './schedule-errors';

type PaymentOrderService = Pick<ReturnType<typeof createPaymentOrderService>, 'createPaymentOrder'>;
type PaymentVerifyService = Pick<
  ReturnType<typeof createPaymentVerifyService>,
  'verifyAndConfirmPayment'
>;

const PROVIDER_ERROR_NAMES = new Set([
  'RazorpayHttpError',
  'RazorpayNetworkError',
  'RazorpayTimeoutError',
  'RazorpayInvalidResponseError',
]);

function handlePaymentError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof PublicResourceNotFoundError) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (error instanceof InvalidPaymentSignatureError) {
    res.status(400).json({ error: 'invalid_payment_signature' });
    return;
  }
  if (error instanceof PaymentVerificationMismatchError) {
    res.status(400).json({ error: 'payment_verification_mismatch' });
    return;
  }
  if (error instanceof PaymentOrderMismatchError) {
    res.status(400).json({ error: 'payment_order_mismatch' });
    return;
  }
  if (error instanceof OtpRequiredError) {
    res.status(403).json({ error: 'otp_required' });
    return;
  }
  if (error instanceof HoldExpiredError) {
    res.status(409).json({ error: 'hold_expired' });
    return;
  }
  if (error instanceof HoldExpiringSoonError) {
    res.status(409).json({ error: 'hold_expiring_soon' });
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
  if (error instanceof InvalidPaymentModeError) {
    res.status(409).json({ error: 'invalid_payment_mode' });
    return;
  }
  if (error instanceof MinimumPaymentAmountError) {
    res.status(409).json({ error: 'minimum_payment_amount' });
    return;
  }
  if (error instanceof PaymentAmountChangedError) {
    res.status(409).json({ error: 'payment_amount_changed' });
    return;
  }
  if (error instanceof PaymentNotCapturedError) {
    res.status(409).json({ error: 'payment_not_captured' });
    return;
  }
  if (error instanceof RazorpayConfigurationError) {
    res.status(503).json({ error: 'payment_unavailable' });
    return;
  }
  if (error instanceof Error && PROVIDER_ERROR_NAMES.has(error.name)) {
    console.error('[payment] provider_error', getSafeErrorLogMeta(error));
    res.status(502).json({ error: 'payment_provider_error' });
    return;
  }
  next(error);
}

export function createPublicBookingPaymentsRouter(
  paymentOrderService: PaymentOrderService,
  paymentVerifyService: PaymentVerifyService,
) {
  const router = Router();
  const orderLimiter = createPublicPaymentOrderRateLimiter();
  const verifyLimiter = createPublicPaymentVerifyRateLimiter();

  router.post(
    '/payment/order',
    orderLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = createBookingPaymentOrderSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await paymentOrderService.createPaymentOrder(parsed.data);
        return res.status(200).json(bookingPaymentOrderResponseSchema.parse(result));
      } catch (error) {
        handlePaymentError(error, res, next);
      }
    },
  );

  router.post(
    '/payment/verify',
    verifyLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const parsed = verifyBookingPaymentSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            error: 'validation_error',
            details: formatScheduleValidationDetails(parsed.error),
          });
        }
        const result = await paymentVerifyService.verifyAndConfirmPayment(parsed.data);
        return res.status(200).json(verifyBookingPaymentResponseSchema.parse(result));
      } catch (error) {
        handlePaymentError(error, res, next);
      }
    },
  );

  return router;
}
