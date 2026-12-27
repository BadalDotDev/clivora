'use client';

import { OTP_LENGTH, OTP_MAX_ATTEMPTS, OTP_TTL_MINUTES, otpCodeSchema } from '@clivora/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useHoldCountdown } from '../hooks/use-hold-countdown';
import type { BookingOtpState } from '../utils/booking-wizard.types';
import type { HoldCountdownState } from '../utils/hold-countdown.utils';

export type OtpVerificationPanelProps = {
  email: string;
  otpState: BookingOtpState;
  resendCountdown: HoldCountdownState;
  isVerifying: boolean;
  isResending: boolean;
  disabled: boolean;
  maxAttemptsExceeded: boolean;
  onVerify: (code: string) => void;
  onResend: () => void;
};

export function OtpVerificationPanel({
  email,
  otpState,
  resendCountdown,
  isVerifying,
  isResending,
  disabled,
  maxAttemptsExceeded,
  onVerify,
  onResend,
}: OtpVerificationPanelProps) {
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const isVerified = otpState.verifiedEmail !== null;
  const expiryCountdown = useHoldCountdown(otpState.expiresAt, {
    active: Boolean(otpState.expiresAt) && !isVerified && !disabled,
  });

  const isOtpExpired = Boolean(otpState.expiresAt) && !isVerified && expiryCountdown.isExpired;
  const isBusy = isVerifying || isResending;
  const canVerify = !disabled && !isBusy && !isVerified && !isOtpExpired && !maxAttemptsExceeded;
  const canResend = !disabled && !isBusy && !isVerified && resendCountdown.isExpired;

  // Clear OTP input on verification, resend, email change, hold clear/disable, and unmount.
  useEffect(() => {
    setCode('');
    setCodeError(null);
  }, [email, otpState.sentAt, otpState.verifiedEmail, disabled]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canVerify) return;

    const parsed = otpCodeSchema.safeParse(code);
    if (!parsed.success) {
      setCodeError(parsed.error.issues[0]?.message ?? 'Please enter the 6-digit code.');
      return;
    }

    setCodeError(null);
    onVerify(parsed.data);
  }

  function handleResend() {
    if (!canResend) return;
    setCode('');
    setCodeError(null);
    onResend();
  }

  if (isVerified) {
    return (
      <Alert variant="success">
        Email verified successfully. You can continue with your booking.
      </Alert>
    );
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-border bg-surface p-4"
    >
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-text-primary">Verify your email address</h3>
        <p className="text-xs text-text-secondary">
          Enter the {OTP_LENGTH}-digit code sent to your email. Codes expire after {OTP_TTL_MINUTES}{' '}
          minutes.
          {!isOtpExpired && otpState.expiresAt ? ` Time left: ${expiryCountdown.formatted}.` : ''}
        </p>
      </div>

      {isOtpExpired && (
        <Alert variant="warning">
          Your verification code has expired. Please request a new code.
        </Alert>
      )}

      {maxAttemptsExceeded && (
        <Alert variant="warning">
          Maximum verification attempts reached ({OTP_MAX_ATTEMPTS}). Please request a new code.
        </Alert>
      )}

      <div className="space-y-1.5">
        <label htmlFor="booking-otp-code" className="block text-sm font-medium text-text-primary">
          Verification code
        </label>
        <Input
          id="booking-otp-code"
          name="otpCode"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={OTP_LENGTH}
          value={code}
          disabled={!canVerify}
          hasError={Boolean(codeError)}
          aria-label="Verification code"
          aria-invalid={Boolean(codeError)}
          aria-describedby={codeError ? 'booking-otp-error' : undefined}
          onChange={(event) => {
            const digitsOnly = event.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH);
            if (codeError) setCodeError(null);
            setCode(digitsOnly);
          }}
          placeholder="000000"
          className="max-w-[12rem] font-mono tracking-[0.3em]"
        />
        {codeError && (
          <p id="booking-otp-error" role="alert" className="text-xs text-danger">
            {codeError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!canVerify}>
          {isVerifying ? 'Verifying…' : 'Verify code'}
        </Button>
        <Button type="button" variant="outline" disabled={!canResend} onClick={handleResend}>
          {isResending
            ? 'Sending…'
            : resendCountdown.isExpired
              ? 'Resend code'
              : `Resend in ${resendCountdown.formatted}`}
        </Button>
      </div>
    </form>
  );
}
