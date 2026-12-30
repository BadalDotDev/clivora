'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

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
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-brand/30 bg-brand-subtle/40 p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-text-primary">Your video consultation link</h3>
        <p className="text-xs leading-relaxed text-text-secondary">
          Save this private link before leaving this page. For your security, we do not email the
          raw link. If you lose it, you can request a one-time recovery code using your booking
          reference and email.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => void handleCopy()}>
          {copied ? 'Link copied' : 'Copy secure link'}
        </Button>
        <a
          href={relativeHref}
          referrerPolicy="no-referrer"
          className="inline-flex h-8 items-center justify-center rounded-md bg-brand px-3 text-xs font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Open consultation room
        </a>
      </div>
    </div>
  );
}
