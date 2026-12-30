'use client';

import { AppointmentDatePicker } from './appointment-date-picker';

type AppointmentFilterDateRangeProps = {
  idPrefix: string;
  timezone: string;
  dateFrom: string;
  dateTo: string;
  placeholderTo?: string;
  invalid?: boolean;
  onChangeFrom: (value: string | undefined) => void;
  onChangeTo: (value: string | undefined) => void;
};

export function AppointmentFilterDateRange({
  idPrefix,
  timezone,
  dateFrom,
  dateTo,
  placeholderTo,
  invalid = false,
  onChangeFrom,
  onChangeTo,
}: AppointmentFilterDateRangeProps) {
  const hasValue = Boolean(dateFrom || dateTo);
  const borderClass = invalid
    ? 'border-danger bg-danger-subtle/30'
    : hasValue
      ? 'border-brand/50 bg-brand-subtle/60'
      : 'border-border bg-surface hover:border-border-strong';

  return (
    <div
      className={`inline-flex h-9 max-w-full flex-nowrap items-center gap-1.5 rounded-lg border px-2 text-xs transition-colors ${borderClass}`}
    >
      <AppointmentDatePicker
        id={`${idPrefix}-from`}
        label={`From (${timezone})`}
        placeholder="From date"
        value={dateFrom}
        max={invalid ? undefined : dateTo || undefined}
        today={placeholderTo}
        onChange={onChangeFrom}
      />
      <span className="shrink-0 text-text-muted" aria-hidden="true">
        –
      </span>
      <AppointmentDatePicker
        id={`${idPrefix}-to`}
        label={`To (${timezone})`}
        placeholder="To date"
        value={dateTo}
        min={invalid ? undefined : dateFrom || undefined}
        today={placeholderTo}
        onChange={onChangeTo}
      />
    </div>
  );
}
