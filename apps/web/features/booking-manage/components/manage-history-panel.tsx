'use client';

import type { HistoryVerifyResponse } from '@clivora/shared';
import { History } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/page-loader';
import { notify } from '@/components/ui/toast';
import { getManageBookingErrorMessage } from '../services/booking-manage-errors';
import {
  requestPatientHistoryOtp,
  verifyPatientHistoryOtp,
} from '../services/post-consultation-manage.service';
import { ManageHistoryList } from './manage-history-list';

export function ManageHistoryPanel() {
  const [clinicSlug, setClinicSlug] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryVerifyResponse | null>(null);

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slug = clinicSlug.trim().toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();
    if (!slug || !normalizedEmail) {
      setError('Enter both the clinic identifier and your booking email.');
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      await requestPatientHistoryOtp({ clinicSlug: slug, email: normalizedEmail });
      setClinicSlug(slug);
      setEmail(normalizedEmail);
      setStep('verify');
      notify.success('If matching visits exist, a 6-digit code has been emailed to you.');
    } catch (err) {
      setError(getManageBookingErrorMessage(err));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const res = await verifyPatientHistoryOtp({
        clinicSlug: clinicSlug.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        code: code.trim(),
      });
      setHistory(res);
    } catch (err) {
      setError(getManageBookingErrorMessage(err));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6 lg:col-span-4">
        <div className="mb-4 flex items-center gap-2">
          <History size={18} className="text-brand" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-text-primary">
            Appointment history
          </h2>
        </div>

        {error && (
          <Alert variant="danger" className="mb-4">
            {error}
          </Alert>
        )}

        {step === 'request' ? (
          <form onSubmit={(e) => void handleRequest(e)} className="space-y-3.5">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-text-secondary">Clinic identifier</span>
              <input
                type="text"
                value={clinicSlug}
                onChange={(e) => setClinicSlug(e.target.value)}
                placeholder="e.g. harborview-family-clinic"
                className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-text-secondary">Booking email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <Button type="submit" disabled={isBusy} className="w-full rounded-full">
              {isBusy ? 'Sending code…' : 'Send verification code'}
            </Button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVerify(e)} className="space-y-3.5">
            <p className="text-xs text-text-secondary">
              Enter the 6-digit code sent to <span className="font-semibold">{email}</span>.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-center font-mono text-base tracking-[0.35em] text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" disabled={isBusy} className="w-full rounded-full">
              {isBusy ? 'Verifying…' : 'View history'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setStep('request');
                setCode('');
                setError(null);
              }}
              className="w-full text-center text-xs font-medium text-brand hover:underline"
            >
              Change email or resend code
            </button>
          </form>
        )}
      </div>

      <div className="space-y-4 lg:col-span-8">
        {isBusy && step === 'verify' && !history ? (
          <PageLoader compact label="Loading appointment history…" />
        ) : (
          <ManageHistoryList history={history} />
        )}
      </div>
    </div>
  );
}
