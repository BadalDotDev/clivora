'use client';

import type { DoctorAppointmentsQuery } from '@clivora/shared';
import { appointmentStatusSchema, visitTypeSchema } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppointmentFilterSelect } from '@/features/appointments/components/appointment-filter-select';
import type { FilterPreset } from '@/features/appointments/components/appointment-filters';
import {
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '@/features/appointments/utils/appointment-display.utils';

type FilterOption = { id: string; label: string };

type DoctorAppointmentFiltersProps = {
  query: Partial<DoctorAppointmentsQuery>;
  searchDraft: string;
  preset: FilterPreset;
  timezone: string;
  branches: FilterOption[];
  services: FilterOption[];
  isFetching: boolean;
  dateRangeError?: string | null;
  onSearchDraftChange: (value: string) => void;
  onApplyPreset: (preset: FilterPreset) => void;
  onQueryChange: (patch: Partial<DoctorAppointmentsQuery>) => void;
  onClear: () => void;
  onRefresh: () => void;
};

const PRESETS: Array<{ id: FilterPreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'all', label: 'All' },
];

export function DoctorAppointmentFilters({
  query,
  searchDraft,
  preset,
  timezone,
  branches,
  services,
  isFetching,
  dateRangeError = null,
  onSearchDraftChange,
  onApplyPreset,
  onQueryChange,
  onClear,
  onRefresh,
}: DoctorAppointmentFiltersProps) {
  return (
    <section
      aria-label="Filter appointments"
      className="space-y-4 rounded-lg border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick filters">
          {PRESETS.map((item) => (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={preset === item.id ? 'primary' : 'outline'}
              aria-pressed={preset === item.id}
              onClick={() => onApplyPreset(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClear}>
            Clear filters
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isFetching}
            onClick={onRefresh}
          >
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <label
            htmlFor="doctor-appt-search"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Search
          </label>
          <Input
            id="doctor-appt-search"
            type="search"
            value={searchDraft}
            maxLength={100}
            placeholder="Reference, patient name, email, or phone"
            onChange={(e) => onSearchDraftChange(e.target.value)}
          />
        </div>

        <div>
          <label
            htmlFor="doctor-appt-date-from"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            From ({timezone})
          </label>
          <Input
            id="doctor-appt-date-from"
            type="date"
            aria-invalid={Boolean(dateRangeError)}
            value={query.dateFrom ?? ''}
            onChange={(e) => onQueryChange({ dateFrom: e.target.value || undefined, page: 1 })}
          />
        </div>

        <div>
          <label
            htmlFor="doctor-appt-date-to"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            To ({timezone})
          </label>
          <Input
            id="doctor-appt-date-to"
            type="date"
            aria-invalid={Boolean(dateRangeError)}
            value={query.dateTo ?? ''}
            onChange={(e) => onQueryChange({ dateTo: e.target.value || undefined, page: 1 })}
          />
        </div>

        <AppointmentFilterSelect
          id="doctor-appt-branch"
          label="Branch"
          value={query.branchId ?? ''}
          options={branches.map((b) => [b.id, b.label])}
          onChange={(v) => onQueryChange({ branchId: v || undefined, page: 1 })}
        />

        <AppointmentFilterSelect
          id="doctor-appt-service"
          label="Service"
          value={query.serviceId ?? ''}
          options={services.map((s) => [s.id, s.label])}
          onChange={(v) => onQueryChange({ serviceId: v || undefined, page: 1 })}
        />

        <AppointmentFilterSelect
          id="doctor-appt-status"
          label="Status"
          value={query.status ?? ''}
          options={Object.entries(STATUS_LABELS)}
          onChange={(v) => {
            const parsed = appointmentStatusSchema.safeParse(v);
            onQueryChange({ status: parsed.success ? parsed.data : undefined, page: 1 });
          }}
        />

        <AppointmentFilterSelect
          id="doctor-appt-visit-type"
          label="Visit type"
          value={query.visitType ?? ''}
          options={Object.entries(VISIT_TYPE_LABELS)}
          onChange={(v) => {
            const parsed = visitTypeSchema.safeParse(v);
            onQueryChange({ visitType: parsed.success ? parsed.data : undefined, page: 1 });
          }}
        />
      </div>
      {dateRangeError && (
        <p role="alert" className="text-xs font-medium text-danger">
          {dateRangeError}
        </p>
      )}
    </section>
  );
}
