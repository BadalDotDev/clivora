import { ApiError } from '@/lib/api/api-error';

export function mapDoctorPostError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'prescription_already_published') {
      return 'This prescription has already been published and cannot be modified.';
    }
    if (error.code === 'invalid_status_transition') {
      return 'Notes and prescriptions can only be updated for confirmed or completed appointments.';
    }
    if (error.code === 'too_many_requests' || error.status === 429) {
      return 'Too many requests. Please wait a few minutes and try again.';
    }
    if (error.status >= 500) {
      return 'The server is temporarily unavailable. Please try again.';
    }
  }
  return fallback;
}
