import { ApiError } from '@/lib/api/api-error';

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export function getAppointmentErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'appointment_not_found':
        return 'This appointment could not be found. Refresh the list and try again.';
      case 'invalid_status_transition':
        return 'This action is no longer allowed for the appointment status. Refresh and retry.';
      case 'appointment_not_started':
        return 'You can only mark an appointment completed or no-show once it has started.';
      case 'validation_error':
        return 'Please review your filters or cancellation details and try again.';
      case 'forbidden':
        return 'You do not have permission to manage clinic appointments.';
      case 'unauthorized':
        return 'Your session has expired. Please sign in again.';
      case 'too_many_requests':
        return 'Too many requests. Please wait a moment and try again.';
      default:
        return error.status >= 500
          ? 'The server is temporarily unavailable. Please try again in a moment.'
          : 'Unable to complete the request. Please try again.';
    }
  }

  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}
