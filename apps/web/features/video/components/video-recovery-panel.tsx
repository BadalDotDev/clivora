'use client';

import {
  OTP_LENGTH,
  videoRecoveryRequestSchema,
  videoRecoveryVerifySchema,
  type VideoJoinResponse,
} from '@clivora/shared';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getVideoErrorMessage } from '../services/video-errors';
import { requestVideoRecovery, verifyVideoRecovery } from '../services/video.service';

type VideoRecoveryPanelProps = {
  clinicSlug: string;
  onRecovered: (response: VideoJoinResponse) => void;
};

export function VideoRecoveryPanel({ clinicSlug, onRecovered }: VideoRecoveryPanelProps) {
  const [stage, setStage] = useState<'request' | 'verify'>('request');
  const [bookingReference, setBookingReference] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleRequest(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = videoRecoveryRequestSchema.safeParse({ clinicSlug, bookingReference, email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid booking reference and email.');
      return;
    }
    setIsPending(true);
    try {
      await requestVideoRecovery(parsed.data);
      setStage('verify');
      setNotice(
        'If a matching active virtual appointment exists, a one-time code has been sent to that email address.',
      );
    } catch (err) {
      setError(getVideoErrorMessage(err));
    } finally {
      setIsPending(false);
    }
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = videoRecoveryVerifySchema.safeParse({
      clinicSlug,
      bookingReference,
      email,
      code,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter the 6-digit verification code.');
      return;
    }
    setIsPending(true);
    try {
      const response = await verifyVideoRecovery(parsed.data);
      onRecovered(response);
    } catch (err) {
      setError(getVideoErrorMessage(err));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-text-primary">Access your consultation</h2>
        <p className="text-sm text-text-secondary">
          Lost your secure join link? Enter your 8-character booking reference and booking email to
          receive a one-time access code.
        </p>
      </div>

      {notice && <Alert variant="info">{notice}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}

      {stage === 'request' ? (
        <form onSubmit={(e) => void handleRequest(e)} className="space-y-3" noValidate>
          <div className="space-y-1">
            <label htmlFor="video-ref" className="text-sm font-medium text-text-primary">
              Booking reference
            </label>
            <Input
              id="video-ref"
              value={bookingReference}
              onChange={(e) => setBookingReference(e.target.value.toUpperCase())}
              placeholder="e.g. A1B2C3D4"
              maxLength={8}
              autoComplete="off"
              disabled={isPending}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="video-email" className="text-sm font-medium text-text-primary">
              Booking email
            </label>
            <Input
              id="video-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              disabled={isPending}
            />
          </div>
          <Button type="submit" disabled={isPending}>
            {isPending ? 'Sending code…' : 'Send access code'}
          </Button>
        </form>
      ) : (
        <form onSubmit={(e) => void handleVerify(e)} className="space-y-3" noValidate>
          <div className="space-y-1">
            <label htmlFor="video-otp" className="text-sm font-medium text-text-primary">
              Verification code
            </label>
            <Input
              id="video-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={OTP_LENGTH}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
              placeholder="6-digit code"
              disabled={isPending}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Verifying…' : 'Verify and join'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setStage('request');
                setCode('');
                setError(null);
              }}
            >
              Change details
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
