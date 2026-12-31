'use client';

import type { HistoryVerifyResponse } from '@clivora/shared';
import { CalendarPlus, FileText, Star } from 'lucide-react';
import Link from 'next/link';
import { formatAppointmentDateTime } from '@/features/appointments/utils/appointment-display.utils';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import { buildFollowUpHref } from './manage-post-consultation-card';

export function ManageHistoryList({ history }: { history: HistoryVerifyResponse | null }) {
  if (!history) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
        <p className="font-display text-lg font-semibold text-text-primary">
          Verify your email to view visits
        </p>
        <p className="mt-1 text-sm text-text-secondary">
          No account needed — verify once with a 6-digit code for this clinic.
        </p>
      </div>
    );
  }

  if (history.appointments.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
        <p className="font-display text-lg font-semibold text-text-primary">
          No appointments found
        </p>
        <p className="mt-1 text-sm text-text-secondary">
          We found no past or upcoming visits for this email at {history.clinicName}.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {history.appointments.map((item) => (
        <li
          key={item.bookingReference}
          className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-brand">
                {item.bookingReference}
              </span>
              <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium capitalize text-text-secondary">
                {item.status.replace('_', '-')}
              </span>
              {item.hasPublishedPrescription && (
                <span className="inline-flex items-center gap-1 rounded-full bg-success-subtle px-2 py-0.5 text-[11px] font-medium text-success">
                  <FileText size={11} aria-hidden="true" />
                  Rx ready
                </span>
              )}
              {item.hasFeedback && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-subtle px-2 py-0.5 text-[11px] font-medium text-brand">
                  <Star size={11} aria-hidden="true" />
                  Rated
                </span>
              )}
            </div>
            <p className="text-sm font-semibold text-text-primary">
              {item.serviceName} · {item.doctorLabel}
            </p>
            <p className="text-xs text-text-secondary">
              {formatAppointmentDateTime(item.startsAt, history.clinicTimezone)} · {item.branchName}{' '}
              · {formatPaiseAsInr(item.pricePaise)}
            </p>
          </div>

          {item.followUp && (
            <Link
              href={buildFollowUpHref(item.followUp)}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-xs font-semibold text-text-primary transition-colors hover:border-brand hover:text-brand"
            >
              <CalendarPlus size={13} aria-hidden="true" />
              Follow-up
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
