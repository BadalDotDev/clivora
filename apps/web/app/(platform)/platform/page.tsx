import type { Metadata } from 'next';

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

      <section className="space-y-2 rounded-lg border border-border bg-surface p-6">
        <p className="text-sm font-medium text-text-primary">No platform modules are active yet</p>
        <p className="text-sm leading-relaxed text-text-secondary">
          Clinic management and onboarding workflows will appear here in upcoming phases.
        </p>
        <p className="pt-2 text-xs text-text-secondary">Portfolio demo · Synthetic data only</p>
      </section>
    </div>
  );
}
