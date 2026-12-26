import { ApiError } from '../../../lib/api/api-error';

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

const BOOKING_ERROR_MESSAGES: Record<string, string> = {
  validation_error: 'Please review your booking details and try again.',
  invalid_json: 'Please check your booking details and try again.',
  invalid_otp: 'That verification code is incorrect. Please try again.',
  otp_expired: 'Your verification code has expired. Please request a new code.',
  invalid_payment_signature: 'We could not verify this payment. Please try again.',
  payment_verification_mismatch:
    'The payment details did not match this booking. Please contact the clinic.',
  payment_order_mismatch: 'No matching payment order was found for this booking hold.',
  otp_required: 'Please verify your email address before completing this booking.',
  not_found: 'The requested clinic or booking hold could not be found.',
  slot_unavailable: 'That time slot is no longer available. Please choose another slot.',
  hold_not_releasable: 'This hold can no longer be released because it is already finalized.',
  hold_expired: 'Your slot hold has expired. Please select a new time slot.',
  hold_expiring_soon:
    'Your slot hold is about to expire. Please select a new time slot before paying.',
  hold_not_active: 'This slot hold is no longer active. Please start a new booking.',
  booking_already_confirmed: 'This booking has already been confirmed.',
  payment_required: 'Online test payment is required to confirm this booking.',
  invalid_payment_mode: 'This booking does not use online payment.',
  minimum_payment_amount: 'This booking amount is below the minimum supported for online payment.',
  payment_amount_changed: 'The booking fee changed. Please review and try again.',
  payment_not_captured: 'Your payment has not been captured yet. Please wait or try again.',
  otp_cooldown: 'Please wait a minute before requesting another verification code.',
  otp_attempts_exceeded: 'Too many incorrect verification attempts. Please request a new code.',
  too_many_requests: 'Too many requests. Please wait a few minutes and try again.',
  payment_provider_error:
    'The payment provider is temporarily unavailable. Please try again in a moment.',
  email_delivery_unavailable:
    'We could not send the verification email right now. Please try again shortly.',
  otp_unavailable: 'Email verification is temporarily unavailable. Please try again shortly.',
  payment_unavailable: 'Online test payments are currently unavailable.',
};

/**
 * Maps API, validation, and network failures to safe, user-facing booking messages.
 * Never exposes raw server/provider error text, stack traces, tokens, OTPs, or secrets.
 */
export function getBookingErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const mapped = BOOKING_ERROR_MESSAGES[error.code];
    if (mapped) {
      return mapped;
    }

    if (error.status >= 500) {
      return 'The server is temporarily unavailable. Please try again in a moment.';
    }

    return 'Unable to complete your booking request. Please try again.';
  }

  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) {
    return NETWORK_ERROR_MESSAGE;
  }

  return 'Something went wrong. Please try again.';
}
