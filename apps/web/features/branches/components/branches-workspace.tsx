'use client';

import type { BranchResponse, CreateBranchInput, UpdateBranchInput } from '@clivora/shared';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { BranchForm } from '@/features/branches/components/branch-form';
import { BranchList } from '@/features/branches/components/branch-list';
import {
  useCreateBranchMutation,
  useUpdateBranchMutation,
} from '@/features/branches/hooks/use-branch-mutations';
import { useBranchesQuery } from '@/features/branches/hooks/use-branches-query';
import { getBranchErrorMessage } from '@/features/branches/services/branches.service';

type PanelMode = { type: 'closed' } | { type: 'create' } | { type: 'edit'; branch: BranchResponse };

export function BranchesWorkspace() {
  const branchesQuery = useBranchesQuery();
  const createBranchMutation = useCreateBranchMutation();
  const updateBranchMutation = useUpdateBranchMutation();

  const [panelMode, setPanelMode] = useState<PanelMode>({ type: 'closed' });
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const panelHeadingRef = useRef<HTMLHeadingElement>(null);
  const mutationInFlightRef = useRef(false);

  const activePanelKey =
    panelMode.type === 'closed'
      ? null
      : panelMode.type === 'create'
        ? 'create'
        : `edit:${panelMode.branch.id}`;

  useEffect(() => {
    if (activePanelKey !== null) {
      panelHeadingRef.current?.focus();
    }
  }, [activePanelKey]);

  const branches = branchesQuery.data?.branches ?? [];
  const hasLoadedData = branchesQuery.data !== undefined;
  const isInitialLoading = branchesQuery.isLoading;
  const isInitialError = branchesQuery.isError && !hasLoadedData;
  const isRefreshing = branchesQuery.isFetching && hasLoadedData;
  const isMutating = createBranchMutation.isPending || updateBranchMutation.isPending;
  const disableActions = isMutating || isRefreshing;
  const editingBranchId = panelMode.type === 'edit' ? panelMode.branch.id : null;

  const refreshWarning =
    branchesQuery.isRefetchError && hasLoadedData
      ? `The branch list could not be refreshed. ${getBranchErrorMessage(branchesQuery.error)}`
      : null;

  function clearFeedback() {
    setSuccessMessage(null);
    setActionError(null);
  }

  function handleOpenCreate() {
    if (disableActions) return;
    clearFeedback();
    setPanelMode({ type: 'create' });
  }

  function handleOpenEdit(branch: BranchResponse) {
    if (disableActions) return;
    clearFeedback();
    setPanelMode({ type: 'edit', branch });
  }

  function handleClosePanel() {
    if (isMutating) return;
    setPanelMode({ type: 'closed' });
  }

  async function handleCreateSubmit(input: CreateBranchInput): Promise<void> {
    if (mutationInFlightRef.current) return;

    mutationInFlightRef.current = true;
    clearFeedback();

    try {
      const { branch } = await createBranchMutation.mutateAsync(input);
      setPanelMode({ type: 'closed' });
      setSuccessMessage(`Branch "${branch.name}" was created.`);
    } finally {
      mutationInFlightRef.current = false;
    }
  }

  async function handleUpdateSubmit(branchId: string, input: UpdateBranchInput): Promise<void> {
    if (mutationInFlightRef.current) return;

    mutationInFlightRef.current = true;
    clearFeedback();

    try {
      const { branch } = await updateBranchMutation.mutateAsync({ branchId, input });
      setPanelMode({ type: 'closed' });
      setSuccessMessage(`Branch "${branch.name}" was updated.`);
    } finally {
      mutationInFlightRef.current = false;
    }
  }

  async function handleSetActive(branch: BranchResponse, isActive: boolean): Promise<void> {
    if (mutationInFlightRef.current || disableActions) return;

    mutationInFlightRef.current = true;
    clearFeedback();

    try {
      const { branch: updated } = await updateBranchMutation.mutateAsync({
        branchId: branch.id,
        input: { isActive },
      });
      setSuccessMessage(
        isActive
          ? `Branch "${updated.name}" was reactivated.`
          : `Branch "${updated.name}" was deactivated.`,
      );
    } catch (error) {
      setActionError(getBranchErrorMessage(error));
    } finally {
      mutationInFlightRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Branches</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Manage your clinic locations, addresses, contact details, and active status.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={disableActions || panelMode.type === 'create'}
          onClick={handleOpenCreate}
        >
          Create branch
        </Button>
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {actionError && <Alert variant="danger">{actionError}</Alert>}

      {refreshWarning && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarning}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disableActions}
            onClick={() => void branchesQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh list'}
          </Button>
        </Alert>
      )}

      {panelMode.type !== 'closed' && (
        <section
          aria-labelledby="branch-form-heading"
          className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2
              id="branch-form-heading"
              ref={panelHeadingRef}
              tabIndex={-1}
              className="text-lg font-semibold tracking-tight text-text-primary focus:outline-none"
            >
              {panelMode.type === 'create' ? 'Create branch' : `Edit ${panelMode.branch.name}`}
            </h2>
            <p className="text-sm text-text-secondary">
              {panelMode.type === 'create'
                ? 'Add a new location for your clinic.'
                : 'Update branch details. Only changed fields will be submitted.'}
            </p>
          </div>

          {panelMode.type === 'create' ? (
            <BranchForm
              key="create"
              mode="create"
              isSubmitting={isMutating}
              onCancel={handleClosePanel}
              onSubmit={handleCreateSubmit}
            />
          ) : (
            <BranchForm
              key={panelMode.branch.id}
              mode="edit"
              branch={panelMode.branch}
              isSubmitting={isMutating}
              onCancel={handleClosePanel}
              onSubmit={(input) => handleUpdateSubmit(panelMode.branch.id, input)}
            />
          )}
        </section>
      )}

      <div className="space-y-2">
        {hasLoadedData && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-text-secondary">
              {branches.length === 1 ? '1 branch' : `${branches.length} branches`}
              {isRefreshing ? ' · Refreshing…' : ''}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disableActions}
              onClick={() => void branchesQuery.refetch()}
            >
              Refresh
            </Button>
          </div>
        )}

        <BranchList
          branches={branches}
          editingBranchId={editingBranchId}
          isLoading={isInitialLoading}
          error={isInitialError ? getBranchErrorMessage(branchesQuery.error) : null}
          disabled={disableActions}
          onRetry={() => void branchesQuery.refetch()}
          onEdit={handleOpenEdit}
          onSetActive={(branch, isActive) => void handleSetActive(branch, isActive)}
        />
      </div>
    </div>
  );
}
