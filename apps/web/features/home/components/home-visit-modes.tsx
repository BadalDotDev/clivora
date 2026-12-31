'use client';

import { ArrowRight, CreditCard, MailCheck, MapPin, Video } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

type VisitTab = 'video' | 'inperson';

export function HomeVisitModes() {
  const [tab, setTab] = useState<VisitTab>('video');

  return (
    <section id="visit-options" className="bg-ink-surface py-12 text-ink-foreground md:py-16">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-5 md:px-8 lg:grid-cols-12 lg:gap-12 lg:px-12">
        <div className="lg:col-span-6">
          <div className="rounded-xl border border-white/15 bg-white/10 p-2 backdrop-blur-md">
            <div className="overflow-hidden rounded-md">
              {tab === 'video' ? (
                <img
                  src="/clinics/video_consultation.jpg"
                  alt="Patient speaking with a clinician during a browser video consultation"
                  className="aspect-[4/3] w-full object-cover object-top"
                />
              ) : (
                <video
                  src="/brand/hero-consultation.mp4"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  aria-label="In-person consultation room preview"
                  className="aspect-[4/3] w-full origin-top-left scale-[1.12] object-cover object-top"
                />
              )}
            </div>
            <div className="flex items-center justify-between gap-4 px-3 py-3">
              <span className="text-sm font-semibold text-ink-foreground">
                {tab === 'video' ? 'Browser-based 1:1 Video' : 'In-Person Clinic Visit'}
              </span>
              <span className="font-mono text-xs font-medium text-brand-subtle">
                {tab === 'video' ? 'No app required' : 'Live branch slots'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-5 lg:col-span-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-subtle">
            In-Person &amp; 1:1 Browser Video
          </span>

          <div
            className="inline-flex items-center gap-1 self-start rounded-full border border-white/15 bg-white/10 p-1 backdrop-blur-md"
            role="tablist"
            aria-label="Consultation options"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'video'}
              onClick={() => setTab('video')}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:px-5 ${
                tab === 'video'
                  ? 'bg-brand-subtle text-ink-surface'
                  : 'text-ink-muted hover:text-white'
              }`}
            >
              Video Consultations
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inperson'}
              onClick={() => setTab('inperson')}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:px-5 ${
                tab === 'inperson'
                  ? 'bg-brand-subtle text-ink-surface'
                  : 'text-ink-muted hover:text-white'
              }`}
            >
              In-Person Visits
            </button>
          </div>

          <div className="flex flex-col gap-4">
            <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-ink-foreground md:text-5xl">
              {tab === 'video'
                ? '1:1 video visits right in your browser.'
                : 'Calm clinic visits, scheduled upfront.'}
            </h2>
            <p className="max-w-prose text-sm leading-relaxed text-ink-muted md:text-base">
              {tab === 'video'
                ? 'Book a scheduled video visit as a guest, verify with your 6-digit email OTP, and join directly from your browser.'
                : 'Pick your clinic branch, service, and doctor — then hold a real-time slot with pay-at-clinic or online checkout.'}
            </p>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-lg border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                {tab === 'video' ? (
                  <Video
                    size={18}
                    strokeWidth={1.75}
                    className="shrink-0 text-brand-subtle"
                    aria-hidden="true"
                  />
                ) : (
                  <MapPin
                    size={18}
                    strokeWidth={1.75}
                    className="shrink-0 text-brand-subtle"
                    aria-hidden="true"
                  />
                )}
                <span className="text-sm text-ink-foreground">
                  {tab === 'video' ? 'Browser 1:1 video room' : 'Branch & doctor picker'}
                </span>
              </div>
              <div className="flex items-center gap-3 rounded-lg border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
                {tab === 'video' ? (
                  <MailCheck
                    size={18}
                    strokeWidth={1.75}
                    className="shrink-0 text-brand-subtle"
                    aria-hidden="true"
                  />
                ) : (
                  <CreditCard
                    size={18}
                    strokeWidth={1.75}
                    className="shrink-0 text-brand-subtle"
                    aria-hidden="true"
                  />
                )}
                <span className="text-sm text-ink-foreground">
                  {tab === 'video' ? '6-digit email OTP check' : 'Pay-at-clinic or online'}
                </span>
              </div>
            </div>

            <div className="pt-1">
              <Link
                href="/book"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-subtle px-7 py-3.5 text-sm font-semibold text-ink-surface transition-all hover:bg-white active:scale-[0.98]"
              >
                {tab === 'video' ? (
                  <>
                    <Video size={16} strokeWidth={1.75} aria-hidden="true" />
                    Book Video Visit
                  </>
                ) : (
                  <>
                    Browse Clinics
                    <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                  </>
                )}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
