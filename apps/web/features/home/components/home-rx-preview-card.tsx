import { Download, Star } from 'lucide-react';
import Link from 'next/link';
import { BrandMark } from '@/components/ui/brand-mark';

const SAMPLE_MEDICATIONS = [
  {
    name: 'Cetirizine 10 mg',
    directions: '1 tablet once daily at bedtime',
    duration: '7 days',
  },
  {
    name: 'Saline Nasal Spray 0.9%',
    directions: '2 sprays each nostril morning & night',
    duration: '10 days',
  },
] as const;

export function HomeRxPreviewCard() {
  return (
    <div className="rounded-2xl border border-border bg-background p-5 sm:p-7">
      <div
        aria-label="Sample published digital prescription preview"
        className="overflow-hidden rounded-xl border border-border bg-surface shadow-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-muted/60 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <div className="flex flex-col">
              <span className="font-display text-sm font-semibold text-text-primary">
                Harborview Clinic
              </span>
              <span className="text-xs text-text-secondary">Digital Prescription · Published</span>
            </div>
          </div>
          <span className="rounded-full bg-brand-subtle px-2.5 py-0.5 font-mono text-xs font-medium text-text-primary tabular-nums">
            Ref 770E8400
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 border-b border-border px-5 py-3.5 text-xs">
          <div className="flex flex-col">
            <span className="text-text-secondary">Clinician</span>
            <span className="font-semibold text-text-primary">Dr. Ananya Rao</span>
            <span className="text-text-secondary">General Medicine</span>
          </div>
          <div className="flex flex-col text-right">
            <span className="text-text-secondary">Patient</span>
            <span className="font-semibold text-text-primary">Aarav Sharma</span>
            <span className="font-mono text-text-secondary tabular-nums">30 Dec 2026</span>
          </div>
        </div>

        <div className="flex flex-col gap-3 px-5 py-4">
          <span className="font-mono text-xs font-medium uppercase tracking-wider text-brand">
            Rx · Medications
          </span>

          {SAMPLE_MEDICATIONS.map((med) => (
            <div
              key={med.name}
              className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2.5"
            >
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-text-primary">{med.name}</span>
                <span className="text-xs text-text-secondary">{med.directions}</span>
              </div>
              <span className="shrink-0 font-mono text-xs font-medium text-text-primary tabular-nums">
                {med.duration}
              </span>
            </div>
          ))}

          <div className="flex flex-col gap-1 border-t border-border pt-2.5">
            <span className="text-xs font-medium text-text-secondary">Wrap-up notes</span>
            <p className="text-xs leading-relaxed text-text-primary">
              Keep hydrated and avoid cold drafts. Book a quick video follow-up if symptoms persist
              past day 5.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-muted/60 px-5 py-3.5">
          <div className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
            <Star size={14} className="fill-brand text-brand" aria-hidden="true" />
            <span>Rate visit (1–5) · Rebook in 1 click</span>
          </div>
          <Link
            href="/manage"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-brand-foreground transition-colors hover:bg-brand-hover"
          >
            <Download size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Download PDF</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
