'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BrandMark } from '@/components/ui/brand-mark';

type VisitTab = 'virtual' | 'in_person';

const STEPS = [
  { num: '01', title: 'Choose a clinic', body: 'Pick a branch, service, visit type, and doctor.' },
  {
    num: '02',
    title: 'Hold an open slot',
    body: 'Reserve your time temporarily while checking out.',
  },
  {
    num: '03',
    title: 'Verify by email',
    body: 'Confirm your guest details with a 6-digit OTP code.',
  },
  {
    num: '04',
    title: 'Confirm or join',
    body: 'Pay at clinic or test checkout, then join video visits.',
  },
] as const;

export function HomeCareBands() {
  const [tab, setTab] = useState<VisitTab>('virtual');

  return (
    <>
      <section id="visit-options" className="bg-ink-surface py-16 text-ink-foreground md:py-24">
        <div className="mx-auto max-w-7xl px-5 md:px-8 lg:px-12">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-subtle">
                Two visit modes
              </p>
              <h2 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">
                Built for browser video and in-clinic visits.
              </h2>
            </div>

            <div
              className="inline-flex self-start rounded-full border border-white/15 bg-white/5 p-1"
              role="tablist"
              aria-label="Visit mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'virtual'}
                onClick={() => setTab('virtual')}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${tab === 'virtual' ? 'bg-brand text-white' : 'text-ink-muted hover:text-white'}`}
              >
                Video consultation
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'in_person'}
                onClick={() => setTab('in_person')}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${tab === 'in_person' ? 'bg-brand text-white' : 'text-ink-muted hover:text-white'}`}
              >
                In-person visit
              </button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="clivora-glass-dark rounded-2xl p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-subtle">
                {tab === 'virtual' ? '1:1 Browser Room' : 'Branch Scheduling'}
              </p>
              <h3 className="mt-2 font-display text-2xl font-semibold">
                {tab === 'virtual'
                  ? 'Join directly from your private link'
                  : 'Clear clinic-local times before you travel'}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                {tab === 'virtual'
                  ? 'Virtual appointments generate a private fragment link for pre-join camera/mic checks and live 1:1 browser video — no app download required.'
                  : 'Every slot reflects live doctor availability, branch assignments, clinic closures, and buffer rules in the clinic timezone.'}
              </p>
            </div>

            <div className="clivora-glass-dark rounded-2xl p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-subtle">
                {tab === 'virtual' ? 'Email OTP Recovery' : 'Flexible Payment Modes'}
              </p>
              <h3 className="mt-2 font-display text-2xl font-semibold">
                {tab === 'virtual'
                  ? 'Recover access safely if you lose the link'
                  : 'Pay at clinic or online test mode'}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                {tab === 'virtual'
                  ? 'Lost your room link? Request a fresh one-time recovery code using your booking reference and verified email address.'
                  : 'Clinics configure either pay-at-clinic confirmation or Razorpay test-mode checkout. No real money is charged in this demo.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="bg-brand-subtle py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-5 md:px-8 lg:px-12">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">
              How it works
            </p>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-text-primary md:text-4xl">
              Four clear steps from discovery to visit.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-brand/15 bg-surface p-5 shadow-sm"
              >
                <span className="font-mono text-xs font-semibold text-brand">{step.num}</span>
                <h3 className="mt-2 font-display text-lg font-semibold text-text-primary">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-background py-16 md:py-20">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 px-5 text-center md:px-8">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-text-primary md:text-4xl">
            Ready to try the guest booking flow?
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-text-secondary sm:text-base">
            Pick any demo clinic to explore live scheduling, temporary holds, email verification,
            and browser video rooms.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/book"
              className="inline-flex items-center justify-center rounded-full bg-brand px-7 py-3 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand-hover"
            >
              Book appointment
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-full border border-border bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:border-brand"
            >
              Open staff workspace
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-8 text-xs text-text-secondary sm:flex-row md:px-8 lg:px-12">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span>Portfolio demo · Synthetic data only. Not for real clinical use.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/book" className="hover:text-brand">
              Clinics
            </Link>
            <Link href="/manage" className="hover:text-brand">
              Manage booking
            </Link>
            <Link href="/login" className="hover:text-brand">
              Staff login
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
