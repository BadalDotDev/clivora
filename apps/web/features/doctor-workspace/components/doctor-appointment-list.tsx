'use client';

import type { ClinicAppointmentsListResponse, ClinicAppointmentSummary } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/page-loader';
import { getAppointmentErrorMessage } from '@/features/appointments/services/appointment-errors';
import {
  formatAppointmentDateTime,
  PAYMENT_BADGE_CLASSES,
  PAYMENT_STATUS_LABELS,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '@/features/appointments/utils/appointment-display.utils';
import { DoctorAppointmentListMobile } from './doctor-appointment-list-mobile';
import { DoctorAppointmentPagination } from './doctor-appointment-pagination';

type DoctorAppointmentListProps = {
  appointments: ClinicAppointmentSummary[];
  timezone: string;
  selectedId: string | null;
  pagination: ClinicAppointmentsListResponse['pagination'] | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  onSelect: (id: string) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
};

export function DoctorAppointmentList({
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
}: DoctorAppointmentListProps) {
  if (isLoading && appointments.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-surface">
        <PageLoader compact label="Loading appointments…" />
      </section>
    );
  }

  if (isError && appointments.length === 0) {
    return (
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <Alert variant="danger">{getAppointmentErrorMessage(error)}</Alert>
        <Button type="button" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </section>
    );
  }

  if (appointments.length === 0) {
    return (
      <section className="rounded-lg border border-border bg-surface px-6 py-12 text-center text-sm text-text-secondary">
        No appointments match the current filters.
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {isError && (
        <Alert variant="warning">
          {getAppointmentErrorMessage(error)} Showing the last loaded results.
        </Alert>
      )}

      <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-muted/60 text-xs font-medium text-text-secondary">
            <tr>
              <th className="px-4 py-3">Time ({timezone})</th>
              <th className="px-4 py-3">Ref</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {appointments.map((appt) => {
              const selected = appt.id === selectedId;
              return (
                <tr
                  key={appt.id}
                  className={selected ? 'bg-brand-subtle/40' : 'hover:bg-surface-muted/40'}
                >
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-primary">
                    {formatAppointmentDateTime(appt.startsAt, timezone)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-text-secondary">
                    {appt.bookingReference}
                  </td>
                  <td className="px-4 py-3 text-text-primary">
                    {appt.patient ? appt.patient.name : 'Guest hold'}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">
                    <span>{appt.service.name}</span>
                    <span className="block text-xs">{VISIT_TYPE_LABELS[appt.visitType]}</span>
                  </td>
                  <td className="px-4 py-3 text-text-secondary">{appt.branch.name}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[appt.status]}`}
                    >
                      {STATUS_LABELS[appt.status]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${PAYMENT_BADGE_CLASSES[appt.paymentStatus]}`}
                    >
                      {PAYMENT_STATUS_LABELS[appt.paymentStatus]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant={selected ? 'primary' : 'outline'}
                      aria-pressed={selected}
                      onClick={() => onSelect(appt.id)}
                    >
                      View
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <DoctorAppointmentListMobile
        appointments={appointments}
        timezone={timezone}
        selectedId={selectedId}
        onSelect={onSelect}
      />

      {pagination && (
        <DoctorAppointmentPagination
          pagination={pagination}
          isFetching={isFetching}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
