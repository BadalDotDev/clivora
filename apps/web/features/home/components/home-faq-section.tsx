'use client';

import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

type FaqItem = {
  id: string;
  question: string;
  answer: ReactNode;
};

const PATIENT_FAQS: readonly FaqItem[] = [
  {
    id: 'account',
    question: 'Do I need to create an account to book an appointment?',
    answer:
      'No. Patients book as guests using a quick 6-digit email verification code. You do not need to create a password or remember a login.',
  },
  {
    id: 'hold',
    question: 'How does the temporary slot hold work?',
    answer:
      'When you select an available time slot and continue, that slot is temporarily held for you while you verify your email and complete booking. If the timer expires before confirmation, the slot opens back up for other patients.',
  },
  {
    id: 'payment',
    question: 'How do I pay for my appointment?',
    answer:
      'Each clinic configures its payment mode — either pay at the clinic during your visit or online checkout through Razorpay.',
  },
  {
    id: 'video',
    question: 'How do I join a video consultation?',
    answer:
      'After confirming a virtual appointment, you receive a private consultation link right on the confirmation screen. Open it in a modern browser to check your camera and microphone before joining your 1:1 visit — no app download required.',
  },
  {
    id: 'lost-link',
    question: 'What if I lose my video consultation link?',
    answer: (
      <>
        Visit your clinic&apos;s consultation page at{' '}
        <span className="font-mono text-xs text-text-primary">/consult/&lt;clinic-slug&gt;</span>{' '}
        (use the same clinic slug from its booking link in the{' '}
        <Link href="/book" className="font-medium text-brand underline underline-offset-2">
          clinic directory
        </Link>
        ). From there, request a fresh one-time recovery code using your 8-character booking
        reference and verified email address.
      </>
    ),
  },
  {
    id: 'rx',
    question: 'Where can I find my digital prescription (Rx) and past visits?',
    answer: (
      <>
        Once your doctor completes the appointment and publishes a prescription, open your booking
        in{' '}
        <Link href="/manage" className="font-medium text-brand underline underline-offset-2">
          Manage booking
        </Link>{' '}
        to read wrap-up notes, download your prescription PDF, leave feedback, or rebook a
        follow-up. You can also look up your clinic visit history there using a 6-digit email
        verification code.
      </>
    ),
  },
  {
    id: 'manage',
    question: 'Can I reschedule or cancel my appointment later?',
    answer: (
      <>
        Yes. Go to{' '}
        <Link href="/manage" className="font-medium text-brand underline underline-offset-2">
          Manage booking
        </Link>{' '}
        and enter two details: your{' '}
        <span className="font-medium text-text-primary">clinic identifier</span> (the short slug in
        the clinic&apos;s{' '}
        <span className="font-mono text-xs text-text-primary">/book/&lt;clinic-slug&gt;</span> URL)
        and your <span className="font-medium text-text-primary">private management token</span>{' '}
        (for virtual visits, this is the value after{' '}
        <span className="font-mono text-xs text-text-primary">#token=</span> in your saved
        consultation link). If a paid booking is cancelled within policy, it is flagged for manual
        refund review.
      </>
    ),
  },
];

export function HomeFaqSection() {
  const [openId, setOpenId] = useState<string | null>(PATIENT_FAQS[0]?.id ?? null);

  return (
    <section id="faqs" className="border-t border-border bg-background py-16 md:py-20">
      <div className="mx-auto max-w-4xl px-5 md:px-8">
        <div className="mb-10 space-y-2 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand">Patient FAQs</p>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-text-primary md:text-4xl">
            Common questions before you book.
          </h2>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-text-secondary sm:text-base">
            Quick answers on guest booking, slot holds, video consultations, digital prescriptions,
            and managing visits.
          </p>
        </div>

        <div className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {PATIENT_FAQS.map((faq) => {
            const isOpen = openId === faq.id;
            const panelId = `faq-panel-${faq.id}`;
            const buttonId = `faq-button-${faq.id}`;

            return (
              <div key={faq.id}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : faq.id)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-text-primary transition-colors hover:bg-surface-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6 sm:py-5 sm:text-base"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      size={18}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className={`shrink-0 text-text-secondary transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-brand' : ''
                      }`}
                    />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className="px-5 pb-5 text-sm leading-relaxed text-text-secondary sm:px-6"
                >
                  {faq.answer}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
