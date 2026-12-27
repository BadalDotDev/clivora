'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useHoldCountdown } from '../hooks/use-hold-countdown';
import type { BookingOtpState, GuestDetailsDraft } from '../utils/booking-wizard.types';
import {
  EMPTY_GUEST_DRAFT,
  EMPTY_OTP_STATE,
  classifyOtpError,
  computeOtpCooldownEnd,
  normalizeGuestEmail,
} from './guest-otp-flow.utils';

export function useGuestOtpState(params: {
  holdId: string;
  isHoldExpired: boolean;
  onHoldCleared: (reason: 'expired' | 'released') => void;
  onVerificationCleared?: () => void;
}) {
  const { holdId, isHoldExpired, onHoldCleared, onVerificationCleared } = params;
  const [draft, setDraft] = useState<GuestDetailsDraft>(EMPTY_GUEST_DRAFT);
  const [otpState, setOtpState] = useState<BookingOtpState>(EMPTY_OTP_STATE);
  const [lastSentEmail, setLastSentEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [maxAttemptsExceeded, setMaxAttemptsExceeded] = useState(false);

  const mountedRef = useRef(true);
  const epochRef = useRef(0);
  const holdIdRef = useRef(holdId);

  const cooldownEnd = computeOtpCooldownEnd(otpState.sentAt);
  const isSameSentEmail =
    otpState.sentAt !== null && lastSentEmail === normalizeGuestEmail(draft.email);
  const resendCountdown = useHoldCountdown(cooldownEnd, {
    active: isSameSentEmail && !isHoldExpired,
  });
  const isInResendCooldown = isSameSentEmail && !resendCountdown.isExpired;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const resetOtpState = useCallback(() => {
    setOtpState(EMPTY_OTP_STATE);
    setLastSentEmail(null);
    setMaxAttemptsExceeded(false);
    setErrorMessage(null);
  }, []);

  useEffect(() => {
    if (holdIdRef.current === holdId && !isHoldExpired) return;
    holdIdRef.current = holdId;
    epochRef.current += 1;
    resetOtpState();
  }, [holdId, isHoldExpired, resetOtpState]);

  const isCurrent = useCallback(
    (reqEpoch: number, targetHoldId: string) =>
      mountedRef.current && epochRef.current === reqEpoch && holdIdRef.current === targetHoldId,
    [],
  );

  const applyOtpError = useCallback(
    (error: unknown, checkMaxAttempts: boolean) => {
      const outcome = classifyOtpError(error, checkMaxAttempts);
      if (outcome.kind === 'hold_cleared') {
        resetOtpState();
        onHoldCleared(outcome.reason);
        return;
      }
      if (outcome.maxAttemptsExceeded) setMaxAttemptsExceeded(true);
      setErrorMessage(outcome.message);
    },
    [onHoldCleared, resetOtpState],
  );

  const handleDraftChange = useCallback(
    (next: GuestDetailsDraft) => {
      const changed = normalizeGuestEmail(next.email) !== normalizeGuestEmail(draft.email);
      setDraft(next);
      if (!changed) return;
      epochRef.current += 1;
      resetOtpState();
      onVerificationCleared?.();
    },
    [draft.email, onVerificationCleared, resetOtpState],
  );

  return {
    draft,
    otpState,
    setOtpState,
    lastSentEmail,
    setLastSentEmail,
    errorMessage,
    setErrorMessage,
    maxAttemptsExceeded,
    setMaxAttemptsExceeded,
    epochRef,
    resendCountdown,
    isInResendCooldown,
    isCurrent,
    applyOtpError,
    handleDraftChange,
  };
}
