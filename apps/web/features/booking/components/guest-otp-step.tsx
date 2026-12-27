'use client';

import type { GuestPatientInput, PublicClinicDetail } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import type { ActiveBookingHold } from '../utils/booking-wizard.types';
import { BookingWizardHoldSummary } from './booking-wizard-hold-summary';
import { GuestDetailsForm } from './guest-details-form';
import { OtpVerificationPanel } from './otp-verification-panel';
import { normalizeGuestEmail, useGuestOtpFlow } from './use-guest-otp-flow';

export type GuestOtpStepProps = {
  clinic: PublicClinicDetail;
  activeHold: ActiveBookingHold;
  isHoldExpired?: boolean;
  onBack: () => void;
  onHoldCleared: (reason: 'expired' | 'released') => void;
  onVerified: (patient: GuestPatientInput, verifiedAt: string) => void;
  onVerificationCleared?: () => void;
};

/**
 * Coordinates guest details collection, email OTP request, and OTP verification.
 * Keeps `holdToken` out of rendered output and child props; passes it only in
 * mutation variables to `requestBookingOtp` and `verifyBookingOtp`.
 */
export function GuestOtpStep({
  clinic,
  activeHold,
  isHoldExpired = false,
  onBack,
  onHoldCleared,
  onVerified,
  onVerificationCleared,
}: GuestOtpStepProps) {
  const flow = useGuestOtpFlow({
    clinicSlug: clinic.slug,
    activeHold,
    isHoldExpired,
    onHoldCleared,
    onVerified,
    onVerificationCleared,
  });

  const submitLabel = flow.isInResendCooldown
    ? `Resend in ${flow.resendCountdown.formatted}`
    : flow.otpState.sentAt
      ? 'Send new code'
      : 'Send verification code';

  return (
    <div className="space-y-5">
      <BookingWizardHoldSummary clinic={clinic} hold={activeHold.hold} onBack={onBack} />

      {isHoldExpired && (
        <Alert variant="warning">Your slot hold has expired. Please select a new time slot.</Alert>
      )}
      {flow.errorMessage && <Alert variant="danger">{flow.errorMessage}</Alert>}

      <GuestDetailsForm
        draft={flow.draft}
        onChange={flow.handleDraftChange}
        onSubmit={(patient) => void flow.handleRequestOtp(patient)}
        isSubmitting={flow.isRequesting}
        disabled={isHoldExpired || flow.isVerifying}
        submitDisabled={flow.isInResendCooldown}
        submitLabel={submitLabel}
      />

      {flow.otpState.sentAt && (
        <OtpVerificationPanel
          email={normalizeGuestEmail(flow.draft.email)}
          otpState={flow.otpState}
          resendCountdown={flow.resendCountdown}
          isVerifying={flow.isVerifying}
          isResending={flow.isRequesting}
          disabled={isHoldExpired}
          maxAttemptsExceeded={flow.maxAttemptsExceeded}
          onVerify={(code) => void flow.handleVerifyOtp(code)}
          onResend={flow.handleResendOtp}
        />
      )}
    </div>
  );
}
