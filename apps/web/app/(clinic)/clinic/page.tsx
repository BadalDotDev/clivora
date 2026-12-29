import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Clinic · Clivora',
  description: 'Clinic administration workspace for Clivora.',
};

const CLINIC_MODULES = [
  {
    title: 'Appointments',
    href: '/clinic/appointments',
    description:
      'Monitor daily appointments, inspect bookings, manage statuses, and review cancellations.',
  },
  {
    title: 'Branches',
    href: '/clinic/branches',
    description: 'Create, edit, and activate or deactivate clinic branch locations.',
  },
  {
    title: 'Services',
    href: '/clinic/services',
    description: 'Configure offered services, optional categories, and allowed visit types.',
  },
  {
    title: 'Doctors',
    href: '/clinic/doctors',
    description: 'Invite doctors, edit profiles, assign branches/services, and manage schedules.',
  },
  {
    title: 'Closures',
    href: '/clinic/closures',
    description: 'Schedule clinic-wide holidays and branch-specific closure dates.',
  },
  {
    title: 'Settings',
    href: '/clinic/settings',
    description:
      'Update clinic name, time zone, booking notice, cancellation window, and payment mode.',
  },
] as const;

export default function ClinicWorkspacePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
          Clinic workspace
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage branches, services, doctors, and clinic settings.
        </p>
      </div>

      <section
        aria-label="Clinic management modules"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        {CLINIC_MODULES.map((module) => (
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
