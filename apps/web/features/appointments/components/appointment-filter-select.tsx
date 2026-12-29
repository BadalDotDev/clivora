'use client';

import { Select } from '@/components/ui/select';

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
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-text-secondary">
        {label}
      </label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map(([optValue, optLabel]) => (
          <option key={optValue} value={optValue}>
            {optLabel}
          </option>
        ))}
      </Select>
    </div>
  );
}
