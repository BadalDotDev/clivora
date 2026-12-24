'use client';

import type { UpdateClinicSettingsInput } from '@clivora/shared';
import { useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { ClinicSettingsForm } from '@/features/clinic-settings/components/clinic-settings-form';
import { useClinicSettingsQuery } from '@/features/clinic-settings/hooks/use-clinic-settings-query';
import { useUpdateClinicSettingsMutation } from '@/features/clinic-settings/hooks/use-update-clinic-settings-mutation';
import { getClinicSettingsErrorMessage } from '@/features/clinic-settings/services/clinic-settings.service';

export function ClinicSettingsWorkspace() {
  const { user } = useAuth();
  const clinicKey = user?.clinicId ?? 'none';

  return <ClinicSettingsWorkspaceContent key={clinicKey} />;
}

function ClinicSettingsWorkspaceContent() {
  const settingsQuery = useClinicSettingsQuery();
  const updateMutation = useUpdateClinicSettingsMutation();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [savedVersion, setSavedVersion] = useState(0);
  const mutationInFlightRef = useRef(false);

  const clinic = settingsQuery.data?.clinic ?? null;
  const hasLoadedData = clinic !== null;
  const isRefreshing = settingsQuery.isFetching && hasLoadedData;
  const isMutating = updateMutation.isPending;
  const disableActions = isMutating || isRefreshing;

  const refreshWarning =
    settingsQuery.isRefetchError && hasLoadedData
      ? `Clinic settings could not be refreshed. ${getClinicSettingsErrorMessage(settingsQuery.error)}`
      : null;

  async function handleSubmit(input: UpdateClinicSettingsInput): Promise<void> {
    if (mutationInFlightRef.current) return;
    mutationInFlightRef.current = true;
    setSuccessMessage(null);
    try {
      await updateMutation.mutateAsync(input);
      setSavedVersion((version) => version + 1);
      setSuccessMessage('Clinic settings were updated.');
    } finally {
      mutationInFlightRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Settings</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Manage your clinic name, time zone, booking policy, and simulated payment mode.
          </p>
        </div>
        {hasLoadedData && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disableActions}
            onClick={() => void settingsQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        )}
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {refreshWarning && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <span>{refreshWarning}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={disableActions}
            onClick={() => void settingsQuery.refetch()}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh settings'}
          </Button>
        </Alert>
      )}

      {settingsQuery.isLoading && (
        <section
          role="status"
          aria-live="polite"
          className="rounded-lg border border-border bg-surface px-6 py-10 text-center"
        >
          <p className="text-sm text-text-secondary">Loading clinic settings…</p>
        </section>
      )}

      {settingsQuery.isError && !hasLoadedData && (
        <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <Alert variant="danger">{getClinicSettingsErrorMessage(settingsQuery.error)}</Alert>
          <Button
            variant="outline"
            disabled={isMutating}
            onClick={() => void settingsQuery.refetch()}
          >
            Try again
          </Button>
        </section>
      )}

      {clinic && (
        <div className="space-y-6">
          <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-text-primary">Clinic identifier</h2>
                <p className="font-mono text-sm text-text-secondary">{clinic.slug}</p>
              </div>
              {clinic.isDemo && (
                <span className="inline-flex items-center rounded-sm border border-info/30 bg-info-subtle px-2 py-0.5 text-xs font-medium text-info">
                  Demo clinic
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-text-secondary">
              The clinic slug is managed by the platform administrator to keep public URLs stable.
            </p>
          </section>

          <section
            aria-labelledby="clinic-settings-form-heading"
            className="space-y-5 rounded-lg border border-border bg-surface p-5 sm:p-6"
          >
            <div className="space-y-1">
              <h2
                id="clinic-settings-form-heading"
                className="text-lg font-semibold tracking-tight text-text-primary"
              >
                Clinic configuration
              </h2>
              <p className="text-sm text-text-secondary">Only changed fields will be submitted.</p>
            </div>
            <ClinicSettingsForm
              key={`${clinic.id}:${savedVersion}`}
              clinic={clinic}
              isSubmitting={disableActions}
              onSubmit={handleSubmit}
            />
          </section>
        </div>
      )}
    </div>
  );
}
