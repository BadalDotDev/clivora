import { ApiError } from '@/lib/api/api-error';

const MANAGE_ERROR_MESSAGES: Record<string, string> = {
  validation_error: 'Please check your clinic identifier and management token.',
  invalid_json: 'Please check your details and try again.',
  not_found: 'No matching appointment was found. Check your clinic identifier and token.',
  booking_already_cancelled: 'This appointment has already been cancelled.',
  booking_not_cancellable: 'This appointment can no longer be cancelled.',
  cancellation_window_closed: 'The cancellation window for this appointment has closed.',
  booking_not_reschedulable: 'This appointment can no longer be rescheduled.',
  reschedule_window_closed: 'The rescheduling window for this appointment has closed.',
  reschedule_conflict: 'This appointment changed since you opened it. Details have been refreshed.',
  slot_unavailable: 'That time slot is no longer available. Please pick another slot.',
  too_many_requests: 'Too many requests. Please wait a few minutes and try again.',
};

export function getManageBookingErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const mapped = MANAGE_ERROR_MESSAGES[error.code];
    if (mapped) return mapped;
    if (error.status >= 500) {
      return 'The server is temporarily unavailable. Please try again in a moment.';
    }
    return 'Unable to complete this request. Please try again.';
  }

  return 'Unable to connect to the server. Please try again.';
}
