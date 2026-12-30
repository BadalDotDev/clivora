'use client';

import type { DoctorAssignedBranch } from '@clivora/shared';
import { Button } from '@/components/ui/button';
import { DropdownSelect } from '@/components/ui/dropdown-select';
import { Input } from '@/components/ui/input';
import {
  WEEKDAY_OPTIONS,
  type DraftAvailabilityRule,
} from '@/features/scheduling/utils/scheduling.utils';

type AvailabilityRuleRowProps = {
  rule: DraftAvailabilityRule;
  branches: readonly DoctorAssignedBranch[];
  disabled: boolean;
  onChange: (patch: Partial<Omit<DraftAvailabilityRule, 'key'>>) => void;
  onRemove: () => void;
};

export function AvailabilityRuleRow({
  rule,
  branches,
  disabled,
  onChange,
  onRemove,
}: AvailabilityRuleRowProps) {
  return (
    <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-surface-muted/40 p-3 sm:grid-cols-12 sm:items-end">
      <div className="space-y-1 sm:col-span-3">
        <label
          htmlFor={`${rule.key}-weekday`}
          className="block text-xs font-medium text-text-secondary"
        >
          Day
        </label>
        <DropdownSelect
          id={`${rule.key}-weekday`}
          label="Day"
          value={String(rule.weekday)}
          options={WEEKDAY_OPTIONS.map((option) => ({
            value: String(option.value),
            label: option.label,
          }))}
          disabled={disabled}
          onChange={(value) => onChange({ weekday: Number(value) })}
        />
      </div>

      <div className="space-y-1 sm:col-span-4">
        <label
          htmlFor={`${rule.key}-branch`}
          className="block text-xs font-medium text-text-secondary"
        >
          Branch
        </label>
        <DropdownSelect
          id={`${rule.key}-branch`}
          label="Branch"
          value={rule.branchId}
          options={branches.map((branch) => ({
            value: branch.id,
            label: branch.isActive ? branch.name : `${branch.name} (inactive)`,
          }))}
          disabled={disabled}
          onChange={(value) => onChange({ branchId: value })}
        />
      </div>

      <div className="space-y-1 sm:col-span-2">
        <label
          htmlFor={`${rule.key}-start`}
          className="block text-xs font-medium text-text-secondary"
        >
          Start
        </label>
        <Input
          id={`${rule.key}-start`}
          type="time"
          value={rule.startTime}
          disabled={disabled}
          onChange={(event) => onChange({ startTime: event.target.value })}
        />
      </div>

      <div className="space-y-1 sm:col-span-2">
        <label
          htmlFor={`${rule.key}-end`}
          className="block text-xs font-medium text-text-secondary"
        >
          End
        </label>
        <Input
          id={`${rule.key}-end`}
          type="time"
          value={rule.endTime}
          disabled={disabled}
          onChange={(event) => onChange({ endTime: event.target.value })}
        />
      </div>

      <div className="flex justify-end sm:col-span-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-label="Remove availability block"
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>
    </div>
  );
}
