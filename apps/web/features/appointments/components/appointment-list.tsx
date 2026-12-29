'use client';

import type { ClinicAppointmentSummary } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import { getAppointmentErrorMessage } from '../services/appointment-errors';
import {
  formatAppointmentDateTime,
  PAYMENT_BADGE_CLASSES,
  PAYMENT_STATUS_LABELS,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '../utils/appointment-display.utils';
import { AppointmentListMobile } from './appointment-list-mobile';

type AppointmentListProps = {
  appointments: ClinicAppointmentSummary[];
  timezone: string;
  selectedId: string | null;
  pagination: { page: number; pageSize: number; total: number; totalPages: number } | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  onSelect: (id: string) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
};

export function AppointmentList({
  appointments,
  timezone,
  selectedId,
  pagination,
  isLoading,
  isError,
  error,
  isFetching,
  onSelect,
  onPageChange,
  onRetry,
}: AppointmentListProps) {
  if (isLoading) {
    return (
      <div
        role="status"
        className="rounded-lg border border-border bg-surface px-6 py-12 text-center text-sm text-text-secondary"
      >
        Loading appointments…
      </div>
    );
  }

  if (isError && appointments.length === 0) {
    return (
      <div className="space-y-3 rounded-lg border border-border bg-surface p-6">
        <Alert variant="danger">{getAppointmentErrorMessage(error)}</Alert>
        <Button type="button" size="sm" variant="outline" disabled={isFetching} onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (appointments.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface px-6 py-12 text-center">
        <p className="text-sm font-medium text-text-primary">No appointments found</p>
        <p className="mt-1 text-sm text-text-secondary">
          Try adjusting your date range, search term, or filters.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {isError && (
        <Alert variant="warning">
          {getAppointmentErrorMessage(error)} Showing previously loaded appointments.
        </Alert>
      )}

      <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-muted/60 text-xs font-medium text-text-secondary">
            <tr>
              <th className="px-4 py-3">Date / Time</th>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Doctor / Branch</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {appointments.map((appt) => {
              const selected = appt.id === selectedId;
              return (
                <tr
                  key={appt.id}
                  className={selected ? 'bg-brand-subtle/40' : 'hover:bg-surface-muted/30'}
                >
                  <td className="whitespace-nowrap px-4 py-3 text-text-primary">
                    {formatAppointmentDateTime(appt.startsAt, timezone)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-text-secondary">
                    {appt.bookingReference}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-text-primary">
                      {appt.patient?.name ?? 'Guest hold'}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {appt.service.name} · {VISIT_TYPE_LABELS[appt.visitType]}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-text-primary">{appt.doctor.name ?? appt.doctor.specialty}</p>
                    <p className="text-xs text-text-secondary">{appt.branch.name}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[appt.status]}`}
                    >
                      {STATUS_LABELS[appt.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${PAYMENT_BADGE_CLASSES[appt.paymentStatus]}`}
                    >
                      {PAYMENT_STATUS_LABELS[appt.paymentStatus]}
                    </span>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {formatPaiseAsInr(appt.pricePaise)}
                      {appt.refundRequired ? ' · Refund review' : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant={selected ? 'primary' : 'outline'}
                      aria-pressed={selected}
                      onClick={() => onSelect(appt.id)}
                    >
                      {selected ? 'Viewing' : 'View'}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AppointmentListMobile
        appointments={appointments}
        timezone={timezone}
        selectedId={selectedId}
        onSelect={onSelect}
      />

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-sm">
          <p className="text-text-secondary">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pagination.page <= 1 || isFetching}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pagination.page >= pagination.totalPages || isFetching}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
