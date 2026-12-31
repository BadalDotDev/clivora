'use client';

import type { DoctorAppointmentsQuery } from '@clivora/shared';
import { appointmentStatusSchema, visitTypeSchema } from '@clivora/shared';
import { RefreshCw, Search } from 'lucide-react';
import { AppointmentFilterDateRange } from '@/features/appointments/components/appointment-filter-date-range';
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
      className="space-y-2.5 rounded-xl border border-border bg-surface p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <label htmlFor="doctor-appt-search" className="sr-only">
            Search
          </label>
          <Search
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            id="doctor-appt-search"
            type="search"
            value={searchDraft}
            maxLength={100}
            placeholder="Search ref, patient name, email, phone…"
            onChange={(e) => onSearchDraftChange(e.target.value)}
            className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div
          className="inline-flex h-9 items-center rounded-full border border-border bg-surface-muted/60 p-0.5"
          role="group"
          aria-label="Quick filters"
        >
          {PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={preset === item.id}
              onClick={() => onApplyPreset(item.id)}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                preset === item.id
                  ? 'bg-brand text-brand-foreground'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={isFetching}
          onClick={onRefresh}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-xs font-medium text-text-primary transition-colors hover:border-border-strong hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={13} strokeWidth={1.75} aria-hidden="true" />
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
        <button
          type="button"
          onClick={onClear}
          className="whitespace-nowrap px-2 text-xs font-medium text-text-secondary hover:text-brand"
        >
          Reset
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
        <AppointmentFilterDateRange
          idPrefix="doctor-appt-date"
          timezone={timezone}
          dateFrom={query.dateFrom ?? ''}
          dateTo={query.dateTo ?? ''}
          invalid={Boolean(dateRangeError)}
          onChangeFrom={(dateFrom) => onQueryChange({ dateFrom, page: 1 })}
          onChangeTo={(dateTo) => onQueryChange({ dateTo, page: 1 })}
        />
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
