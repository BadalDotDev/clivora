import type { ReactNode } from 'react';

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-brand text-brand-foreground"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M7 2.25V11.75M2.25 7H11.75"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

const PRODUCT_POINTS = [
  {
    title: 'Multi-clinic workspace',
    description: 'Manage branches, services, and staff roles under one platform.',
  },
  {
    title: 'Guest patient booking',
    description: 'Patients book appointments online without creating an account.',
  },
  {
    title: 'Role-based staff access',
    description: 'Dedicated access for platform admins, clinic admins, and doctors.',
  },
] as const;

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface lg:grid lg:grid-cols-[minmax(0,44%)_minmax(0,56%)]">
      {/* Compact brand header on mobile and tablet */}
      <header className="flex items-center justify-between border-b border-border bg-surface-muted px-6 py-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-base font-semibold tracking-tight text-text-primary">Clivora</span>
        </div>
        <span className="text-xs text-text-secondary">Staff portal</span>
      </header>

      {/* Editorial brand column on desktop */}
      <aside className="hidden border-r border-border bg-surface-muted px-12 py-12 lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-base font-semibold tracking-tight text-text-primary">Clivora</span>
        </div>

        <div className="max-w-md space-y-10">
          <div className="space-y-4">
            <p className="text-3xl font-semibold leading-tight tracking-tight text-text-primary">
              Scheduling and care coordination for independent clinics.
            </p>
            <p className="text-sm leading-relaxed text-text-secondary">
              A focused workspace for clinic teams to manage schedules, appointments, and virtual
              consultations without unnecessary complexity.
            </p>
          </div>

          <ul className="space-y-5 border-t border-border pt-8">
            {PRODUCT_POINTS.map((point) => (
              <li key={point.title} className="space-y-1">
                <p className="text-sm font-medium text-text-primary">{point.title}</p>
                <p className="text-sm leading-relaxed text-text-secondary">{point.description}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-text-secondary">Portfolio demo · Synthetic data only</p>
      </aside>

      {/* Focused sign-in surface */}
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 sm:px-10 lg:px-16">
        <div className="w-full max-w-[380px]">{children}</div>
        <p className="mt-12 text-center text-xs text-text-secondary lg:hidden">
          Portfolio demo · Synthetic data only
        </p>
      </main>
    </div>
  );
}
