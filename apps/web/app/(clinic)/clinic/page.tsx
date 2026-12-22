import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Clinic · Clivora',
  description: 'Clinic administration workspace for Clivora.',
};

export default function ClinicWorkspacePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Clinic workspace
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage branches, services, doctors, and clinic operations.
        </p>
      </div>

      <section className="space-y-2 rounded-lg border border-border bg-surface p-6">
        <p className="text-sm font-medium text-text-primary">No clinic modules are active yet</p>
        <p className="text-sm leading-relaxed text-text-secondary">
          Branch, service, and doctor management workflows will appear here in upcoming phases.
        </p>
        <p className="pt-2 text-xs text-text-secondary">Portfolio demo · Synthetic data only</p>
      </section>
    </div>
  );
}
