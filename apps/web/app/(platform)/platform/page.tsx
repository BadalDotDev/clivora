import { ArrowRight, Building2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Overview · Clivora',
  description: 'Manage clinics, schedules, and administrator invitations.',
};

export default function PlatformOverviewPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary">
          Overview
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage clinic onboarding, slugs, time zones, and administrator invitations.
        </p>
      </div>

      <section aria-label="Management modules" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href="/platform/clinics"
          className="group flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <div className="space-y-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-subtle text-brand">
              <Building2 size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-text-primary group-hover:text-brand">
                Clinics
              </h2>
              <p className="text-sm leading-relaxed text-text-secondary">
                Create clinics, configure slugs and settings, and invite clinic administrators.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
            Manage clinics <ArrowRight size={14} aria-hidden="true" />
          </span>
        </Link>
      </section>
    </div>
  );
}
