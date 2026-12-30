'use client';

import { ChevronDown } from 'lucide-react';

type AppointmentFilterSelectProps = {
  id: string;
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
};

export function AppointmentFilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: AppointmentFilterSelectProps) {
  return (
    <div className="relative inline-flex items-center">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-9 cursor-pointer appearance-none rounded-lg border py-1.5 pl-3 pr-8 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          value
            ? 'border-brand/50 bg-brand-subtle/60 text-text-primary'
            : 'border-border bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary'
        }`}
      >
        <option value="">{label}: All</option>
        {options.map(([optValue, optLabel]) => (
          <option key={optValue} value={optValue}>
            {optLabel}
          </option>
        ))}
      </select>
      <ChevronDown
        size={13}
        strokeWidth={2}
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted"
      />
    </div>
  );
}
