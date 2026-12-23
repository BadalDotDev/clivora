'use client';

import type { BranchResponse } from '@clivora/shared';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { BranchListRow } from '@/features/branches/components/branch-list-row';

type BranchListProps = {
  branches: BranchResponse[];
  editingBranchId: string | null;
  isLoading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onRetry?: () => void;
  onEdit: (branch: BranchResponse) => void;
  onSetActive: (branch: BranchResponse, isActive: boolean) => void;
};

export function BranchList({
  branches,
  editingBranchId,
  isLoading = false,
  error = null,
  disabled = false,
  onRetry,
  onEdit,
  onSetActive,
}: BranchListProps) {
  const [pendingDeactivateId, setPendingDeactivateId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
      >
        <p className="text-sm text-text-secondary">Loading branches…</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <Alert variant="danger">{error}</Alert>
        {onRetry && (
          <div>
            <Button type="button" variant="outline" size="md" disabled={disabled} onClick={onRetry}>
              Try again
            </Button>
          </div>
        )}
      </section>
    );
  }

  if (branches.length === 0) {
    return (
      <section className="space-y-1.5 rounded-lg border border-border bg-surface px-6 py-10 text-center">
        <h2 className="text-base font-semibold text-text-primary">No branches yet</h2>
        <p className="text-sm text-text-secondary">
          Add your first clinic location to manage addresses, contact details, and availability.
        </p>
      </section>
    );
  }

  function handleRequestDeactivate(branchId: string) {
    if (disabled) return;
    setPendingDeactivateId(branchId);
  }

  function handleConfirmDeactivate(branch: BranchResponse) {
    if (disabled) return;
    setPendingDeactivateId(null);
    onSetActive(branch, false);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <table className="block w-full text-left text-sm md:table">
        <thead className="hidden border-b border-border bg-surface-muted md:table-header-group">
          <tr>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Branch
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Address
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              City
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Phone
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-right text-xs font-medium text-text-secondary"
            >
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="block divide-y divide-border md:table-row-group">
          {branches.map((branch) => (
            <BranchListRow
              key={branch.id}
              branch={branch}
              isEditing={branch.id === editingBranchId}
              isConfirmingDeactivate={branch.isActive && pendingDeactivateId === branch.id}
              disabled={disabled}
              onEdit={onEdit}
              onRequestDeactivate={handleRequestDeactivate}
              onCancelDeactivate={() => setPendingDeactivateId(null)}
              onConfirmDeactivate={handleConfirmDeactivate}
              onReactivate={(target) => onSetActive(target, true)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
