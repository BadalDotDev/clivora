'use client';

import type { ClinicAppointmentsQuery } from '@clivora/shared';
import { RefreshCw, Search } from 'lucide-react';
import { getTodayLocalDate } from '../utils/appointment-display.utils';
import { AppointmentFilterDateRange } from './appointment-filter-date-range';
import { AppointmentFilterDropdowns } from './appointment-filter-dropdowns';

export type FilterPreset = 'today' | 'upcoming' | 'all' | 'custom';
type Option = { id: string; label: string };

type AppointmentFiltersProps = {
  query: Partial<ClinicAppointmentsQuery>;
  searchDraft: string;
  preset: FilterPreset;
  timezone: string;
  branches: Option[];
  doctors: Option[];
  services: Option[];
  isFetching: boolean;
  onSearchDraftChange: (value: string) => void;
  onApplyPreset: (preset: FilterPreset) => void;
  onQueryChange: (patch: Partial<ClinicAppointmentsQuery>) => void;
  onClear: () => void;
  onRefresh: () => void;
};

const PRESETS: ReadonlyArray<[FilterPreset, string]> = [
  ['today', 'Today'],
  ['upcoming', 'Upcoming'],
  ['all', 'All'],
];

export function AppointmentFilters({
  query,
  searchDraft,
  preset,
  timezone,
  branches,
  doctors,
  services,
  isFetching,
  onSearchDraftChange,
  onApplyPreset,
  onQueryChange,
  onClear,
  onRefresh,
}: AppointmentFiltersProps) {
  const today = getTodayLocalDate(timezone);
  const update = (patch: Partial<ClinicAppointmentsQuery>) => onQueryChange({ ...patch, page: 1 });

  return (
    <section
      aria-label="Appointment filters"
      className="space-y-2.5 rounded-xl border border-border bg-surface p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <label htmlFor="appt-search" className="sr-only">
            Search
          </label>
          <Search
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            id="appt-search"
            type="search"
            maxLength={100}
            value={searchDraft}
            placeholder="Search ref, patient, email, doctor…"
            onChange={(e) => onSearchDraftChange(e.target.value)}
            className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div
          className="inline-flex h-9 items-center rounded-full border border-border bg-surface-muted/60 p-0.5"
          role="group"
          aria-label="Date presets"
        >
          {PRESETS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={preset === id}
              onClick={() => onApplyPreset(id)}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                preset === id
                  ? 'bg-brand text-brand-foreground'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {label}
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
          idPrefix="appt-date"
          timezone={timezone}
          dateFrom={query.dateFrom ?? ''}
          dateTo={query.dateTo ?? ''}
          placeholderTo={today}
          onChangeFrom={(dateFrom) => update({ dateFrom })}
          onChangeTo={(dateTo) => update({ dateTo })}
        />
        <AppointmentFilterDropdowns
          query={query}
          branches={branches}
          doctors={doctors}
          services={services}
          onUpdate={update}
        />
      </div>
    </section>
  );
}
