'use client';

import type {
  ClinicResponse,
  ClinicsListResponse,
  CreateClinicInput,
  UpdateClinicInput,
} from '@clivora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { clinicKeys } from '@/features/clinics/queries/clinic-keys';
import { createClinic, updateClinic } from '@/features/clinics/services/clinics.service';

function mergeClinicIntoList(existing: ClinicResponse[], saved: ClinicResponse): ClinicResponse[] {
  const index = existing.findIndex((clinic) => clinic.id === saved.id);

  if (index === -1) {
    return [saved, ...existing];
  }

  return existing.map((clinic) => (clinic.id === saved.id ? saved : clinic));
}

export function useCreateClinicMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClinicInput) => createClinic(authenticatedRequest, input),
    onSuccess: (response) => {
      // Keep the saved clinic visible immediately even if the follow-up refetch fails.
      queryClient.setQueryData<ClinicsListResponse>(clinicKeys.list(), (current) => ({
        clinics: mergeClinicIntoList(current?.clinics ?? [], response.clinic),
      }));

      void queryClient.invalidateQueries({ queryKey: clinicKeys.list() });
    },
  });
}

type UpdateClinicVariables = {
  clinicId: string;
  input: UpdateClinicInput;
};

export function useUpdateClinicMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ clinicId, input }: UpdateClinicVariables) =>
      updateClinic(authenticatedRequest, clinicId, input),
    onSuccess: (response) => {
      // Keep the updated clinic visible immediately even if the follow-up refetch fails.
      queryClient.setQueryData<ClinicsListResponse>(clinicKeys.list(), (current) => ({
        clinics: mergeClinicIntoList(current?.clinics ?? [], response.clinic),
      }));

      void queryClient.invalidateQueries({ queryKey: clinicKeys.list() });
    },
  });
}
