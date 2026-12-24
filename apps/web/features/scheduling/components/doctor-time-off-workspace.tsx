'use client';

import type { CreateDoctorTimeOffInput } from '@clivora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { TimeOffForm } from '@/features/scheduling/components/time-off-form';
import { TimeOffList } from '@/features/scheduling/components/time-off-list';
import { schedulingKeys } from '@/features/scheduling/queries/scheduling-keys';
import {
  createDoctorTimeOff,
  deleteDoctorTimeOff,
  listDoctorAssignedBranches,
  listDoctorTimeOff,
} from '@/features/scheduling/services/scheduling.service';
import { getSchedulingErrorMessage } from '@/features/scheduling/utils/scheduling.utils';

export function DoctorTimeOffWorkspace() {
  const { status, user, authenticatedRequest } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const userId = user?.id ?? null;
  const enabled =
    status === 'authenticated' && user?.role === 'doctor' && Boolean(clinicId && userId);
  const queryClient = useQueryClient();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const branchesKey =
    clinicId && userId
      ? schedulingKeys.doctorBranches(clinicId, userId)
      : ['clinic', 'none', 'branches'];
  const timeOffKey =
    clinicId && userId
      ? schedulingKeys.doctorTimeOff(clinicId, userId)
      : ['clinic', 'none', 'time-off'];

  const branchesQuery = useQuery({
    queryKey: branchesKey,
    queryFn: ({ signal }) => listDoctorAssignedBranches(authenticatedRequest, signal),
    enabled,
  });

  const timeOffQuery = useQuery({
    queryKey: timeOffKey,
    queryFn: ({ signal }) => listDoctorTimeOff(authenticatedRequest, signal),
    enabled,
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateDoctorTimeOffInput) =>
      createDoctorTimeOff(authenticatedRequest, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: timeOffKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteDoctorTimeOff(authenticatedRequest, id),
    onSuccess: () => {
      setSuccessMessage('Leave entry removed.');
      void queryClient.invalidateQueries({ queryKey: timeOffKey });
    },
    onError: (err) => setActionError(getSchedulingErrorMessage(err)),
  });

  const isBusy = createMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Time off</h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Schedule personal leave dates. Existing appointments overlapping leave require explicit
            confirmation before cancellation.
          </p>
        </div>
        {timeOffQuery.data && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy || timeOffQuery.isFetching}
            onClick={() => void timeOffQuery.refetch()}
          >
            Refresh
          </Button>
        )}
      </div>

      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {actionError && <Alert variant="danger">{actionError}</Alert>}

      <section className="space-y-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight text-text-primary">Add leave</h2>
        <TimeOffForm
          mode="doctor_leave"
          branches={branchesQuery.data?.branches ?? []}
          clinicTimezone={timeOffQuery.data?.clinicTimezone}
          disabled={isBusy}
          onSubmit={async (input) => {
            setSuccessMessage(null);
            setActionError(null);
            return createMutation.mutateAsync(input);
          }}
          onCreated={(res) => {
            setSuccessMessage(
              res.cancelledAppointmentCount > 0
                ? `Leave saved and ${res.cancelledAppointmentCount} affected appointment(s) cancelled.`
                : 'Leave entry saved.',
            );
          }}
        />
      </section>

      {timeOffQuery.isLoading ? (
        <section
          role="status"
          className="rounded-lg border border-border bg-surface px-6 py-10 text-center text-sm text-text-secondary"
        >
          Loading leave entries…
        </section>
      ) : timeOffQuery.isError && !timeOffQuery.data ? (
        <Alert variant="danger">{getSchedulingErrorMessage(timeOffQuery.error)}</Alert>
      ) : (
        <TimeOffList
          items={timeOffQuery.data?.timeOffs ?? []}
          branches={branchesQuery.data?.branches ?? []}
          emptyMessage="No leave entries scheduled yet."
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
