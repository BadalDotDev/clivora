import Link from 'next/link';

const TRUST_ITEMS = [
  'Guest booking · No account',
  'Real-time slot hold',
  'Browser 1:1 video',
  'Digital Rx PDFs',
] as const;

export function HomeHero() {
  return (
    <section className="bg-background pb-12 pt-8 md:pb-16 md:pt-12">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-5 md:px-8 lg:grid-cols-12 lg:px-12">
        <div className="flex flex-col gap-5 lg:col-span-6">
          <div className="clivora-hero-rise-1 inline-flex items-center gap-2 self-start rounded-full bg-brand-subtle px-3.5 py-1.5">
            <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider text-text-primary">
              Clinic discovery &amp; booking
            </span>
          </div>

          <h1 className="clivora-hero-rise-2 font-display text-4xl font-semibold leading-[1.08] tracking-tight text-text-primary sm:text-5xl lg:text-[58px]">
            Care that fits your day, not a waiting room.
          </h1>

          <p className="clivora-hero-rise-3 max-w-xl text-base leading-relaxed text-text-secondary sm:text-lg">
            Browse clinics, hold an open in-person or browser video slot in real time, verify with a
            quick email code, and access your digital Rx after the visit — no account needed.
          </p>

          <div className="clivora-hero-rise-4 flex flex-col items-stretch gap-3 pt-1 sm:flex-row sm:items-center sm:gap-4">
            <Link
              href="/book"
              className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-brand px-7 py-3.5 text-sm font-semibold text-brand-foreground transition-all hover:-translate-y-0.5 hover:bg-brand-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-base"
            >
              Book appointment
            </Link>
            <a
              href="#clinics"
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface px-6 py-3.5 text-sm font-semibold text-text-primary transition-all hover:-translate-y-0.5 hover:border-brand hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-base"
            >
              Browse clinics
              <span aria-hidden="true">↓</span>
            </a>
          </div>

          <ul className="clivora-hero-rise-4 mt-1 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4 text-xs font-medium text-text-secondary sm:text-sm">
            {TRUST_ITEMS.map((item) => (
              <li key={item} className="inline-flex items-center gap-2 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-6">
          <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-border bg-surface-muted shadow-md lg:aspect-[16/10]">
            <video
              src="/brand/hero-consultation.mp4"
              poster="/brand/hero-consultation-poster.jpg"
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-label="Clinician welcoming a patient in a bright consultation room"
              className="h-full w-full object-cover object-right"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-surface/20 via-transparent to-transparent"
              aria-hidden="true"
            />

            <div className="clivora-glass-chip clivora-chip-float-1 absolute left-4 top-4 hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-text-primary sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
              In-person or video room
            </div>
            <div className="clivora-glass-chip clivora-chip-float-2 absolute right-4 top-14 hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-text-primary sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
              Clinic-local slots
            </div>
            <div className="clivora-glass-chip clivora-chip-float-3 absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-text-primary">
              <span className="h-2 w-2 rounded-full bg-info" aria-hidden="true" />
              Digital Rx
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
