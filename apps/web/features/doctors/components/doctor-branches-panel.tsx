'use client';

import {
  replaceDoctorBranchesSchema,
  type BranchResponse,
  type DoctorResponse,
} from '@clivora/shared';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useBranchesQuery } from '@/features/branches/hooks/use-branches-query';
import { getBranchErrorMessage } from '@/features/branches/services/branches.service';
import { DoctorBranchesList } from '@/features/doctors/components/doctor-branches-list';
import { useDoctorBranchesQuery } from '@/features/doctors/hooks/use-doctor-assignments-query';
import { useReplaceDoctorBranchesMutation } from '@/features/doctors/hooks/use-doctor-mutations';
import { getDoctorErrorMessage } from '@/features/doctors/services/doctors.service';
import {
  areIdSetsEqual,
  combineRefreshWarnings,
} from '@/features/doctors/utils/doctor-assignment.utils';
import { getDoctorDisplayName } from '@/features/doctors/utils/doctor-form.utils';

export type DoctorBranchesPanelProps = {
  doctor: DoctorResponse;
  disabled?: boolean;
  onClose?: () => void;
  onSaved?: (branchIds: string[]) => void;
};

export function DoctorBranchesPanel({
  doctor,
  disabled = false,
  onClose,
  onSaved,
}: DoctorBranchesPanelProps) {
  const branchesQuery = useBranchesQuery();
  const assignmentsQuery = useDoctorBranchesQuery(doctor.id);
  const replaceBranchesMutation = useReplaceDoctorBranchesMutation();
  const baseId = useId();

  const [trackedDoctorId, setTrackedDoctorId] = useState(doctor.id);
  const [draftBranchIds, setDraftBranchIds] = useState<string[] | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const currentDoctorIdRef = useRef(doctor.id);
  const activeSubmitIdRef = useRef(0);

  // Reset local draft, feedback, and active request tracking synchronously when switching doctors.
  if (trackedDoctorId !== doctor.id) {
    setTrackedDoctorId(doctor.id);
    setDraftBranchIds(null);
    setSuccessMessage(null);
    setFormError(null);
    setIsSubmitting(false);
    currentDoctorIdRef.current = doctor.id;
    submittingRef.current = false;
    activeSubmitIdRef.current += 1;
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeSubmitIdRef.current += 1;
    };
  }, []);

  const branches = useMemo(() => branchesQuery.data?.branches ?? [], [branchesQuery.data]);
  const assignedIds = useMemo(
    () => assignmentsQuery.data?.branches.map((item) => item.branchId) ?? [],
    [assignmentsQuery.data],
  );
  const assignedIdSet = useMemo(() => new Set(assignedIds), [assignedIds]);
  const selectedIds = draftBranchIds ?? assignedIds;
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const hasBranchesData = branchesQuery.data !== undefined;
  const hasAssignmentsData = assignmentsQuery.data !== undefined;
  const isInitialLoading =
    (branchesQuery.isLoading && !hasBranchesData) ||
    (assignmentsQuery.isLoading && !hasAssignmentsData);
  const isInitialError =
    (branchesQuery.isError && !hasBranchesData) ||
    (assignmentsQuery.isError && !hasAssignmentsData);
  const isRefreshing =
    (branchesQuery.isFetching && hasBranchesData) ||
    (assignmentsQuery.isFetching && hasAssignmentsData);
  const isMutating = isSubmitting || replaceBranchesMutation.isPending;
  const controlsDisabled = disabled || isMutating || isRefreshing;

  const displayName = getDoctorDisplayName(doctor);
  const refreshWarningMessage = combineRefreshWarnings([
    branchesQuery.isRefetchError && hasBranchesData
      ? `Branch data could not be refreshed. ${getBranchErrorMessage(branchesQuery.error)}`
      : null,
    assignmentsQuery.isRefetchError && hasAssignmentsData
      ? `Branch assignments could not be refreshed. ${getDoctorErrorMessage(assignmentsQuery.error)}`
      : null,
  ]);

  function refreshAll() {
    void branchesQuery.refetch();
    void assignmentsQuery.refetch();
  }

  function handleToggleBranch(branch: BranchResponse) {
    if (controlsDisabled) return;
    if (!assignedIdSet.has(branch.id) && (!branch.isActive || !doctor.isActive)) return;

    setSuccessMessage(null);
    setFormError(null);
    const current = draftBranchIds ?? assignedIds;
    setDraftBranchIds(
      current.includes(branch.id)
        ? current.filter((id) => id !== branch.id)
        : [...current, branch.id],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || controlsDisabled || !hasBranchesData || !hasAssignmentsData) {
      return;
    }

    setSuccessMessage(null);
    setFormError(null);

    const nextBranchIds = draftBranchIds ?? assignedIds;
    if (areIdSetsEqual(nextBranchIds, assignedIdSet)) {
      setFormError('No changes to save.');
      return;
    }

    const parsed = replaceDoctorBranchesSchema.safeParse({ branchIds: nextBranchIds });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please review the selected branches.');
      return;
    }

    const submittedDoctorId = doctor.id;
    const submitId = activeSubmitIdRef.current + 1;
    activeSubmitIdRef.current = submitId;
    submittingRef.current = true;
    setIsSubmitting(true);

    const isCurrentSubmission = () =>
      isMountedRef.current &&
      currentDoctorIdRef.current === submittedDoctorId &&
      activeSubmitIdRef.current === submitId;

    try {
      const response = await replaceBranchesMutation.mutateAsync({
        doctorId: submittedDoctorId,
        input: parsed.data,
      });

      if (!isCurrentSubmission()) return;
      setDraftBranchIds(null);
      setSuccessMessage(`Branch assignments for "${displayName}" were saved.`);
      onSaved?.(response.branches.map((item) => item.branchId));
    } catch (error) {
      if (!isCurrentSubmission()) return;
      setFormError(getDoctorErrorMessage(error));
    } finally {
      if (isCurrentSubmission()) {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  }

  if (isInitialLoading) {
    return (
      <section
        role="status"
        aria-live="polite"
        className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
      >
        <p className="text-sm text-text-secondary">Loading branch assignments…</p>
      </section>
    );
  }

  if (isInitialError) {
    const errorMessage =
      branchesQuery.isError && !hasBranchesData
        ? getBranchErrorMessage(branchesQuery.error)
        : getDoctorErrorMessage(assignmentsQuery.error);

    return (
      <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <Alert variant="danger">{errorMessage}</Alert>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled={branchesQuery.isFetching || assignmentsQuery.isFetching}
            onClick={() => {
              if (branchesQuery.isError || !hasBranchesData) void branchesQuery.refetch();
              if (assignmentsQuery.isError || !hasAssignmentsData) void assignmentsQuery.refetch();
            }}
          >
            Try again
          </Button>
          {onClose && (
            <Button type="button" variant="ghost" size="md" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {formError && <Alert variant="danger">{formError}</Alert>}
      {refreshWarningMessage && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarningMessage}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsDisabled}
            onClick={refreshAll}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh list'}
          </Button>
        </Alert>
      )}
      {!doctor.isActive && (
        <Alert variant="info">
          This doctor is inactive. Existing branch assignments can be kept or removed, but new
          branches cannot be added until the doctor is reactivated.
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-text-secondary">
          {selectedIds.length === 0
            ? 'No branches assigned.'
            : selectedIds.length === 1
              ? '1 branch selected.'
              : `${selectedIds.length} branches selected.`}
          {isRefreshing ? ' · Refreshing…' : ''}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={controlsDisabled}
          onClick={refreshAll}
        >
          Refresh
        </Button>
      </div>

      {branches.length === 0 ? (
        <section className="space-y-1.5 rounded-lg border border-border bg-surface px-6 py-10 text-center">
          <h3 className="text-base font-semibold text-text-primary">No clinic branches yet</h3>
          <p className="text-sm text-text-secondary">
            Add branches in your clinic workspace before assigning locations to this doctor.
          </p>
          {onClose && (
            <div className="pt-3">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          )}
        </section>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <DoctorBranchesList
            baseId={baseId}
            doctorDisplayName={displayName}
            isDoctorActive={doctor.isActive}
            branches={branches}
            assignedIdSet={assignedIdSet}
            selectedIdSet={selectedIdSet}
            disabled={controlsDisabled}
            onToggleBranch={handleToggleBranch}
          />
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            {onClose && (
              <Button type="button" variant="outline" disabled={isMutating} onClick={onClose}>
                Cancel
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={controlsDisabled}>
              {isMutating ? 'Saving branches…' : 'Save branches'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
