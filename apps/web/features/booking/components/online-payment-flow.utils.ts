import {
  MIN_PAYMENT_HOLD_REMAINING_SECONDS,
  type BookingPaymentOrderResponse,
  type VerifyBookingPaymentInput,
} from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import { loadRazorpayCheckoutSdk } from '../services/razorpay-sdk-loader';
import {
  buildRazorpayCheckoutOptions,
  openRazorpayCheckout,
  toVerifyPaymentInput,
} from '../utils/razorpay-checkout.utils';

export type PaymentPhase =
  | 'idle'
  | 'creating_order'
  | 'loading_sdk'
  | 'checkout_open'
  | 'verifying'
  | 'verify_failed'
  | 'error';

const NON_RETRYABLE_VERIFY_CODES = new Set([
  'invalid_payment_signature',
  'payment_verification_mismatch',
  'payment_order_mismatch',
  'booking_already_confirmed',
  'invalid_payment_mode',
  'hold_expired',
  'hold_not_active',
]);

const CUTOFF_MS = MIN_PAYMENT_HOLD_REMAINING_SECONDS * 1000;

export function isRetryableVerifyError(error: unknown): boolean {
  return !(error instanceof ApiError && NON_RETRYABLE_VERIFY_CODES.has(error.code));
}

export function isHoldGoneError(error: unknown): 'expired' | 'released' | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === 'hold_expired') return 'expired';
  if (error.code === 'hold_not_active') return 'released';
  return null;
}

export function isHoldWithinPaymentCutoff(holdExpiresAt: string, nowMs = Date.now()): boolean {
  const expiryMs = Date.parse(holdExpiresAt);
  if (!Number.isFinite(expiryMs)) return true;
  return expiryMs - nowMs < CUTOFF_MS;
}

export function getPaymentPhaseLabel(phase: PaymentPhase): string {
  switch (phase) {
    case 'creating_order':
      return 'Preparing payment…';
    case 'loading_sdk':
      return 'Loading checkout…';
    case 'checkout_open':
      return 'Complete payment in checkout…';
    case 'verifying':
      return 'Verifying payment…';
    default:
      return 'Pay & confirm';
  }
}

export type LaunchCheckoutCallbacks = {
  isCurrent: () => boolean;
  onDismiss: () => void;
  onPaymentFailed: () => void;
  onInvalidResponse: (message: string) => void;
  onVerifyReady: (input: VerifyBookingPaymentInput) => void;
};

export async function loadAndOpenCheckout(params: {
  order: BookingPaymentOrderResponse;
  clinicSlug: string;
  clinicName: string;
  serviceName: string;
  holdId: string;
  holdToken: string;
  holdExpiresAt: string;
  guest: { name: string; email: string; phone: string };
  callbacks: LaunchCheckoutCallbacks;
}): Promise<
  { kind: 'cutoff' } | { kind: 'stale' } | { kind: 'opened'; handle: { close: () => void } }
> {
  const { callbacks } = params;
  const Razorpay = await loadRazorpayCheckoutSdk();
  if (!callbacks.isCurrent()) return { kind: 'stale' };
  if (isHoldWithinPaymentCutoff(params.holdExpiresAt)) return { kind: 'cutoff' };

  const options = buildRazorpayCheckoutOptions({
    order: params.order,
    clinicName: params.clinicName,
    description: params.serviceName,
    guest: params.guest,
    onDismiss: () => {
      if (callbacks.isCurrent()) callbacks.onDismiss();
    },
    onInvalidResponse: () => {
      if (callbacks.isCurrent()) {
        callbacks.onInvalidResponse('We could not verify this payment. Please try again.');
      }
    },
    onSuccess: (response) => {
      if (!callbacks.isCurrent()) return;
      const verifyInput = toVerifyPaymentInput({
        clinicSlug: params.clinicSlug,
        holdId: params.holdId,
        holdToken: params.holdToken,
        expectedOrderId: params.order.orderId,
        response,
      });
      if (!verifyInput) {
        callbacks.onInvalidResponse(
          'The payment details did not match this booking. Please contact the clinic.',
        );
        return;
      }
      callbacks.onVerifyReady(verifyInput);
    },
  });

  const handle = openRazorpayCheckout({
    Razorpay,
    options,
    onPaymentFailed: () => {
      if (callbacks.isCurrent()) callbacks.onPaymentFailed();
    },
  });
  return { kind: 'opened', handle };
}
