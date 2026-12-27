'use client';

import { guestPatientSchema, otpCodeSchema, type GuestPatientInput } from '@clivora/shared';
import { useCallback, useRef } from 'react';
import {
  useRequestBookingOtpMutation,
  useVerifyBookingOtpMutation,
} from '../hooks/use-booking-mutations';
import type { ActiveBookingHold } from '../utils/booking-wizard.types';
import { normalizeGuestEmail, runOtpRequest, runOtpVerify } from './guest-otp-flow.utils';
import { useGuestOtpState } from './use-guest-otp-state';

export { normalizeGuestEmail };

type UseGuestOtpFlowParams = {
  clinicSlug: string;
  activeHold: ActiveBookingHold;
  isHoldExpired: boolean;
  onHoldCleared: (reason: 'expired' | 'released') => void;
  onVerified: (patient: GuestPatientInput, verifiedAt: string) => void;
  onVerificationCleared?: () => void;
};

export function useGuestOtpFlow({
  clinicSlug,
  activeHold,
  isHoldExpired,
  onHoldCleared,
  onVerified,
  onVerificationCleared,
}: UseGuestOtpFlowParams) {
  const holdId = activeHold.hold.id;
  const state = useGuestOtpState({
    holdId,
    isHoldExpired,
    onHoldCleared,
    onVerificationCleared,
  });
  const { mutateAsync: mutateRequestOtp, isPending: isRequesting } = useRequestBookingOtpMutation();
  const { mutateAsync: mutateVerifyOtp, isPending: isVerifying } = useVerifyBookingOtpMutation();
  const isRequestingRef = useRef(false);
  const isVerifyingRef = useRef(false);

  const {
    draft,
    otpState,
    setOtpState,
    lastSentEmail,
    setLastSentEmail,
    setErrorMessage,
    setMaxAttemptsExceeded,
    epochRef,
    resendCountdown,
    isCurrent,
    applyOtpError,
  } = state;

  const handleRequestOtp = useCallback(
    async (patient: GuestPatientInput) => {
      const cooldownBlocked =
        otpState.sentAt !== null && lastSentEmail === patient.email && !resendCountdown.isExpired;
      const isLocked =
        isHoldExpired ||
        cooldownBlocked ||
        isRequestingRef.current ||
        isVerifyingRef.current ||
        isRequesting ||
        isVerifying;
      if (isLocked) return;
      isRequestingRef.current = true;
      const reqEpoch = ++epochRef.current;
      setOtpState((prev) => ({ ...prev, verifiedEmail: null }));
      onVerificationCleared?.();
      setMaxAttemptsExceeded(false);
      setErrorMessage(null);
      try {
        await runOtpRequest({
          input: { clinicSlug, holdId, holdToken: activeHold.holdToken, patient },
          mutate: mutateRequestOtp,
          isCurrent: () => isCurrent(reqEpoch, holdId),
          onSuccess: (expiresAt) => {
            setLastSentEmail(patient.email);
            setOtpState({ sentAt: new Date().toISOString(), expiresAt, verifiedEmail: null });
          },
          onError: (error) => applyOtpError(error, false),
        });
      } finally {
        isRequestingRef.current = false;
      }
    },
    [
      activeHold.holdToken,
      applyOtpError,
      clinicSlug,
      epochRef,
      holdId,
      isCurrent,
      isHoldExpired,
      isRequesting,
      isVerifying,
      lastSentEmail,
      mutateRequestOtp,
      onVerificationCleared,
      otpState.sentAt,
      resendCountdown.isExpired,
      setErrorMessage,
      setLastSentEmail,
      setMaxAttemptsExceeded,
      setOtpState,
    ],
  );

  const handleResendOtp = useCallback(() => {
    const parsed = guestPatientSchema.safeParse(draft);
    if (!parsed.success) {
      setErrorMessage('Please review your booking details and try again.');
      return;
    }
    void handleRequestOtp(parsed.data);
  }, [draft, handleRequestOtp, setErrorMessage]);

  const handleVerifyOtp = useCallback(
    async (code: string) => {
      const refBusy = isVerifyingRef.current || isRequestingRef.current;
      if (isHoldExpired || refBusy || isVerifying || isRequesting) return;
      const parsedPatient = guestPatientSchema.safeParse(draft);
      const parsedCode = otpCodeSchema.safeParse(code);
      if (!parsedPatient.success || !parsedCode.success) {
        setErrorMessage('Please review your booking details and try again.');
        return;
      }
      isVerifyingRef.current = true;
      const reqEpoch = epochRef.current;
      setErrorMessage(null);
      try {
        await runOtpVerify({
          input: {
            clinicSlug,
            holdId,
            holdToken: activeHold.holdToken,
            email: parsedPatient.data.email,
            code: parsedCode.data,
          },
          patient: parsedPatient.data,
          mutate: mutateVerifyOtp,
          isCurrent: () => isCurrent(reqEpoch, holdId),
          onSuccess: (email, verifiedAt) => {
            setOtpState((prev) => ({ ...prev, verifiedEmail: email }));
            onVerified(parsedPatient.data, verifiedAt);
          },
          onMismatch: () => {
            setOtpState((prev) => ({ ...prev, verifiedEmail: null }));
            setErrorMessage('We could not match the verified email address. Please try again.');
          },
          onError: (error) => applyOtpError(error, true),
        });
      } finally {
        isVerifyingRef.current = false;
      }
    },
    [
      activeHold.holdToken,
      applyOtpError,
      clinicSlug,
      draft,
      epochRef,
      holdId,
      isCurrent,
      isHoldExpired,
      isRequesting,
      isVerifying,
      mutateVerifyOtp,
      onVerified,
      setErrorMessage,
      setOtpState,
    ],
  );

  return {
    draft: state.draft,
    otpState: state.otpState,
    resendCountdown: state.resendCountdown,
    isInResendCooldown: state.isInResendCooldown,
    errorMessage: state.errorMessage,
    maxAttemptsExceeded: state.maxAttemptsExceeded,
    isRequesting,
    isVerifying,
    handleDraftChange: state.handleDraftChange,
    handleRequestOtp,
    handleResendOtp,
    handleVerifyOtp,
  };
}
