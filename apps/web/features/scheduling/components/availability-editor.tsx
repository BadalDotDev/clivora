'use client';

import type {
  AvailabilityRuleResponse,
  DoctorAssignedBranch,
  ReplaceAvailabilityInput,
} from '@clivora/shared';
import { useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AvailabilityRuleRow } from '@/features/scheduling/components/availability-rule-row';
import {
  createDraftRuleKey,
  getSchedulingErrorMessage,
  toDraftRules,
  validateDraftRules,
  type DraftAvailabilityRule,
} from '@/features/scheduling/utils/scheduling.utils';

type AvailabilityEditorProps = {
  initialRules: readonly AvailabilityRuleResponse[];
  branches: readonly DoctorAssignedBranch[];
  isBusy?: boolean;
  onSave: (input: ReplaceAvailabilityInput) => Promise<void>;
};

export function AvailabilityEditor({
  initialRules,
  branches,
  isBusy = false,
  onSave,
}: AvailabilityEditorProps) {
  const [drafts, setDrafts] = useState<DraftAvailabilityRule[]>(() => toDraftRules(initialRules));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const activeBranches = branches.filter((b) => b.isActive);
  const effectiveDisabled = isBusy || isSaving;

  function handleAddBlock() {
    const defaultBranchId = activeBranches[0]?.id ?? branches[0]?.id ?? '';
    setError(null);
    setDrafts((prev) => [
      ...prev,
      {
        key: createDraftRuleKey(),
        branchId: defaultBranchId,
        weekday: 1,
        startTime: '09:00',
        endTime: '12:00',
      },
    ]);
  }

  function handleUpdateBlock(key: string, patch: Partial<Omit<DraftAvailabilityRule, 'key'>>) {
    setError(null);
    setDrafts((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function handleRemoveBlock(key: string) {
    setError(null);
    setDrafts((prev) => prev.filter((row) => row.key !== key));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || effectiveDisabled) return;

    const validation = validateDraftRules(drafts);
    if (!validation.success) {
      setError(validation.error);
      return;
    }

    setError(null);
    savingRef.current = true;
    setIsSaving(true);
    try {
      await onSave(validation.data);
    } catch (err) {
      setError(getSchedulingErrorMessage(err));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert variant="danger">{error}</Alert>}

      {branches.length === 0 ? (
        <Alert variant="info">
          No branches are assigned yet. Assign at least one active branch before adding working
          hours.
        </Alert>
      ) : drafts.length === 0 ? (
        <div className="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-text-secondary">
          No weekly working blocks configured yet.
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map((rule) => (
            <AvailabilityRuleRow
              key={rule.key}
              rule={rule}
              branches={branches}
              disabled={effectiveDisabled}
              onChange={(patch) => handleUpdateBlock(rule.key, patch)}
              onRemove={() => handleRemoveBlock(rule.key)}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          disabled={effectiveDisabled || activeBranches.length === 0}
          onClick={handleAddBlock}
        >
          Add block
        </Button>
        <Button type="submit" disabled={effectiveDisabled}>
          {isSaving ? 'Saving schedule…' : 'Save schedule'}
        </Button>
      </div>
    </form>
  );
}
