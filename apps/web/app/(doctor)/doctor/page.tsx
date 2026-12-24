import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Doctor · Clivora',
  description: 'Doctor schedule and consultation workspace for Clivora.',
};

const DOCTOR_MODULES = [
  {
    title: 'Availability',
    href: '/doctor/availability',
    description: 'Configure weekly working blocks across your assigned branches.',
  },
  {
    title: 'Time off',
    href: '/doctor/time-off',
    description: 'Schedule leave dates and confirm cancellation of overlapping bookings.',
  },
] as const;

export default function DoctorWorkspacePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Doctor workspace
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage your weekly availability schedule and time off.
        </p>
      </div>

      <section
        aria-label="Doctor scheduling modules"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        {DOCTOR_MODULES.map((module) => (
          <Link
            key={module.href}
            href={module.href}
            className="group space-y-1.5 rounded-lg border border-border bg-surface p-5 transition-colors hover:border-border-strong hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <h2 className="text-base font-semibold text-text-primary group-hover:text-brand">
              {module.title}
            </h2>
            <p className="text-sm leading-relaxed text-text-secondary">{module.description}</p>
          </Link>
        ))}
      </section>

      <p className="text-xs text-text-secondary">Portfolio demo · Synthetic data only</p>
    </div>
  );
}
