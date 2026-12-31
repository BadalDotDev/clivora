'use client';

import {
  OTP_LENGTH,
  videoRecoveryRequestSchema,
  videoRecoveryVerifySchema,
  type VideoJoinResponse,
} from '@clivora/shared';
import { ArrowRight, KeyRound, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getVideoErrorMessage } from '../services/video-errors';
import { requestVideoRecovery, verifyVideoRecovery } from '../services/video.service';
import { VideoRecoveryHelpCard } from './video-recovery-help-card';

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
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-7 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand-subtle text-brand">
              {stage === 'request' ? (
                <KeyRound size={20} strokeWidth={1.85} aria-hidden="true" />
              ) : (
                <MailCheck size={20} strokeWidth={1.85} aria-hidden="true" />
              )}
            </div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-text-primary sm:text-2xl">
              Access your consultation
            </h2>
            <p className="text-sm leading-relaxed text-text-secondary">
              {stage === 'request'
                ? 'Lost your private join link? Enter your 8-character booking reference and booking email to receive a one-time access code.'
                : 'Enter the 6-digit verification code sent to your email address to join your room.'}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-surface-muted px-3 py-1 font-mono text-[11px] font-semibold text-text-secondary">
            Step {stage === 'request' ? '1' : '2'} of 2
          </span>
        </div>

        {notice && <Alert variant="info">{notice}</Alert>}
        {error && <Alert variant="danger">{error}</Alert>}

        {stage === 'request' ? (
          <form onSubmit={(e) => void handleRequest(e)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="video-ref" className="block text-sm font-medium text-text-primary">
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
                className="font-mono uppercase tracking-widest"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="video-email" className="block text-sm font-medium text-text-primary">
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
            <Button
              type="submit"
              size="lg"
              disabled={isPending}
              className="w-full rounded-full font-semibold"
            >
              {isPending ? 'Sending code…' : 'Send access code'}
              {!isPending && <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />}
            </Button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVerify(e)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="video-otp" className="block text-sm font-medium text-text-primary">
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
                placeholder="000000"
                disabled={isPending}
                className="text-center font-mono text-lg tracking-[0.3em]"
              />
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button
                type="submit"
                size="lg"
                disabled={isPending}
                className="flex-1 rounded-full font-semibold"
              >
                {isPending ? 'Verifying…' : 'Verify and join'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={isPending}
                className="rounded-full"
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
      </section>

      <VideoRecoveryHelpCard />
    </div>
  );
}
