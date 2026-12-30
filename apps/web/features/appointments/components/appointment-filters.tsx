'use client';

import type { ClinicAppointmentsQuery } from '@clivora/shared';
import { RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getTodayLocalDate } from '../utils/appointment-display.utils';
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
const DATE_CLS = 'h-9 w-[142px] rounded-lg px-2.5 text-xs';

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
          <Input
            id="appt-search"
            type="search"
            maxLength={100}
            value={searchDraft}
            placeholder="Search ref, patient, email, doctor…"
            onChange={(e) => onSearchDraftChange(e.target.value)}
            className="h-9 rounded-lg pl-8 text-xs"
          />
        </div>

        <div
          className="inline-flex items-center rounded-full border border-border bg-surface-muted/60 p-0.5"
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
        <label htmlFor="appt-date-from" className="sr-only">
          From ({timezone})
        </label>
        <Input
          id="appt-date-from"
          type="date"
          title={`From (${timezone})`}
          value={query.dateFrom ?? ''}
          max={query.dateTo ?? undefined}
          onChange={(e) => update({ dateFrom: e.target.value || undefined })}
          className={DATE_CLS}
        />
        <span className="text-xs text-text-muted" aria-hidden="true">
          –
        </span>
        <label htmlFor="appt-date-to" className="sr-only">
          To ({timezone})
        </label>
        <Input
          id="appt-date-to"
          type="date"
          title={`To (${timezone})`}
          value={query.dateTo ?? ''}
          min={query.dateFrom ?? undefined}
          placeholder={today}
          onChange={(e) => update({ dateTo: e.target.value || undefined })}
          className={DATE_CLS}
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
