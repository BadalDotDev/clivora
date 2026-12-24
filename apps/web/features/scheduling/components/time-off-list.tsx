'use client';

import type { DoctorAssignedBranch, TimeOffResponse } from '@clivora/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatBranchLabel } from '@/features/scheduling/utils/scheduling.utils';

type TimeOffListProps = {
  items: readonly TimeOffResponse[];
  branches: readonly DoctorAssignedBranch[];
  emptyMessage: string;
  disabled?: boolean;
  onDelete: (id: string) => void;
};

export function TimeOffList({
  items,
  branches,
  emptyMessage,
  disabled = false,
  onDelete,
}: TimeOffListProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface px-6 py-8 text-center text-sm text-text-secondary">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <table className="block w-full text-left text-sm md:table">
        <thead className="hidden border-b border-border bg-surface-muted md:table-header-group">
          <tr>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Dates
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Scope
            </th>
            <th scope="col" className="px-4 py-3 text-xs font-medium text-text-secondary">
              Reason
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
          {items.map((item) => (
            <tr key={item.id} className="block space-y-2 p-4 md:table-row md:space-y-0 md:p-0">
              <td className="block font-mono text-xs text-text-primary md:table-cell md:px-4 md:py-3.5">
                {item.startsOn === item.endsOn
                  ? item.startsOn
                  : `${item.startsOn} to ${item.endsOn}`}
              </td>
              <td className="block text-sm text-text-secondary md:table-cell md:px-4 md:py-3.5">
                {formatBranchLabel(branches, item.branchId)}
              </td>
              <td className="block text-sm text-text-secondary md:table-cell md:px-4 md:py-3.5">
                {item.reason ?? '—'}
              </td>
              <td className="block pt-1 md:table-cell md:px-4 md:py-3.5 md:pt-3.5 md:text-right">
                {confirmingId === item.id ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span className="text-xs text-text-secondary">Remove?</span>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={disabled}
                      onClick={() => {
                        setConfirmingId(null);
                        onDelete(item.id);
                      }}
                    >
                      Confirm
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled}
                      onClick={() => setConfirmingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    onClick={() => setConfirmingId(item.id)}
                  >
                    Remove
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
