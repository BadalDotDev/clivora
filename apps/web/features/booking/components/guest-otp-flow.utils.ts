import {
  OTP_RESEND_COOLDOWN_SECONDS,
  type GuestPatientInput,
  type RequestBookingOtpInput,
  type RequestBookingOtpResponse,
  type VerifyBookingOtpInput,
  type VerifyBookingOtpResponse,
} from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import { getBookingErrorMessage } from '../services/booking-errors';
import type { BookingOtpState, GuestDetailsDraft } from '../utils/booking-wizard.types';

export const EMPTY_GUEST_DRAFT: GuestDetailsDraft = { name: '', email: '', phone: '' };
export const EMPTY_OTP_STATE: BookingOtpState = {
  sentAt: null,
  expiresAt: null,
  verifiedEmail: null,
};

export function normalizeGuestEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function computeOtpCooldownEnd(sentAt: string | null): string | null {
  if (!sentAt) return null;
  const parsedMs = Date.parse(sentAt);
  if (!Number.isFinite(parsedMs)) return null;
  return new Date(parsedMs + OTP_RESEND_COOLDOWN_SECONDS * 1000).toISOString();
}

export type ClassifiedOtpError =
  | { kind: 'hold_cleared'; reason: 'expired' | 'released' }
  | { kind: 'error'; message: string; maxAttemptsExceeded: boolean };

export function classifyOtpError(error: unknown, checkMaxAttempts: boolean): ClassifiedOtpError {
  if (error instanceof ApiError) {
    if (error.code === 'hold_expired') {
      return { kind: 'hold_cleared', reason: 'expired' };
    }
    if (error.code === 'hold_not_active') {
      return { kind: 'hold_cleared', reason: 'released' };
    }
  }
  return {
    kind: 'error',
    message: getBookingErrorMessage(error),
    maxAttemptsExceeded:
      checkMaxAttempts && error instanceof ApiError && error.code === 'otp_attempts_exceeded',
  };
}

export async function runOtpRequest(params: {
  input: RequestBookingOtpInput;
  mutate: (input: RequestBookingOtpInput) => Promise<RequestBookingOtpResponse>;
  isCurrent: () => boolean;
  onSuccess: (expiresAt: string) => void;
  onError: (error: unknown) => void;
}) {
  let res: RequestBookingOtpResponse;
  try {
    res = await params.mutate(params.input);
  } catch (error) {
    if (params.isCurrent()) params.onError(error);
    return;
  }
  if (params.isCurrent()) params.onSuccess(res.expiresAt);
}

export async function runOtpVerify(params: {
  input: VerifyBookingOtpInput;
  patient: GuestPatientInput;
  mutate: (input: VerifyBookingOtpInput) => Promise<VerifyBookingOtpResponse>;
  isCurrent: () => boolean;
  onSuccess: (email: string, verifiedAt: string) => void;
  onMismatch: () => void;
  onError: (error: unknown) => void;
}) {
  let res: VerifyBookingOtpResponse;
  try {
    res = await params.mutate(params.input);
  } catch (error) {
    if (params.isCurrent()) params.onError(error);
    return;
  }
  if (!params.isCurrent()) return;
  if (normalizeGuestEmail(res.email) !== params.patient.email) {
    params.onMismatch();
    return;
  }
  params.onSuccess(params.patient.email, res.verifiedAt);
}
