'use client';

import type { ReplaceAvailabilityInput } from '@clivora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { AvailabilityEditor } from '@/features/scheduling/components/availability-editor';
import { schedulingKeys } from '@/features/scheduling/queries/scheduling-keys';
import {
  listDoctorAssignedBranches,
  listDoctorAvailability,
  replaceDoctorAvailability,
} from '@/features/scheduling/services/scheduling.service';
import { getSchedulingErrorMessage } from '@/features/scheduling/utils/scheduling.utils';

export function DoctorAvailabilityWorkspace() {
  const { status, user, authenticatedRequest } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const userId = user?.id ?? null;
  const enabled =
    status === 'authenticated' && user?.role === 'doctor' && Boolean(clinicId && userId);
  const queryClient = useQueryClient();
  const [savedVersion, setSavedVersion] = useState(0);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const branchesKey =
    clinicId && userId
      ? schedulingKeys.doctorBranches(clinicId, userId)
      : ['clinic', 'none', 'branches'];
  const availabilityKey =
    clinicId && userId
      ? schedulingKeys.doctorAvailability(clinicId, userId)
      : ['clinic', 'none', 'availability'];

  const branchesQuery = useQuery({
    queryKey: branchesKey,
    queryFn: ({ signal }) => listDoctorAssignedBranches(authenticatedRequest, signal),
    enabled,
  });

  const availabilityQuery = useQuery({
    queryKey: availabilityKey,
    queryFn: ({ signal }) => listDoctorAvailability(authenticatedRequest, signal),
    enabled,
  });

  const saveMutation = useMutation({
    mutationFn: (input: ReplaceAvailabilityInput) =>
      replaceDoctorAvailability(authenticatedRequest, input),
    onSuccess: (data) => {
      queryClient.setQueryData(availabilityKey, data);
      void queryClient.invalidateQueries({ queryKey: availabilityKey });
      setSavedVersion((v) => v + 1);
      setSuccessMessage('Weekly availability schedule was saved.');
    },
  });

  const isLoading = branchesQuery.isLoading || availabilityQuery.isLoading;
  const hasLoaded = branchesQuery.data !== undefined && availabilityQuery.data !== undefined;
  const isError = (branchesQuery.isError || availabilityQuery.isError) && !hasLoaded;
  const isRefreshing = (branchesQuery.isFetching || availabilityQuery.isFetching) && hasLoaded;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Availability</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Configure weekly working blocks across your assigned branches. Blocks cannot overlap on
            the same day.
          </p>
        </div>
        {hasLoaded && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saveMutation.isPending || isRefreshing}
            onClick={() => {
              void branchesQuery.refetch();
              void availabilityQuery.refetch();
            }}
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        )}
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {isLoading && (
        <section
          role="status"
          className="rounded-lg border border-border bg-surface px-6 py-10 text-center text-sm text-text-secondary"
        >
          Loading availability…
        </section>
      )}
      {isError && (
        <section className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <Alert variant="danger">
            {getSchedulingErrorMessage(branchesQuery.error ?? availabilityQuery.error)}
          </Alert>
          <Button
            variant="outline"
            onClick={() => {
              void branchesQuery.refetch();
              void availabilityQuery.refetch();
            }}
          >
            Try again
          </Button>
        </section>
      )}
      {hasLoaded && (
        <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
          <AvailabilityEditor
            key={`${clinicId}:${userId}:${savedVersion}`}
            initialRules={availabilityQuery.data.rules}
            branches={branchesQuery.data.branches}
            isBusy={saveMutation.isPending || isRefreshing}
            onSave={async (input) => {
              setSuccessMessage(null);
              await saveMutation.mutateAsync(input);
            }}
          />
        </section>
      )}
    </div>
  );
}
