import {
  bookingPaymentOrderResponseSchema,
  verifyBookingPaymentSchema,
  type VerifyBookingPaymentInput,
} from '@clivora/shared';
import { getBookingErrorMessage } from '../services/booking-errors';
import {
  RazorpayCheckoutConfigError,
  RazorpaySdkLoadError,
  type BuildRazorpayCheckoutOptionsParams,
  type RazorpayCheckoutConstructor,
  type RazorpayCheckoutOptions,
  type RazorpayCheckoutSuccessResponse,
} from './razorpay-checkout.types';

const SIGNATURE_HEX_REGEX = /^[a-f0-9]{64}$/;

function isValidCheckoutSuccessResponse(value: unknown): value is RazorpayCheckoutSuccessResponse {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.razorpay_order_id === 'string' &&
    candidate.razorpay_order_id.trim().length > 0 &&
    typeof candidate.razorpay_payment_id === 'string' &&
    candidate.razorpay_payment_id.trim().length > 0 &&
    typeof candidate.razorpay_signature === 'string' &&
    SIGNATURE_HEX_REGEX.test(candidate.razorpay_signature)
  );
}

/**
 * Builds strict Razorpay Checkout options strictly from a server-issued order response.
 * Validates test-mode `keyId`, `INR` currency, and minimum paise amount; never accepts
 * client-supplied payment amounts or status.
 */
export function buildRazorpayCheckoutOptions(
  params: BuildRazorpayCheckoutOptionsParams,
): RazorpayCheckoutOptions {
  const parsedOrder = bookingPaymentOrderResponseSchema.safeParse(params.order);
  if (!parsedOrder.success) {
    throw new RazorpayCheckoutConfigError();
  }

  const order = parsedOrder.data;

  return {
    key: order.keyId,
    amount: order.amountPaise,
    currency: order.currency,
    order_id: order.orderId,
    name: params.clinicName,
    description: params.description,
    prefill: {
      name: params.guest.name,
      email: params.guest.email,
      contact: params.guest.phone,
    },
    modal: {
      ...(params.onDismiss ? { ondismiss: params.onDismiss } : {}),
    },
    handler: (response: RazorpayCheckoutSuccessResponse) => {
      if (!isValidCheckoutSuccessResponse(response)) {
        params.onInvalidResponse?.();
        return;
      }
      params.onSuccess(response);
    },
  };
}

/**
 * Builds and validates the payload for `POST /public/bookings/payment/verify`.
 * Rejects mismatched order IDs and invalid signatures before contacting the API.
 */
export function toVerifyPaymentInput(params: {
  clinicSlug: string;
  holdId: string;
  holdToken: string;
  expectedOrderId: string;
  response: RazorpayCheckoutSuccessResponse;
}): VerifyBookingPaymentInput | null {
  if (params.response.razorpay_order_id.trim() !== params.expectedOrderId.trim()) {
    return null;
  }

  const parsed = verifyBookingPaymentSchema.safeParse({
    clinicSlug: params.clinicSlug,
    holdId: params.holdId,
    holdToken: params.holdToken,
    razorpayOrderId: params.response.razorpay_order_id,
    razorpayPaymentId: params.response.razorpay_payment_id,
    razorpaySignature: params.response.razorpay_signature,
  });

  return parsed.success ? parsed.data : null;
}

/**
 * Opens Razorpay Checkout safely and wires the `payment.failed` event without exposing
 * raw SDK errors, provider descriptions, keys, or signatures.
 */
export function openRazorpayCheckout(params: {
  Razorpay: RazorpayCheckoutConstructor;
  options: RazorpayCheckoutOptions;
  onPaymentFailed?: () => void;
}): { close: () => void } {
  try {
    const instance = new params.Razorpay(params.options);
    if (params.onPaymentFailed && typeof instance.on === 'function') {
      instance.on('payment.failed', () => {
        params.onPaymentFailed?.();
      });
    }
    instance.open();
    return {
      close: () => {
        try {
          instance.close?.();
        } catch {
          // Ignore close errors during teardown.
        }
      },
    };
  } catch {
    throw new RazorpaySdkLoadError();
  }
}

export function getRazorpayCheckoutErrorMessage(error: unknown): string {
  if (error instanceof RazorpaySdkLoadError || error instanceof RazorpayCheckoutConfigError) {
    return error.message;
  }
  return getBookingErrorMessage(error);
}
