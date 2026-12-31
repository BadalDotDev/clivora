'use client';

import { DropdownSelect } from '@/components/ui/dropdown-select';
import { Input } from '@/components/ui/input';

export type ClinicPaymentFilter = 'all' | 'pay_at_clinic' | 'online_test';

const FILTERS: ReadonlyArray<readonly [ClinicPaymentFilter, string]> = [
  ['all', 'All'],
  ['pay_at_clinic', 'Pay at clinic'],
  ['online_test', 'Online (test)'],
];

type ClinicDirectoryFiltersProps = {
  search: string;
  cityFilter: string;
  paymentFilter: ClinicPaymentFilter;
  availableCities: string[];
  onSearchChange: (value: string) => void;
  onCityChange: (value: string) => void;
  onPaymentChange: (value: ClinicPaymentFilter) => void;
};

export function ClinicDirectoryFilters({
  search,
  cityFilter,
  paymentFilter,
  availableCities,
  onSearchChange,
  onCityChange,
  onPaymentChange,
}: ClinicDirectoryFiltersProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2.5">
        <Input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search clinic, city, branch, service, or specialty"
          aria-label="Search clinics"
          className="sm:max-w-sm"
        />
        {availableCities.length > 0 && (
          <DropdownSelect
            id="clinic-city-filter"
            label="City"
            variant="pill"
            value={cityFilter}
            options={[
              { value: '', label: 'All' },
              ...availableCities.map((city) => ({ value: city, label: city })),
            ]}
            onChange={onCityChange}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-border bg-surface p-1">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onPaymentChange(value)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              paymentFilter === value
                ? 'bg-brand text-brand-foreground'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
