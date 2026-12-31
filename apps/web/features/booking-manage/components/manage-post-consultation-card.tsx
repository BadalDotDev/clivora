'use client';

import type { FollowUpPrefill, ManagedPostConsultationResponse } from '@clivora/shared';
import { CalendarPlus, Download, FileText } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { getManageBookingErrorMessage } from '../services/booking-manage-errors';
import { downloadManagedPrescriptionPdf } from '../services/post-consultation-manage.service';

export function buildFollowUpHref(followUp: FollowUpPrefill): string {
  const params = new URLSearchParams({
    branch: followUp.branchId,
    service: followUp.serviceId,
    visitType: followUp.visitType,
    doctor: followUp.doctorId,
  });
  return `/book/${encodeURIComponent(followUp.clinicSlug)}?${params.toString()}`;
}

type ManagePostConsultationCardProps = {
  clinicSlug: string;
  manageToken: string;
  bookingReference: string;
  data: ManagedPostConsultationResponse;
};

export function ManagePostConsultationCard({
  clinicSlug,
  manageToken,
  bookingReference,
  data,
}: ManagePostConsultationCardProps) {
  const [isDownloading, setIsDownloading] = useState(false);

  if (!data.consultationNote && !data.prescription && !data.followUp) {
    return null;
  }

  async function handleDownload() {
    setIsDownloading(true);
    try {
      await downloadManagedPrescriptionPdf({ clinicSlug, manageToken }, bookingReference);
    } catch (error) {
      notify.error(getManageBookingErrorMessage(error));
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <section
      aria-labelledby="post-visit-heading"
      className="space-y-5 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <FileText size={18} className="text-brand" aria-hidden="true" />
          <h3
            id="post-visit-heading"
            className="font-display text-lg font-semibold text-text-primary"
          >
            Visit summary &amp; prescription
          </h3>
        </div>
        {data.followUp && (
          <Link
            href={buildFollowUpHref(data.followUp)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-brand-foreground transition-colors hover:bg-brand-hover"
          >
            <CalendarPlus size={14} aria-hidden="true" />
            Book follow-up
          </Link>
        )}
      </div>

      {data.consultationNote && (
        <div className="space-y-2 text-sm">
          {data.consultationNote.diagnosis && (
            <p className="font-semibold text-text-primary">{data.consultationNote.diagnosis}</p>
          )}
          <p className="whitespace-pre-line leading-relaxed text-text-secondary">
            {data.consultationNote.summary}
          </p>
          {(data.consultationNote.followUpAdvice || data.consultationNote.followUpDays) && (
            <p className="rounded-xl bg-brand-subtle/40 px-3.5 py-2.5 text-xs text-text-primary">
              <span className="font-semibold">Follow-up:</span>{' '}
              {data.consultationNote.followUpDays
                ? `Recommended in ${data.consultationNote.followUpDays} days. `
                : ''}
              {data.consultationNote.followUpAdvice ?? ''}
            </p>
          )}
        </div>
      )}

      {data.prescription && (
        <div className="space-y-3 rounded-xl border border-border bg-surface-muted/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-text-primary">Prescription</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isDownloading}
              onClick={() => void handleDownload()}
            >
              <Download size={14} aria-hidden="true" />
              {isDownloading ? 'Preparing PDF…' : 'Download PDF'}
            </Button>
          </div>
          <ul className="space-y-2 text-xs text-text-primary">
            {data.prescription.items.map((item, idx) => (
              <li
                key={`${item.name}-${idx}`}
                className="rounded-lg border border-border/70 bg-surface p-3"
              >
                <p className="font-semibold">{item.name}</p>
                <p className="mt-0.5 text-text-secondary">
                  {item.dosage} · {item.frequency} · {item.duration}
                </p>
                {item.instructions && (
                  <p className="mt-0.5 text-text-secondary">{item.instructions}</p>
                )}
              </li>
            ))}
          </ul>
          {data.prescription.notes && (
            <p className="text-xs text-text-secondary">Notes: {data.prescription.notes}</p>
          )}
        </div>
      )}
    </section>
  );
}
