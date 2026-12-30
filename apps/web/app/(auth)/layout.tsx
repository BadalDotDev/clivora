import { Building2, CalendarCheck2, Video } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/ui/brand-mark';

const PRODUCT_POINTS = [
  {
    icon: Building2,
    title: 'Clinic operations',
    description: 'Manage branches, services, doctor assignments, and holiday closures.',
  },
  {
    icon: CalendarCheck2,
    title: 'Guest patient booking',
    description: 'Patients reserve in-clinic and video slots without creating an account.',
  },
  {
    icon: Video,
    title: 'Integrated video visits',
    description: 'Host scheduled 1:1 consultations directly from the browser.',
  },
] as const;

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background lg:grid lg:grid-cols-[minmax(0,48%)_minmax(0,52%)]">
      <header className="flex items-center justify-between border-b border-border bg-surface px-6 py-4 lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="font-display text-base font-semibold tracking-tight text-text-primary">
            Clivora
          </span>
        </Link>
        <span className="text-xs font-medium text-text-secondary">Staff sign in</span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center bg-background px-6 py-12 sm:px-10 lg:px-16">
        <div className="mb-8 hidden w-full max-w-[400px] lg:flex lg:items-center lg:justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="font-display text-lg font-semibold tracking-tight text-text-primary">
              Clivora
            </span>
          </Link>
        </div>

        <div className="w-full max-w-[400px] rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          {children}
        </div>

        <div className="mt-6 text-center">
          <Link
            href="/book"
            className="text-xs font-medium text-text-secondary transition-colors hover:text-brand"
          >
            Book as a patient →
          </Link>
        </div>
      </main>

      <aside className="hidden bg-ink-surface px-12 py-12 text-ink-foreground lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div className="flex items-center justify-between">
          <img src="/brand/logo-dark.png" alt="Clivora" className="h-8 w-auto object-contain" />
        </div>

        <div className="max-w-md space-y-10">
          <div className="space-y-4">
            <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-ink-foreground">
              Focused clinical scheduling for every team.
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Sign in to coordinate appointments, manage clinic availability, and join scheduled
              video consultations.
            </p>
          </div>

          <ul className="space-y-4">
            {PRODUCT_POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <li
                  key={point.title}
                  className="clivora-glass-dark flex items-start gap-3.5 rounded-xl p-4"
                >
                  <Icon
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-brand-subtle"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-ink-foreground">{point.title}</p>
                    <p className="text-xs leading-relaxed text-ink-muted">{point.description}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="text-xs text-ink-muted">Private staff access · Clivora</p>
      </aside>
    </div>
  );
}
