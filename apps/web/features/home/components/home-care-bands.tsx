import Link from 'next/link';
import { BrandMark } from '@/components/ui/brand-mark';
import { HomeFaqSection } from '@/features/home/components/home-faq-section';
import { HomePostVisitSection } from '@/features/home/components/home-post-visit-section';
import { HomeVisitModes } from '@/features/home/components/home-visit-modes';

const STEPS = [
  {
    num: '01',
    title: 'Choose clinic, branch, service & doctor',
    body: 'Select a clinic, pick the branch and visit service, and view available clinicians.',
    badgeClass: 'bg-brand text-brand-foreground',
  },
  {
    num: '02',
    title: 'Hold real-time slot (no account)',
    body: 'Place a temporary hold on an open slot as a guest without creating a password.',
    badgeClass: 'border border-brand/30 bg-brand-subtle text-text-primary',
  },
  {
    num: '03',
    title: 'Verify with 6-digit email OTP',
    body: 'Confirm your booking email with a quick 6-digit one-time verification code.',
    badgeClass: 'border border-brand/30 bg-brand-subtle text-text-primary',
  },
  {
    num: '04',
    title: 'Confirm & join in-person or video',
    body: 'Complete pay-at-clinic or online checkout, join in person or via browser video, and access your digital Rx PDF afterward.',
    badgeClass: 'border border-brand bg-surface text-brand',
  },
] as const;

export function HomeCareBands() {
  return (
    <>
      <HomeVisitModes />

      <section
        id="how-it-works"
        className="border-b border-border bg-background py-14 text-text-primary md:py-20"
      >
        <div className="mx-auto max-w-7xl px-5 md:px-8 lg:px-12">
          <div className="mb-12 grid grid-cols-1 items-end gap-6 md:mb-14 lg:grid-cols-12">
            <div className="flex flex-col gap-2.5 lg:col-span-7">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">
                How It Works
              </span>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-text-primary md:text-5xl">
                Four calm steps from clinic choice to visit.
              </h2>
            </div>
            <div className="lg:col-span-5 lg:pb-1">
              <p className="max-w-md text-sm leading-relaxed text-text-secondary md:text-base">
                Built around guest booking — no account creation, no phone trees.
              </p>
            </div>
          </div>

          <div className="relative">
            <div
              className="absolute left-0 right-0 top-5 hidden h-px bg-border lg:block"
              aria-hidden="true"
            />
            <ol className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4 lg:gap-7">
              {STEPS.map((step) => (
                <li key={step.num} className="relative flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={`relative z-10 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums ${step.badgeClass}`}
                    >
                      {step.num}
                    </span>
                    <span className="h-px flex-1 bg-border lg:hidden" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-xl font-semibold leading-snug text-text-primary">
                      {step.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-text-secondary">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <HomePostVisitSection />

      <HomeFaqSection />

      <section className="bg-gradient-to-br from-ink-surface via-[#322d47] to-brand py-12 text-ink-foreground md:py-16">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-5 md:px-8 lg:flex-row lg:items-center lg:px-12">
          <div className="max-w-2xl space-y-2.5">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-white md:text-5xl">
              Ready to book your next visit?
            </h2>
            <p className="text-sm leading-relaxed text-brand-subtle md:text-base">
              Pick a clinic to view live scheduling, hold an open slot, and confirm in minutes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/book"
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-brand-subtle px-7 py-3.5 text-sm font-semibold text-ink-surface transition-colors hover:bg-white"
            >
              Book appointment
            </Link>
            <Link
              href="/manage"
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
            >
              Manage booking
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-8 text-xs text-text-secondary sm:flex-row md:px-8 lg:px-12">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span>Portfolio demo · Synthetic data only. Not for real clinical use.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/book" className="hover:text-brand">
              Clinics
            </Link>
            <Link href="/manage" className="hover:text-brand">
              Manage booking
            </Link>
            <Link href="/login" className="hover:text-brand">
              Staff login
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
