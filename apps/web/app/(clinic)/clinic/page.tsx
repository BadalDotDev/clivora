import {
  BriefcaseMedical,
  Building2,
  Calendar,
  CalendarOff,
  Settings,
  Stethoscope,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Clinic Overview · Clivora',
  description: 'Manage daily appointments, branches, services, doctors, closures, and settings.',
};

const CLINIC_MODULES = [
  {
    icon: Calendar,
    title: 'Appointments',
    href: '/clinic/appointments',
    description:
      'Monitor daily appointments, inspect bookings, manage statuses, and review cancellations.',
  },
  {
    icon: Building2,
    title: 'Branches',
    href: '/clinic/branches',
    description: 'Create, edit, and activate or deactivate clinic branch locations.',
  },
  {
    icon: BriefcaseMedical,
    title: 'Services',
    href: '/clinic/services',
    description: 'Configure offered services, optional categories, and allowed visit types.',
  },
  {
    icon: Stethoscope,
    title: 'Doctors',
    href: '/clinic/doctors',
    description: 'Invite doctors, edit profiles, assign branches and services, and set schedules.',
  },
  {
    icon: CalendarOff,
    title: 'Closures',
    href: '/clinic/closures',
    description: 'Schedule clinic-wide holidays and branch-specific closure dates.',
  },
  {
    icon: Settings,
    title: 'Settings',
    href: '/clinic/settings',
    description:
      'Update clinic name, time zone, booking notice, cancellation window, and payment mode.',
  },
] as const;

export default function ClinicOverviewPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary">
          Overview
        </h1>
        <p className="text-sm leading-relaxed text-text-secondary">
          Manage branches, services, doctors, closures, and clinic settings.
        </p>
      </div>

      <section
        aria-label="Clinic management modules"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {CLINIC_MODULES.map((module) => {
          const Icon = module.icon;
          return (
            <Link
              key={module.href}
              href={module.href}
              className="group flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-subtle text-brand">
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-text-primary group-hover:text-brand">
                  {module.title}
                </h2>
                <p className="text-sm leading-relaxed text-text-secondary">{module.description}</p>
              </div>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
