import { ArrowLeft, CalendarSearch } from 'lucide-react';
import Link from 'next/link';
import { BrandMark } from '@/components/ui/brand-mark';

function NotFoundIllustration() {
  return (
    <div className="relative mx-auto flex h-44 w-64 items-center justify-center" aria-hidden="true">
      <div className="h-32 w-32 rounded-full bg-brand-subtle/80 blur-2xl" />
      <div className="absolute flex h-28 w-44 -rotate-3 flex-col justify-between rounded-2xl border border-border bg-surface p-4 shadow-md">
        <div className="flex items-center justify-between">
          <span className="h-2.5 w-14 rounded-full bg-brand-subtle" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <span className="h-3 rounded bg-surface-muted" />
          <span className="h-3 rounded bg-brand/20" />
          <span className="h-3 rounded bg-surface-muted" />
        </div>
      </div>
      <div className="absolute right-6 top-3 flex h-14 w-14 rotate-6 items-center justify-center rounded-2xl border border-white/80 bg-white/90 shadow-md backdrop-blur-md">
        <CalendarSearch size={24} strokeWidth={1.8} className="text-brand" />
      </div>
      <span className="absolute bottom-3 left-5 rounded-full border border-border bg-surface px-3 py-1 font-mono text-xs font-semibold text-brand shadow-sm">
        404
      </span>
    </div>
  );
}

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-16 text-center">
      <div className="w-full max-w-md space-y-6">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="font-display text-lg font-semibold tracking-tight text-text-primary">
            Clivora
          </span>
        </Link>

        <NotFoundIllustration />

        <div className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
            Page not found
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary sm:text-base">
            The page you&apos;re looking for may have moved or the link may be incorrect.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/book"
            className="inline-flex h-11 items-center justify-center rounded-full bg-brand px-6 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand-hover"
          >
            Browse clinics
          </Link>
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
