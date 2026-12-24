'use client';

import type { CreateDoctorTimeOffInput, DoctorResponse } from '@clivora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useBranchesQuery } from '@/features/branches/hooks/use-branches-query';
import { useClinicSettingsQuery } from '@/features/clinic-settings/hooks/use-clinic-settings-query';
import { useDoctorBranchesQuery } from '@/features/doctors/hooks/use-doctor-assignments-query';
import { TimeOffForm } from '@/features/scheduling/components/time-off-form';
import { TimeOffList } from '@/features/scheduling/components/time-off-list';
import { schedulingKeys } from '@/features/scheduling/queries/scheduling-keys';
import {
  createClinicDoctorTimeOff,
  deleteClinicDoctorTimeOff,
  listClinicDoctorTimeOff,
} from '@/features/scheduling/services/scheduling.service';
import { getSchedulingErrorMessage } from '@/features/scheduling/utils/scheduling.utils';

export function ClinicDoctorTimeOffPanel({ doctor }: { doctor: DoctorResponse }) {
  const { status, user, authenticatedRequest } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const enabled = status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;
  const queryClient = useQueryClient();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const branchesQuery = useBranchesQuery();
  const assignedQuery = useDoctorBranchesQuery(doctor.id);
  const settingsQuery = useClinicSettingsQuery();
  const timeOffKey = clinicId
    ? schedulingKeys.adminDoctorTimeOff(clinicId, doctor.id)
    : ['clinic', 'none', 'time-off'];

  const timeOffQuery = useQuery({
    queryKey: timeOffKey,
    queryFn: ({ signal }) => listClinicDoctorTimeOff(authenticatedRequest, doctor.id, signal),
    enabled,
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateDoctorTimeOffInput) =>
      createClinicDoctorTimeOff(authenticatedRequest, doctor.id, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: timeOffKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteClinicDoctorTimeOff(authenticatedRequest, doctor.id, id),
    onSuccess: () => {
      setSuccessMessage('Leave entry removed.');
      void queryClient.invalidateQueries({ queryKey: timeOffKey });
    },
    onError: (err) => setActionError(getSchedulingErrorMessage(err)),
  });

  const allBranches = (branchesQuery.data?.branches ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    city: b.city,
    isActive: b.isActive,
  }));
  const assignedIds = new Set((assignedQuery.data?.branches ?? []).map((b) => b.branchId));
  const assignedBranches = allBranches.filter((b) => assignedIds.has(b.id));
  const isBusy = createMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-5">
      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      {actionError && <Alert variant="danger">{actionError}</Alert>}

      <div className="space-y-3 rounded-md border border-border bg-surface-muted/30 p-4">
        <h3 className="text-sm font-semibold text-text-primary">Add doctor leave</h3>
        <TimeOffForm
          mode="doctor_leave"
          branches={assignedBranches}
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
                ? `Leave saved and ${res.cancelledAppointmentCount} affected appointment(s) cancelled.`
                : 'Leave entry saved.',
            );
          }}
        />
      </div>

      {timeOffQuery.isLoading ? (
        <p role="status" className="py-4 text-center text-sm text-text-secondary">
          Loading leave entries…
        </p>
      ) : timeOffQuery.isError && !timeOffQuery.data ? (
        <Alert variant="danger">{getSchedulingErrorMessage(timeOffQuery.error)}</Alert>
      ) : (
        <TimeOffList
          items={timeOffQuery.data?.timeOffs ?? []}
          branches={allBranches}
          emptyMessage="No leave entries scheduled for this doctor."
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
