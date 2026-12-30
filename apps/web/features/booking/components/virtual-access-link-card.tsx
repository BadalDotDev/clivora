'use client';

import { Check, Copy, ExternalLink, Video } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';

type VirtualAccessLinkCardProps = {
  clinicSlug: string;
  manageToken: string;
};

/**
 * Provides an in-memory fragment URL (`/consult/<slug>#token=<manageToken>`) for
 * virtual consultations without rendering the raw token in visible text or persisting it.
 */
export function VirtualAccessLinkCard({ clinicSlug, manageToken }: VirtualAccessLinkCardProps) {
  const [copied, setCopied] = useState(false);
  const relativeHref = `/consult/${encodeURIComponent(clinicSlug)}#token=${encodeURIComponent(manageToken)}`;

  async function handleCopy() {
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${relativeHref}` : relativeHref;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      notify.success('Consultation link copied');
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      setCopied(false);
      notify.error('Could not copy link. Please copy it manually.');
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-brand/30 bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand">
          <Video size={17} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h3 className="font-display text-base font-semibold text-text-primary">
            Your video consultation link
          </h3>
          <p className="text-xs leading-relaxed text-text-secondary">
            Save this private link before leaving this page. For your security, we do not email the
            raw link. If you lose it, you can request a one-time recovery code using your booking
            reference and email.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-full"
          onClick={() => void handleCopy()}
        >
          {copied ? (
            <Check size={14} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
          )}
          {copied ? 'Link copied' : 'Copy secure link'}
        </Button>
        <a
          href={relativeHref}
          referrerPolicy="no-referrer"
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Open consultation room
          <ExternalLink size={13} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
