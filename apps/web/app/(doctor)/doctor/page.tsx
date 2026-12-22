import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Doctor · Clivora',
  description: 'Doctor schedule and consultation workspace for Clivora.',
};

export default function DoctorWorkspacePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Doctor workspace
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage your availability schedule and upcoming consultations.
        </p>
      </div>

      <section className="space-y-2 rounded-lg border border-border bg-surface p-6">
        <p className="text-sm font-medium text-text-primary">No doctor modules are active yet</p>
        <p className="text-sm leading-relaxed text-text-secondary">
          Availability management and consultation workflows will appear here in upcoming phases.
        </p>
        <p className="pt-2 text-xs text-text-secondary">Portfolio demo · Synthetic data only</p>
      </section>
    </div>
  );
}
