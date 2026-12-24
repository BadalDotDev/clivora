'use client';

import type { CreateClinicClosureInput } from '@clivora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useBranchesQuery } from '@/features/branches/hooks/use-branches-query';
import { useClinicSettingsQuery } from '@/features/clinic-settings/hooks/use-clinic-settings-query';
import { TimeOffForm } from '@/features/scheduling/components/time-off-form';
import { TimeOffList } from '@/features/scheduling/components/time-off-list';
import { schedulingKeys } from '@/features/scheduling/queries/scheduling-keys';
import {
  createClinicClosure,
  deleteClinicClosure,
  listClinicClosures,
} from '@/features/scheduling/services/scheduling.service';
import { getSchedulingErrorMessage } from '@/features/scheduling/utils/scheduling.utils';

export function ClinicClosuresWorkspace() {
  const { status, user, authenticatedRequest } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const enabled = status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;
  const queryClient = useQueryClient();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const branchesQuery = useBranchesQuery();
  const settingsQuery = useClinicSettingsQuery();
  const closuresKey = clinicId
    ? schedulingKeys.clinicClosures(clinicId)
    : ['clinic', 'none', 'closures'];

  const closuresQuery = useQuery({
    queryKey: closuresKey,
    queryFn: ({ signal }) => listClinicClosures(authenticatedRequest, signal),
    enabled,
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateClinicClosureInput) =>
      createClinicClosure(authenticatedRequest, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: closuresKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteClinicClosure(authenticatedRequest, id),
    onSuccess: () => {
      setSuccessMessage('Closure entry removed.');
      void queryClient.invalidateQueries({ queryKey: closuresKey });
    },
    onError: (err) => setActionError(getSchedulingErrorMessage(err)),
  });

  const branches = (branchesQuery.data?.branches ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    city: b.city,
    isActive: b.isActive,
  }));
  const isBusy = createMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Closures</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Schedule clinic-wide holidays or branch-specific closures. Overlapping appointments
            require explicit confirmation before cancellation.
          </p>
        </div>
        {closuresQuery.data && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy || closuresQuery.isFetching}
            onClick={() => void closuresQuery.refetch()}
          >
            Refresh
          </Button>
        )}
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {actionError && <Alert variant="danger">{actionError}</Alert>}

      <section className="space-y-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight text-text-primary">Add closure</h2>
        <TimeOffForm
          mode="clinic_closure"
          branches={branches}
          clinicTimezone={settingsQuery.data?.clinic.timezone}
          disabled={isBusy}
          onSubmit={async (input) => {
            setSuccessMessage(null);
            setActionError(null);
            return createMutation.mutateAsync(input);
          }}
          onCreated={(res) => {
            setSuccessMessage(
              res.cancelledAppointmentCount > 0
                ? `Closure saved and ${res.cancelledAppointmentCount} affected appointment(s) cancelled.`
                : 'Closure entry saved.',
            );
          }}
        />
      </section>

      {closuresQuery.isLoading ? (
        <section
          role="status"
          className="rounded-lg border border-border bg-surface px-6 py-10 text-center text-sm text-text-secondary"
        >
          Loading closures…
        </section>
      ) : closuresQuery.isError && !closuresQuery.data ? (
        <Alert variant="danger">{getSchedulingErrorMessage(closuresQuery.error)}</Alert>
      ) : (
        <TimeOffList
          items={closuresQuery.data?.timeOffs ?? []}
          branches={branches}
          emptyMessage="No clinic or branch closures scheduled yet."
          disabled={isBusy}
          onDelete={(id) => {
            setSuccessMessage(null);
            setActionError(null);
            deleteMutation.mutate(id);
          }}
        />
      )}
    </div>
  );
}
