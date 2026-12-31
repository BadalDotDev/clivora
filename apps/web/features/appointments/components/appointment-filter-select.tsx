'use client';

import { DropdownSelect } from '@/components/ui/dropdown-select';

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
    <DropdownSelect
      id={id}
      label={label}
      value={value}
      variant="pill"
      options={[
        { value: '', label: 'All' },
        ...options.map(([val, lbl]) => ({ value: val, label: lbl })),
      ]}
      onChange={onChange}
    />
  );
}
