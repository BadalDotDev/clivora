'use client';

import type { ClinicAppointmentsQuery } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getTodayLocalDate,
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
  VISIT_TYPE_LABELS,
} from '../utils/appointment-display.utils';
import { AppointmentFilterSelect } from './appointment-filter-select';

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
      className="space-y-4 rounded-lg border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date presets">
          {PRESETS.map(([id, label]) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={preset === id ? 'primary' : 'outline'}
              aria-pressed={preset === id}
              onClick={() => onApplyPreset(id)}
            >
              {label}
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
            htmlFor="appt-search"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Search
          </label>
          <Input
            id="appt-search"
            type="search"
            maxLength={100}
            value={searchDraft}
            placeholder="Patient, email, phone, doctor, or service"
            onChange={(e) => onSearchDraftChange(e.target.value)}
          />
        </div>

        <div>
          <label
            htmlFor="appt-date-from"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            From ({timezone})
          </label>
          <Input
            id="appt-date-from"
            type="date"
            value={query.dateFrom ?? ''}
            max={query.dateTo ?? undefined}
            onChange={(e) => update({ dateFrom: e.target.value || undefined })}
          />
        </div>

        <div>
          <label
            htmlFor="appt-date-to"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            To ({timezone})
          </label>
          <Input
            id="appt-date-to"
            type="date"
            value={query.dateTo ?? ''}
            min={query.dateFrom ?? undefined}
            placeholder={today}
            onChange={(e) => update({ dateTo: e.target.value || undefined })}
          />
        </div>

        <AppointmentFilterSelect
          id="appt-branch"
          label="Branch"
          value={query.branchId ?? ''}
          onChange={(v) => update({ branchId: v || undefined })}
          options={branches.map((b) => [b.id, b.label])}
        />
        <AppointmentFilterSelect
          id="appt-doctor"
          label="Doctor"
          value={query.doctorId ?? ''}
          onChange={(v) => update({ doctorId: v || undefined })}
          options={doctors.map((d) => [d.id, d.label])}
        />
        <AppointmentFilterSelect
          id="appt-service"
          label="Service"
          value={query.serviceId ?? ''}
          onChange={(v) => update({ serviceId: v || undefined })}
          options={services.map((s) => [s.id, s.label])}
        />
        <AppointmentFilterSelect
          id="appt-status"
          label="Status"
          value={query.status ?? ''}
          onChange={(v) =>
            update({ status: (v || undefined) as ClinicAppointmentsQuery['status'] })
          }
          options={Object.entries(STATUS_LABELS)}
        />
        <AppointmentFilterSelect
          id="appt-visit"
          label="Visit type"
          value={query.visitType ?? ''}
          onChange={(v) =>
            update({ visitType: (v || undefined) as ClinicAppointmentsQuery['visitType'] })
          }
          options={Object.entries(VISIT_TYPE_LABELS)}
        />
        <AppointmentFilterSelect
          id="appt-payment"
          label="Payment status"
          value={query.paymentStatus ?? ''}
          onChange={(v) =>
            update({ paymentStatus: (v || undefined) as ClinicAppointmentsQuery['paymentStatus'] })
          }
          options={Object.entries(PAYMENT_STATUS_LABELS)}
        />
      </div>
    </section>
  );
}
