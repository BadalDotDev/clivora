import { ApiError } from '@/lib/api/api-error';

export function getVideoErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'not_found':
      case 'appointment_not_found':
        return 'This consultation link is invalid or has expired. You can request a one-time recovery code with your booking reference and email.';
      case 'not_virtual_appointment':
        return 'This appointment is not a virtual consultation.';
      case 'consultation_not_open':
        return 'This consultation room has not opened yet. You can join up to 15 minutes before the scheduled start time.';
      case 'consultation_expired':
        return 'The join window for this consultation has closed.';
      case 'consultation_closed':
        return 'This consultation has already ended or been cancelled.';
      case 'appointment_cancelled':
        return 'This appointment is no longer active for video consultation.';
      case 'invalid_recovery_code':
        return 'Invalid or expired recovery code. Please check your details and try again.';
      case 'video_unavailable':
        return 'Video consultations are currently unavailable. Please contact the clinic.';
      case 'too_many_requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'validation_error':
        return 'Please check your input and try again.';
      default:
        break;
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Something went wrong while connecting to the consultation.';
}

export function getMediaErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera or microphone access was denied. Allow permissions in your browser settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera or microphone was detected on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera or microphone is currently in use by another application.';
  }
  return 'Unable to start audio/video. Check your device permissions and try again.';
}
