import Link from 'next/link';
import type { ReactNode } from 'react';

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-brand text-brand-foreground"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M7 2.25V11.75M2.25 7H11.75"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export default function PublicBookingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/book"
            className="inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <BrandMark />
            <span className="text-base font-semibold tracking-tight text-text-primary">
              Clivora
            </span>
          </Link>

          <nav aria-label="Public navigation" className="flex items-center gap-4 text-sm">
            <Link
              href="/book"
              className="whitespace-nowrap rounded-md px-2 py-1 font-medium text-text-primary hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Book appointment
            </Link>
            <Link
              href="/login"
              className="whitespace-nowrap rounded-md px-2 py-1 text-text-secondary hover:bg-surface-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Staff login
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-text-secondary sm:flex-row sm:px-6">
          <p>Portfolio demo · Synthetic data only. Do not enter real medical information.</p>
          <p>Guest booking — no account required.</p>
        </div>
      </footer>
    </div>
  );
}
