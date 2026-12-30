'use client';

import type { ClinicAppointmentDetail } from '@clivora/shared';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import { getAppointmentErrorMessage } from '../services/appointment-errors';
import {
  formatAppointmentDateTime,
  formatAuditAction,
  PAYMENT_BADGE_CLASSES,
  PAYMENT_MODE_LABELS,
  PAYMENT_STATUS_LABELS,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '../utils/appointment-display.utils';
import { AppointmentActionControls } from './appointment-action-controls';

type AppointmentDetailPanelProps = {
  appointment: ClinicAppointmentDetail | undefined;
  timezone: string;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isBusy: boolean;
  allowCancel?: boolean;
  showVideoLink?: boolean;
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
  onClose,
  onComplete,
  onNoShow,
  onCancel,
}: AppointmentDetailPanelProps) {
  return (
    <aside
      aria-label="Appointment details"
      className="space-y-4 rounded-lg border border-border bg-surface p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-text-primary">
            Appointment details
          </h2>
          {appointment && (
            <p className="font-mono text-xs text-text-secondary">
              Ref: {appointment.bookingReference}
            </p>
          )}
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>

      {isLoading && <p className="text-sm text-text-secondary">Loading details…</p>}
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
            <Alert variant="warning">Refund review required — no refund has been processed.</Alert>
          )}

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailRow
              label="Time"
              value={`${formatAppointmentDateTime(appointment.startsAt, timezone)} (${timezone})`}
            />
            <DetailRow label="Visit type" value={VISIT_TYPE_LABELS[appointment.visitType]} />
            <DetailRow
              label="Patient"
              value={
                appointment.patient
                  ? `${appointment.patient.name} · ${appointment.patient.email} · ${appointment.patient.phone}`
                  : 'Unconfirmed hold (no patient yet)'
              }
            />
            <DetailRow
              label="Doctor"
              value={`${appointment.doctor.name ?? appointment.doctor.specialty} (${appointment.doctor.specialty})`}
            />
            <DetailRow
              label="Branch"
              value={`${appointment.branch.name}, ${appointment.branch.city}`}
            />
            <DetailRow label="Service" value={appointment.service.name} />
            <DetailRow label="Payment mode" value={PAYMENT_MODE_LABELS[appointment.paymentMode]} />
            <DetailRow
              label="Fee / Refunded"
              value={`${formatPaiseAsInr(appointment.pricePaise)} / ${formatPaiseAsInr(appointment.refundedPaise)}`}
            />
            {appointment.reason && (
              <div className="sm:col-span-2">
                <DetailRow label="Reason" value={appointment.reason} />
              </div>
            )}
          </dl>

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
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-text-secondary">{label}</dt>
      <dd className="mt-0.5 text-text-primary">{value}</dd>
    </div>
  );
}
