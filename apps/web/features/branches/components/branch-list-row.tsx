'use client';

import type { BranchResponse } from '@clivora/shared';
import { Button } from '@/components/ui/button';

type BranchListRowProps = {
  branch: BranchResponse;
  isEditing: boolean;
  isConfirmingDeactivate: boolean;
  disabled: boolean;
  onEdit: (branch: BranchResponse) => void;
  onRequestDeactivate: (branchId: string) => void;
  onCancelDeactivate: () => void;
  onConfirmDeactivate: (branch: BranchResponse) => void;
  onReactivate: (branch: BranchResponse) => void;
};

export function BranchListRow({
  branch,
  isEditing,
  isConfirmingDeactivate,
  disabled,
  onEdit,
  onRequestDeactivate,
  onCancelDeactivate,
  onConfirmDeactivate,
  onReactivate,
}: BranchListRowProps) {
  return (
    <tr
      className={[
        'block space-y-3 p-4 md:table-row md:space-y-0 md:p-0',
        isEditing ? 'bg-brand-subtle/40' : 'hover:bg-surface-muted/50',
      ].join(' ')}
    >
      <td className="block md:table-cell md:px-4 md:py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-text-primary">{branch.name}</span>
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
      </td>

      <td className="flex items-start justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
        <span className="shrink-0 text-xs font-medium text-text-secondary md:hidden">Address</span>
        <span className="text-right text-sm text-text-secondary md:text-left">
          {branch.address}
        </span>
      </td>

      <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
        <span className="text-xs font-medium text-text-secondary md:hidden">City</span>
        <span className="text-sm text-text-secondary">{branch.city}</span>
      </td>

      <td className="flex items-center justify-between gap-4 md:table-cell md:px-4 md:py-3.5">
        <span className="text-xs font-medium text-text-secondary md:hidden">Phone</span>
        <span className="text-sm text-text-secondary">{branch.phone ?? '—'}</span>
      </td>

      <td className="block pt-1 md:table-cell md:px-4 md:py-3.5 md:pt-3.5 md:text-right">
        {isConfirmingDeactivate ? (
          <div
            role="group"
            aria-label={`Confirm deactivation of ${branch.name}`}
            className="flex flex-wrap items-center justify-end gap-2"
          >
            <span className="text-xs font-medium text-text-secondary">Deactivate?</span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={disabled}
              aria-label={`Confirm deactivate ${branch.name}`}
              onClick={() => onConfirmDeactivate(branch)}
            >
              Confirm
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-label={`Cancel deactivate ${branch.name}`}
              onClick={onCancelDeactivate}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant={isEditing ? 'secondary' : 'outline'}
              size="sm"
              disabled={disabled}
              aria-label={isEditing ? `Editing ${branch.name}` : `Edit ${branch.name}`}
              aria-current={isEditing ? 'true' : undefined}
              onClick={() => onEdit(branch)}
            >
              {isEditing ? 'Editing' : 'Edit'}
            </Button>

            {branch.isActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`Deactivate ${branch.name}`}
                onClick={() => onRequestDeactivate(branch.id)}
              >
                Deactivate
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`Reactivate ${branch.name}`}
                onClick={() => onReactivate(branch)}
              >
                Reactivate
              </Button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}
