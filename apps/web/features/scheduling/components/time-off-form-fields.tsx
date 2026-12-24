'use client';

import type { DoctorAssignedBranch } from '@clivora/shared';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

type TimeOffFormFieldsProps = {
  baseId: string;
  mode: 'doctor_leave' | 'clinic_closure';
  branches: readonly DoctorAssignedBranch[];
  startsOn: string;
  endsOn: string;
  branchId: string;
  reason: string;
  disabled: boolean;
  onStartsOnChange: (value: string) => void;
  onEndsOnChange: (value: string) => void;
  onBranchIdChange: (value: string) => void;
  onReasonChange: (value: string) => void;
};

export function TimeOffFormFields({
  baseId,
  mode,
  branches,
  startsOn,
  endsOn,
  branchId,
  reason,
  disabled,
  onStartsOnChange,
  onEndsOnChange,
  onBranchIdChange,
  onReasonChange,
}: TimeOffFormFieldsProps) {
  const allBranchesLabel =
    mode === 'clinic_closure'
      ? 'All branches (clinic-wide closure)'
      : 'All branches (doctor-wide leave)';

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor={`${baseId}-start`}
            className="block text-sm font-medium text-text-primary"
          >
            Start date
          </label>
          <Input
            id={`${baseId}-start`}
            type="date"
            value={startsOn}
            disabled={disabled}
            onChange={(event) => onStartsOnChange(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${baseId}-end`} className="block text-sm font-medium text-text-primary">
            End date
          </label>
          <Input
            id={`${baseId}-end`}
            type="date"
            value={endsOn}
            disabled={disabled}
            onChange={(event) => onEndsOnChange(event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${baseId}-branch`} className="block text-sm font-medium text-text-primary">
          Scope
        </label>
        <Select
          id={`${baseId}-branch`}
          value={branchId}
          disabled={disabled}
          onChange={(event) => onBranchIdChange(event.target.value)}
        >
          <option value="">{allBranchesLabel}</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.isActive ? branch.name : `${branch.name} (inactive)`}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${baseId}-reason`} className="block text-sm font-medium text-text-primary">
          Reason (optional)
        </label>
        <Input
          id={`${baseId}-reason`}
          value={reason}
          disabled={disabled}
          placeholder={
            mode === 'clinic_closure' ? 'Public holiday' : 'Conference or personal leave'
          }
          onChange={(event) => onReasonChange(event.target.value)}
        />
      </div>
    </>
  );
}
