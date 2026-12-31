'use client';

import { Activity, ArrowLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { BrandMark } from '@/components/ui/brand-mark';
import { Button } from '@/components/ui/button';

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

function ErrorIllustration() {
  return (
    <div className="relative mx-auto flex h-44 w-64 items-center justify-center" aria-hidden="true">
      <div className="h-32 w-32 rounded-full bg-danger-subtle blur-2xl" />
      <div className="absolute flex h-28 w-44 rotate-2 flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-md">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
          <span className="h-2.5 w-16 rounded-full bg-surface-muted" />
        </div>
        <svg viewBox="0 0 140 32" fill="none" className="h-8 w-full text-brand">
          <path
            d="M2 16H36L46 6L58 26L68 16H94"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="110" cy="16" r="4" fill="#BA1A1A" fillOpacity="0.25" />
          <circle cx="110" cy="16" r="2" fill="#BA1A1A" />
        </svg>
      </div>
      <div className="absolute left-6 top-3 flex h-12 w-12 -rotate-6 items-center justify-center rounded-2xl border border-danger/20 bg-white/95 shadow-md backdrop-blur-md">
        <Activity size={22} strokeWidth={1.8} className="text-danger" />
      </div>
    </div>
  );
}

export default function RouteError({ reset }: GlobalErrorProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-16 text-center">
      <div className="w-full max-w-md space-y-6">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="font-display text-lg font-semibold tracking-tight text-text-primary">
            Clivora
          </span>
        </Link>

        <ErrorIllustration />

        <div className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            Something went wrong
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary sm:text-base">
            We hit an unexpected issue loading this view. Please try again or return home.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Button type="button" onClick={reset} className="h-11 rounded-full px-6">
            <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
            Try again
          </Button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-surface px-5 text-sm font-semibold text-text-primary transition-colors hover:border-brand hover:bg-surface-muted"
          >
            <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
            Back home
          </Link>
        </div>
      </div>
    </main>
  );
}
