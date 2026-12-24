'use client';

import type { ClinicResponse, CreateClinicInput, UpdateClinicInput } from '@clivora/shared';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ClinicList } from '@/features/clinics/components/clinic-list';
import {
  ClinicWorkspacePanel,
  type ClinicPanelMode,
} from '@/features/clinics/components/clinic-workspace-panel';
import {
  useCreateClinicMutation,
  useUpdateClinicMutation,
} from '@/features/clinics/hooks/use-clinic-mutations';
import { useClinicsQuery } from '@/features/clinics/hooks/use-clinics-query';
import { getClinicErrorMessage } from '@/features/clinics/services/clinics.service';

export function ClinicsWorkspace() {
  const clinicsQuery = useClinicsQuery();
  const createClinicMutation = useCreateClinicMutation();
  const updateClinicMutation = useUpdateClinicMutation();

  const [panelMode, setPanelMode] = useState<ClinicPanelMode>({ type: 'closed' });
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const panelHeadingRef = useRef<HTMLHeadingElement>(null);

  const activePanelKey =
    panelMode.type === 'closed'
      ? null
      : panelMode.type === 'create'
        ? 'create'
        : `${panelMode.type}:${panelMode.clinic.id}`;

  useEffect(() => {
    if (activePanelKey !== null) panelHeadingRef.current?.focus();
  }, [activePanelKey]);

  const clinics = clinicsQuery.data?.clinics ?? [];
  const hasLoadedData = clinicsQuery.data !== undefined;
  const isInitialLoading = clinicsQuery.isLoading;
  const isInitialError = clinicsQuery.isError && !hasLoadedData;
  const isRefreshing = clinicsQuery.isFetching && hasLoadedData;
  const isMutating = createClinicMutation.isPending || updateClinicMutation.isPending;
  const disableActions = isMutating || isRefreshing;
  const editingClinicId = panelMode.type === 'edit' ? panelMode.clinic.id : null;
  const invitingClinicId = panelMode.type === 'invite' ? panelMode.clinic.id : null;

  const refreshWarning =
    clinicsQuery.isRefetchError && hasLoadedData
      ? `The clinic list could not be refreshed. ${getClinicErrorMessage(clinicsQuery.error)}`
      : null;

  function openPanel(next: ClinicPanelMode) {
    if (disableActions) return;
    setSuccessMessage(null);
    setPanelMode(next);
  }

  async function handleCreateSubmit(input: CreateClinicInput): Promise<void> {
    setSuccessMessage(null);
    const { clinic } = await createClinicMutation.mutateAsync(input);
    setPanelMode({ type: 'closed' });
    setSuccessMessage(`Clinic "${clinic.name}" was created.`);
  }

  async function handleUpdateSubmit(clinicId: string, input: UpdateClinicInput): Promise<void> {
    setSuccessMessage(null);
    const { clinic } = await updateClinicMutation.mutateAsync({ clinicId, input });
    setPanelMode({ type: 'closed' });
    setSuccessMessage(`Clinic "${clinic.name}" was updated.`);
  }

  function handleInviteSent(clinicName: string, email: string) {
    setPanelMode({ type: 'closed' });
    setSuccessMessage(`Clinic administrator invitation sent to ${email} for "${clinicName}".`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Clinics</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Onboard independent clinics and manage their scheduling and payment settings.
          </p>
        </div>
        <Button
          type="button"
          disabled={disableActions || panelMode.type === 'create'}
          onClick={() => openPanel({ type: 'create' })}
        >
          Create clinic
        </Button>
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {refreshWarning && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarning}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={disableActions}
            onClick={() => void clinicsQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh list'}
          </Button>
        </Alert>
      )}

      {panelMode.type !== 'closed' && (
        <ClinicWorkspacePanel
          panelMode={panelMode}
          headingRef={panelHeadingRef}
          isMutating={isMutating}
          onCancel={() => !isMutating && setPanelMode({ type: 'closed' })}
          onCreate={handleCreateSubmit}
          onUpdate={handleUpdateSubmit}
          onInviteSent={handleInviteSent}
        />
      )}

      {isInitialLoading && (
        <section
          role="status"
          aria-live="polite"
          className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
        >
          <p className="text-sm text-text-secondary">Loading clinics…</p>
        </section>
      )}

      {isInitialError && (
        <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <Alert variant="danger">{getClinicErrorMessage(clinicsQuery.error)}</Alert>
          <Button
            variant="outline"
            disabled={isMutating}
            onClick={() => void clinicsQuery.refetch()}
          >
            Try again
          </Button>
        </section>
      )}

      {hasLoadedData && clinics.length === 0 && (
        <section className="space-y-4 rounded-lg border border-border bg-surface px-6 py-10 text-center">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-text-primary">No clinics yet</h2>
            <p className="text-sm text-text-secondary">
              Create your first clinic to configure time zone, payment mode, and booking rules.
            </p>
          </div>
          <Button
            disabled={disableActions || panelMode.type === 'create'}
            onClick={() => openPanel({ type: 'create' })}
          >
            Create clinic
          </Button>
        </section>
      )}

      {hasLoadedData && clinics.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-text-secondary">
              {clinics.length === 1 ? '1 clinic' : `${clinics.length} clinics`}
              {isRefreshing ? ' · Refreshing…' : ''}
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={disableActions}
              onClick={() => void clinicsQuery.refetch()}
            >
              Refresh
            </Button>
          </div>
          <ClinicList
            clinics={clinics}
            editingClinicId={editingClinicId}
            invitingClinicId={invitingClinicId}
            disabled={disableActions}
            onEdit={(clinic: ClinicResponse) => openPanel({ type: 'edit', clinic })}
            onInviteAdmin={(clinic: ClinicResponse) => openPanel({ type: 'invite', clinic })}
          />
        </div>
      )}
    </div>
  );
}
