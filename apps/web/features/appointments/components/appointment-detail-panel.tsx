'use client';

import type { ClinicAppointmentDetail } from '@clivora/shared';
import { X } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/page-loader';
import { DoctorPostConsultationPanel } from '@/features/doctor-workspace/components/doctor-post-consultation-panel';
import { getAppointmentErrorMessage } from '../services/appointment-errors';
import {
  formatAppointmentDateTime,
  formatAuditAction,
  PAYMENT_BADGE_CLASSES,
  PAYMENT_STATUS_LABELS,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
} from '../utils/appointment-display.utils';
import { AppointmentActionControls } from './appointment-action-controls';
import { AppointmentDetailFields } from './appointment-detail-fields';

type AppointmentDetailPanelProps = {
  appointment: ClinicAppointmentDetail | undefined;
  timezone: string;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isBusy: boolean;
  allowCancel?: boolean;
  showVideoLink?: boolean;
  showPostConsultation?: boolean;
  onClose: () => void;
  onComplete: () => void;
  onNoShow: () => void;
  onCancel?: (reason?: string) => void;
};

export function AppointmentDetailPanel({
  appointment,
  timezone,
  isLoading,
  isError,
  error,
  isBusy,
  allowCancel = true,
  showVideoLink = false,
  showPostConsultation = false,
  onClose,
  onComplete,
  onNoShow,
  onCancel,
}: AppointmentDetailPanelProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-ink-surface/40 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Appointment details"
        className="relative z-10 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-surface p-5 shadow-lg sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
              Appointment details
            </h2>
            {appointment && (
              <p className="font-mono text-xs text-text-secondary">
                Ref: {appointment.bookingReference}
              </p>
            )}
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
            Close
          </Button>
        </div>

        {isLoading && <PageLoader compact label="Loading details…" />}
        {isError && !appointment && (
          <Alert variant="danger">{getAppointmentErrorMessage(error)}</Alert>
        )}

        {appointment && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[appointment.status]}`}
              >
                {STATUS_LABELS[appointment.status]}
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${PAYMENT_BADGE_CLASSES[appointment.paymentStatus]}`}
              >
                {PAYMENT_STATUS_LABELS[appointment.paymentStatus]}
              </span>
            </div>

            {appointment.refundRequired && (
              <Alert variant="warning">
                Refund review required — no refund has been processed.
              </Alert>
            )}

            <AppointmentDetailFields appointment={appointment} timezone={timezone} />

            {showVideoLink &&
              appointment.visitType === 'virtual' &&
              appointment.status === 'confirmed' && (
                <Link
                  href={`/doctor/appointments/${encodeURIComponent(appointment.id)}/video`}
                  className="inline-flex h-9 w-full items-center justify-center rounded-md bg-brand px-4 text-sm font-medium text-brand-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Open video consultation
                </Link>
              )}

            <AppointmentActionControls
              key={appointment.id}
              appointment={appointment}
              isBusy={isBusy}
              allowCancel={allowCancel}
              onComplete={onComplete}
              onNoShow={onNoShow}
              onCancel={onCancel}
            />

            {showPostConsultation &&
              (appointment.status === 'confirmed' || appointment.status === 'completed') && (
                <DoctorPostConsultationPanel
                  key={appointment.id}
                  appointmentId={appointment.id}
                  bookingReference={appointment.bookingReference}
                />
              )}

            <div className="space-y-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-text-primary">Activity history</h3>
              {appointment.auditHistory.length === 0 ? (
                <p className="text-xs text-text-secondary">No activity recorded yet.</p>
              ) : (
                <ul className="space-y-2">
                  {appointment.auditHistory.map((entry) => (
                    <li key={entry.id} className="rounded-md bg-surface-muted/60 px-3 py-2 text-xs">
                      <p className="font-medium text-text-primary">
                        {formatAuditAction(entry.action)}
                      </p>
                      <p className="text-text-secondary">
                        {formatAppointmentDateTime(entry.createdAt, timezone)}
                        {entry.reason ? ` · ${entry.reason}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
