'use client';

import type { PublicClinicDetail } from '@clivora/shared';
import { CheckCircle2, Circle, MapPin } from 'lucide-react';
import { DropdownSelect } from '@/components/ui/dropdown-select';

type BookingBranchSectionProps = {
  branches: PublicClinicDetail['branches'];
  selectedBranchId: string;
  disabled?: boolean;
  onSelect: (branchId: string) => void;
};

export function BookingBranchSection({
  branches,
  selectedBranchId,
  disabled = false,
  onSelect,
}: BookingBranchSectionProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
          1. Choose branch
        </h2>
        <span className="text-xs text-text-secondary">
          {branches.length} {branches.length === 1 ? 'branch' : 'branches'}
        </span>
      </div>

      {branches.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface-muted/40 p-4 text-sm text-text-secondary">
          No branches are currently bookable.
        </p>
      ) : branches.length > 6 ? (
        <div className="space-y-1.5">
          <label htmlFor="booking-branch" className="sr-only">
            Branch
          </label>
          <DropdownSelect
            id="booking-branch"
            label="Branch"
            value={selectedBranchId}
            placeholder="Select a branch"
            disabled={disabled}
            options={branches.map((branch) => ({
              value: branch.id,
              label: `${branch.name} — ${branch.city}`,
            }))}
            onChange={onSelect}
          />
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-label="Branch"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {branches.map((branch) => {
            const isSelected = branch.id === selectedBranchId;
            return (
              <button
                key={branch.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => onSelect(branch.id)}
                className={`cursor-pointer rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? 'border-brand bg-brand-subtle/45 shadow-sm'
                    : 'border-border bg-surface hover:border-brand/60 hover:bg-surface-muted/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-text-primary">
                    {branch.name}
                  </span>
                  {isSelected ? (
                    <CheckCircle2
                      size={18}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="shrink-0 text-brand"
                    />
                  ) : (
                    <Circle
                      size={18}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className="shrink-0 text-border-strong"
                    />
                  )}
                </div>
                <p className="mt-1.5 flex items-center gap-1 text-xs text-text-secondary">
                  <MapPin size={12} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
                  <span>
                    {branch.city}
                    {branch.address ? ` · ${branch.address}` : ''}
                  </span>
                </p>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
