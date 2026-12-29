'use client';

import type { ClinicAppointmentsListResponse } from '@clivora/shared';
import { Button } from '@/components/ui/button';

type DoctorAppointmentPaginationProps = {
  pagination: ClinicAppointmentsListResponse['pagination'];
  isFetching: boolean;
  onPageChange: (page: number) => void;
};

export function DoctorAppointmentPagination({
  pagination,
  isFetching,
  onPageChange,
}: DoctorAppointmentPaginationProps) {
  if (pagination.totalPages <= 1) return null;

  return (
    <nav
      aria-label="Appointment pagination"
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p className="text-xs text-text-secondary">
        Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isFetching || pagination.page <= 1}
          onClick={() => onPageChange(pagination.page - 1)}
        >
          Previous
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isFetching || pagination.page >= pagination.totalPages}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
