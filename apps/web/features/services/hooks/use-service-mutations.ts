'use client';

import type {
  CreateServiceInput,
  ServiceListResponse,
  ServiceResponse,
  UpdateServiceInput,
} from '@clivora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { serviceKeys } from '@/features/services/queries/service-keys';
import { createService, updateService } from '@/features/services/services/services.service';

type SessionSnapshot = {
  status: string;
  userId: string | null;
  role: string | null;
  clinicId: string | null;
  epoch: number;
};

function compareServices(a: ServiceResponse, b: ServiceResponse): number {
  if (a.isActive !== b.isActive) {
    return a.isActive ? -1 : 1;
  }

  const nameComparison = a.name.localeCompare(b.name);
  if (nameComparison !== 0) {
    return nameComparison;
  }

  return a.id.localeCompare(b.id);
}

function mergeServiceIntoList(
  existing: ServiceResponse[],
  saved: ServiceResponse,
): ServiceResponse[] {
  const index = existing.findIndex((item) => item.id === saved.id);
  const next =
    index === -1
      ? [...existing, saved]
      : existing.map((item) => (item.id === saved.id ? saved : item));

  return next.sort(compareServices);
}

function useServiceSessionSnapshot() {
  const { status, user } = useAuth();
  const userId = user?.id ?? null;
  const role = user?.role ?? null;
  const clinicId = user?.clinicId ?? null;

  const snapshotRef = useRef<SessionSnapshot>({
    status,
    userId,
    role,
    clinicId,
    epoch: 0,
  });

  const previous = snapshotRef.current;
  if (
    previous.status !== status ||
    previous.userId !== userId ||
    previous.role !== role ||
    previous.clinicId !== clinicId
  ) {
    snapshotRef.current = {
      status,
      userId,
      role,
      clinicId,
      epoch: previous.epoch + 1,
    };
  }

  return snapshotRef;
}

function isSameActiveClinicSession(current: SessionSnapshot, started: SessionSnapshot): boolean {
  return (
    started.status === 'authenticated' &&
    started.role === 'clinic_admin' &&
    started.clinicId !== null &&
    current.status === 'authenticated' &&
    current.role === 'clinic_admin' &&
    current.userId === started.userId &&
    current.clinicId === started.clinicId &&
    current.epoch === started.epoch
  );
}

export function useCreateServiceMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useServiceSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: (input: CreateServiceInput) => createService(authenticatedRequest, input),
    onSuccess: (response, _variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) return;

      const listKey = serviceKeys.list(clinicId);
      if (queryClient.getQueryState(listKey) === undefined) return;

      queryClient.setQueryData<ServiceListResponse>(listKey, (current) => ({
        services: mergeServiceIntoList(current?.services ?? [], response.service),
      }));

      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}

type UpdateServiceVariables = {
  serviceId: string;
  input: UpdateServiceInput;
};

export function useUpdateServiceMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useServiceSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: ({ serviceId, input }: UpdateServiceVariables) =>
      updateService(authenticatedRequest, serviceId, input),
    onSuccess: (response, _variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) return;

      const listKey = serviceKeys.list(clinicId);
      if (queryClient.getQueryState(listKey) === undefined) return;

      queryClient.setQueryData<ServiceListResponse>(listKey, (current) => ({
        services: mergeServiceIntoList(current?.services ?? [], response.service),
      }));

      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}
