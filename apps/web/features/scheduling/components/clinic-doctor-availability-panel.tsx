'use client';

import type { DoctorResponse, ReplaceAvailabilityInput } from '@clivora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useBranchesQuery } from '@/features/branches/hooks/use-branches-query';
import { useDoctorBranchesQuery } from '@/features/doctors/hooks/use-doctor-assignments-query';
import { AvailabilityEditor } from '@/features/scheduling/components/availability-editor';
import { schedulingKeys } from '@/features/scheduling/queries/scheduling-keys';
import {
  listClinicDoctorAvailability,
  replaceClinicDoctorAvailability,
} from '@/features/scheduling/services/scheduling.service';
import { getSchedulingErrorMessage } from '@/features/scheduling/utils/scheduling.utils';

export function ClinicDoctorAvailabilityPanel({ doctor }: { doctor: DoctorResponse }) {
  const { status, user, authenticatedRequest } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const enabled = status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;
  const queryClient = useQueryClient();
  const [savedVersion, setSavedVersion] = useState(0);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const branchesQuery = useBranchesQuery();
  const assignedQuery = useDoctorBranchesQuery(doctor.id);
  const availabilityKey = clinicId
    ? schedulingKeys.adminDoctorAvailability(clinicId, doctor.id)
    : ['clinic', 'none', 'availability'];

  const availabilityQuery = useQuery({
    queryKey: availabilityKey,
    queryFn: ({ signal }) => listClinicDoctorAvailability(authenticatedRequest, doctor.id, signal),
    enabled,
  });

  const saveMutation = useMutation({
    mutationFn: (input: ReplaceAvailabilityInput) =>
      replaceClinicDoctorAvailability(authenticatedRequest, doctor.id, input),
    onSuccess: (data) => {
      queryClient.setQueryData(availabilityKey, data);
      void queryClient.invalidateQueries({ queryKey: availabilityKey });
      setSavedVersion((v) => v + 1);
      setSuccessMessage('Doctor availability schedule was saved.');
    },
  });

  const assignedIds = new Set((assignedQuery.data?.branches ?? []).map((b) => b.branchId));
  const assignedBranches = (branchesQuery.data?.branches ?? [])
    .filter((b) => assignedIds.has(b.id))
    .map((b) => ({ id: b.id, name: b.name, city: b.city, isActive: b.isActive }));

  const isLoading =
    branchesQuery.isLoading || assignedQuery.isLoading || availabilityQuery.isLoading;
  const hasLoaded =
    branchesQuery.data !== undefined &&
    assignedQuery.data !== undefined &&
    availabilityQuery.data !== undefined;
  const isError =
    (branchesQuery.isError || assignedQuery.isError || availabilityQuery.isError) && !hasLoaded;

  if (isLoading) {
    return (
      <p role="status" className="py-6 text-center text-sm text-text-secondary">
        Loading doctor availability…
      </p>
    );
  }

  if (isError) {
    return (
      <div className="space-y-3">
        <Alert variant="danger">
          {getSchedulingErrorMessage(
            availabilityQuery.error ?? assignedQuery.error ?? branchesQuery.error,
          )}
        </Alert>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void branchesQuery.refetch();
            void assignedQuery.refetch();
            void availabilityQuery.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!doctor.isActive && (
        <Alert variant="info">
          This doctor is inactive. You can clear existing blocks, but new availability cannot be
          added.
        </Alert>
      )}
      {successMessage && <Alert variant="success">{successMessage}</Alert>}
      <AvailabilityEditor
        key={`${doctor.id}:${savedVersion}`}
        initialRules={availabilityQuery.data?.rules ?? []}
        branches={assignedBranches}
        isBusy={saveMutation.isPending}
        onSave={async (input) => {
          setSuccessMessage(null);
          await saveMutation.mutateAsync(input);
        }}
      />
    </div>
  );
}
