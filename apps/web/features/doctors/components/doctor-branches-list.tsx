import type { BranchResponse } from '@clivora/shared';
import { getBranchRestrictionReason } from '@/features/doctors/utils/doctor-assignment.utils';

type DoctorBranchesListProps = {
  baseId: string;
  doctorDisplayName: string;
  isDoctorActive: boolean;
  branches: BranchResponse[];
  assignedIdSet: ReadonlySet<string>;
  selectedIdSet: ReadonlySet<string>;
  disabled: boolean;
  onToggleBranch: (branch: BranchResponse) => void;
};

export function DoctorBranchesList({
  baseId,
  doctorDisplayName,
  isDoctorActive,
  branches,
  assignedIdSet,
  selectedIdSet,
  disabled,
  onToggleBranch,
}: DoctorBranchesListProps) {
  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">Assigned branches for {doctorDisplayName}</legend>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        {branches.map((branch) => {
          const isChecked = selectedIdSet.has(branch.id);
          const isOriginallyAssigned = assignedIdSet.has(branch.id);
          const restrictionReason = getBranchRestrictionReason(
            branch,
            isDoctorActive,
            isOriginallyAssigned,
          );
          const isOptionDisabled =
            disabled || (!isOriginallyAssigned && (!branch.isActive || !isDoctorActive));
          const checkboxId = `${baseId}-branch-${branch.id}`;
          const hintId = restrictionReason ? `${checkboxId}-hint` : undefined;

          return (
            <li key={branch.id} className="px-4 py-3.5">
              <label
                htmlFor={checkboxId}
                className={[
                  'flex items-start gap-3',
                  isOptionDisabled ? 'cursor-not-allowed opacity-75' : 'cursor-pointer',
                ].join(' ')}
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={isChecked}
                  disabled={isOptionDisabled}
                  aria-describedby={hintId}
                  onChange={() => onToggleBranch(branch)}
                  className="mt-1 h-4 w-4 rounded border-border-strong text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text-primary">{branch.name}</span>
                    <span
                      className={[
                        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs font-medium',
                        branch.isActive
                          ? 'border-success/30 bg-success-subtle text-success'
                          : 'border-border bg-surface-muted text-text-secondary',
                      ].join(' ')}
                    >
                      {branch.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary">{branch.city}</p>
                  {restrictionReason && (
                    <p id={hintId} className="text-xs text-text-secondary">
                      {restrictionReason}
                    </p>
                  )}
                </div>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
