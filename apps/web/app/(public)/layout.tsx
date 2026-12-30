import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/ui/brand-mark';

export default function PublicBookingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-text-primary">
      <div className="sticky top-3 z-40 px-3 sm:px-6 md:top-4">
        <header className="clivora-glass-nav mx-auto flex max-w-5xl items-center justify-between gap-4 rounded-full px-4 py-2.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <BrandMark size="sm" />
            <span className="font-display text-lg font-semibold tracking-tight text-text-primary">
              Clivora
            </span>
          </Link>

          <nav aria-label="Public navigation" className="flex items-center gap-2 text-sm sm:gap-4">
            <Link
              href="/book"
              className="whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Book appointment
            </Link>
            <Link
              href="/manage"
              className="hidden whitespace-nowrap rounded-full px-3 py-1.5 text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface sm:inline-flex"
            >
              Manage booking
            </Link>
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Staff login
            </Link>
          </nav>
        </header>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-text-secondary sm:flex-row sm:px-6">
          <p>Clivora · Online appointment scheduling and video visits.</p>
          <p>Guest booking — no account required.</p>
        </div>
      </footer>
    </div>
  );
}
