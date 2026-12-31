import { ArrowRight, FileText, MailCheck, Star } from 'lucide-react';
import Link from 'next/link';
import { HomeRxPreviewCard } from '@/features/home/components/home-rx-preview-card';

const POST_VISIT_FEATURES = [
  {
    icon: FileText,
    title: 'Published Digital Rx (PDF)',
    body: "View your doctor's published prescription and wrap-up notes from your private booking link, and download a formatted PDF anytime.",
  },
  {
    icon: MailCheck,
    title: 'OTP-Verified Visit History',
    body: 'Review past and upcoming visits at a clinic using a 6-digit email verification code — no password to remember.',
  },
  {
    icon: Star,
    title: 'Follow-Ups & Feedback',
    body: 'Rebook with the same doctor in a click and leave a quick 1–5 star rating after your completed visit.',
  },
] as const;

export function HomePostVisitSection() {
  return (
    <section id="digital-rx" className="bg-surface py-14 md:py-20">
      <div className="mx-auto max-w-7xl px-5 md:px-8 lg:px-12">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col gap-6 lg:col-span-6">
            <div className="flex flex-col gap-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                After Your Visit
              </p>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-text-primary md:text-5xl">
                Digital Rx &amp; follow-ups, without the paperwork.
              </h2>
              <p className="max-w-prose text-sm leading-relaxed text-text-secondary md:text-base">
                When your doctor completes the visit, your wrap-up notes, published prescription,
                and history stay within reach — still with no account required.
              </p>
            </div>

            <div>
              <Link
                href="/manage"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-brand transition-colors hover:border-brand hover:bg-surface-muted"
              >
                <span>Open Manage booking</span>
                <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-1 divide-y divide-border border-t border-border">
              {POST_VISIT_FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} className="flex items-start gap-4 py-4">
                    <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-brand">
                      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div className="flex flex-col gap-1">
                      <h3 className="font-display text-base font-semibold text-text-primary">
                        {feature.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-text-secondary">{feature.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6">
            <HomeRxPreviewCard />
          </div>
        </div>
      </div>
    </section>
  );
}
