import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api/api-error';
import { apiRequest } from '../../../lib/api/client';
import { getBookingErrorMessage } from './booking-errors';

afterEach(() => {
  vi.unstubAllGlobals();
});

const token = 'a'.repeat(64);
const signature = 'b'.repeat(64);

describe('getBookingErrorMessage', () => {
  it('always returns a static message for validation_error without echoing _form text', () => {
    const err = new ApiError(400, 'validation_error', {
      _form: [`Untrusted server text ${token}`],
    });
    const message = getBookingErrorMessage(err);
    expect(message).toBe('Please review your booking details and try again.');
    expect(message).not.toContain(token);
    expect(getBookingErrorMessage(new ApiError(400, 'validation_error'))).toBe(
      'Please review your booking details and try again.',
    );
  });

  it('maps known booking, OTP, hold, rate-limit, and payment API error codes safely', () => {
    const cases: Array<[number, string, string]> = [
      [400, 'invalid_otp', 'incorrect'],
      [400, 'invalid_payment_signature', 'verify this payment'],
      [403, 'otp_required', 'verify your email'],
      [404, 'not_found', 'could not be found'],
      [409, 'slot_unavailable', 'no longer available'],
      [409, 'hold_expired', 'has expired'],
      [409, 'hold_expiring_soon', 'about to expire'],
      [409, 'booking_already_confirmed', 'already been confirmed'],
      [409, 'payment_required', 'Online test payment is required'],
      [409, 'payment_amount_changed', 'fee changed'],
      [409, 'payment_not_captured', 'not been captured'],
      [429, 'otp_cooldown', 'wait a minute'],
      [429, 'otp_attempts_exceeded', 'Too many incorrect verification attempts'],
      [429, 'too_many_requests', 'Too many requests'],
      [502, 'payment_provider_error', 'payment provider'],
      [503, 'payment_unavailable', 'unavailable'],
    ];

    for (const [status, code, snippet] of cases) {
      expect(getBookingErrorMessage(new ApiError(status, code))).toContain(snippet);
    }
  });

  it('handles unknown codes, arbitrary sensitive exceptions, and live network failures safely', async () => {
    expect(getBookingErrorMessage(new ApiError(500, 'mystery_500'))).toContain(
      'temporarily unavailable',
    );
    expect(getBookingErrorMessage(new ApiError(418, 'mystery_4xx'))).toContain(
      'Unable to complete',
    );

    const sensitive = new Error(`rzp_test_secret ${token} ${signature} stacktrace`);
    expect(getBookingErrorMessage(sensitive)).toBe('Something went wrong. Please try again.');
    expect(getBookingErrorMessage(sensitive)).not.toContain(token);
    expect(getBookingErrorMessage(sensitive)).not.toContain(signature);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    let networkErr: unknown;
    try {
      await apiRequest('/public/clinics', { method: 'GET', credentials: 'omit' });
    } catch (error) {
      networkErr = error;
    }
    expect(getBookingErrorMessage(networkErr)).toBe(
      'Unable to connect to the server. Please try again.',
    );
  });
});
