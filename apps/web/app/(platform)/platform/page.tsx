import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Platform · Clivora',
  description: 'Platform administration workspace for Clivora.',
};

export default function PlatformWorkspacePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Platform workspace
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage clinic onboarding and platform-level administration.
        </p>
      </div>

      <section
        aria-label="Platform management modules"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <Link
          href="/platform/clinics"
          className="group space-y-1.5 rounded-lg border border-border bg-surface p-5 transition-colors hover:border-border-strong hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <h2 className="text-base font-semibold text-text-primary group-hover:text-brand">
            Clinics
          </h2>
          <p className="text-sm leading-relaxed text-text-secondary">
            Create clinics, configure slugs and settings, and invite clinic administrators.
          </p>
        </Link>
      </section>

      <p className="text-xs text-text-secondary">Portfolio demo · Synthetic data only</p>
    </div>
  );
}
