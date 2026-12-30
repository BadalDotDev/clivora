'use client';

import type { DoctorAppointmentsQuery } from '@clivora/shared';
import { appointmentStatusSchema, visitTypeSchema } from '@clivora/shared';
import { RefreshCw, Search } from 'lucide-react';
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
          <Input
            id="doctor-appt-search"
            type="search"
            value={searchDraft}
            maxLength={100}
            placeholder="Search ref, patient name, email, phone…"
            onChange={(e) => onSearchDraftChange(e.target.value)}
            className="h-9 rounded-lg pl-8 text-xs"
          />
        </div>

        <div
          className="inline-flex items-center rounded-full border border-border bg-surface-muted/60 p-0.5"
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

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isFetching}
          onClick={onRefresh}
          className="h-9 rounded-lg text-xs"
        >
          <RefreshCw size={13} strokeWidth={1.75} aria-hidden="true" />
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </Button>
        <button
          type="button"
          onClick={onClear}
          className="whitespace-nowrap px-2 text-xs font-medium text-text-secondary hover:text-brand"
        >
          Reset
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
        <label htmlFor="doctor-appt-date-from" className="sr-only">
          From ({timezone})
        </label>
        <Input
          id="doctor-appt-date-from"
          type="date"
          title={`From (${timezone})`}
          aria-invalid={Boolean(dateRangeError)}
          value={query.dateFrom ?? ''}
          onChange={(e) => onQueryChange({ dateFrom: e.target.value || undefined, page: 1 })}
          className="h-9 w-[142px] rounded-lg px-2.5 text-xs"
        />
        <span className="text-xs text-text-muted" aria-hidden="true">
          –
        </span>
        <label htmlFor="doctor-appt-date-to" className="sr-only">
          To ({timezone})
        </label>
        <Input
          id="doctor-appt-date-to"
          type="date"
          title={`To (${timezone})`}
          aria-invalid={Boolean(dateRangeError)}
          value={query.dateTo ?? ''}
          onChange={(e) => onQueryChange({ dateTo: e.target.value || undefined, page: 1 })}
          className="h-9 w-[142px] rounded-lg px-2.5 text-xs"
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
