import type { NextFunction, Response } from 'express';
import { AppointmentNotFoundError } from '../services/clinic-appointments.helpers';
import { DoctorNotFoundError } from '../services/doctor.service';
import { OtpConfigurationError } from '../services/otp-crypto';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import {
  AppointmentCancelledError,
  ConsultationClosedError,
  ConsultationExpiredError,
  ConsultationNotOpenError,
  NotVirtualAppointmentError,
  VideoRecoveryInvalidError,
} from '../services/video-consultation.errors';
import { VideoConfigurationError } from '../services/video-token.provider';

export function handleVideoError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof AppointmentNotFoundError || error instanceof DoctorNotFoundError) {
    res.status(404).json({ error: 'appointment_not_found' });
    return;
  }
  if (error instanceof PublicResourceNotFoundError) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (error instanceof NotVirtualAppointmentError) {
    res.status(400).json({ error: 'not_virtual_appointment' });
    return;
  }
  if (error instanceof ConsultationNotOpenError) {
    res.status(409).json({ error: 'consultation_not_open', windowOpensAt: error.windowOpensAt });
    return;
  }
  if (error instanceof ConsultationExpiredError) {
    res.status(409).json({ error: 'consultation_expired' });
    return;
  }
  if (error instanceof ConsultationClosedError) {
    res.status(409).json({ error: 'consultation_closed' });
    return;
  }
  if (error instanceof AppointmentCancelledError) {
    res.status(409).json({ error: 'appointment_cancelled' });
    return;
  }
  if (error instanceof VideoRecoveryInvalidError) {
    res.status(400).json({ error: 'invalid_recovery_code' });
    return;
  }
  if (error instanceof VideoConfigurationError || error instanceof OtpConfigurationError) {
    res.status(503).json({ error: 'video_unavailable' });
    return;
  }
  next(error);
}
