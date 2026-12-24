'use client';

import type {
  DoctorListResponse,
  DoctorResponse,
  DoctorServiceAssignmentResponse,
  DoctorServicesResponse,
  ReplaceDoctorBranchesInput,
  UpdateDoctorInput,
  UpsertDoctorServiceInput,
} from '@clivora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { doctorKeys } from '@/features/doctors/queries/doctor-keys';
import {
  removeDoctorService,
  replaceDoctorBranches,
  updateDoctor,
  upsertDoctorService,
} from '@/features/doctors/services/doctors.service';

type SessionSnapshot = {
  status: string;
  userId: string | null;
  role: string | null;
  clinicId: string | null;
  epoch: number;
};

function compareDoctors(a: DoctorResponse, b: DoctorResponse): number {
  if (a.isActive !== b.isActive) {
    return a.isActive ? -1 : 1;
  }

  // Match PostgreSQL ASC NULLS LAST ordering for nullable user names.
  if (a.user.name !== b.user.name) {
    if (a.user.name === null) return 1;
    if (b.user.name === null) return -1;
    const nameComparison = a.user.name.localeCompare(b.user.name);
    if (nameComparison !== 0) {
      return nameComparison;
    }
  }

  const specialtyComparison = a.specialty.localeCompare(b.specialty);
  if (specialtyComparison !== 0) {
    return specialtyComparison;
  }

  return a.id.localeCompare(b.id);
}

function mergeDoctorIntoList(existing: DoctorResponse[], saved: DoctorResponse): DoctorResponse[] {
  const index = existing.findIndex((doctor) => doctor.id === saved.id);
  const next =
    index === -1
      ? [...existing, saved]
      : existing.map((doctor) => (doctor.id === saved.id ? saved : doctor));

  return next.sort(compareDoctors);
}

function mergeServiceAssignment(
  existing: DoctorServiceAssignmentResponse[],
  saved: DoctorServiceAssignmentResponse,
): DoctorServiceAssignmentResponse[] {
  const index = existing.findIndex((item) => item.serviceId === saved.serviceId);
  if (index === -1) {
    return [...existing, saved];
  }

  return existing.map((item) => (item.serviceId === saved.serviceId ? saved : item));
}

function useDoctorSessionSnapshot() {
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

type UpdateDoctorVariables = {
  doctorId: string;
  input: UpdateDoctorInput;
};

export function useUpdateDoctorMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useDoctorSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: ({ doctorId, input }: UpdateDoctorVariables) =>
      updateDoctor(authenticatedRequest, doctorId, input),
    onSuccess: (response, _variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) {
        return;
      }

      const listKey = doctorKeys.list(clinicId);
      // Skip cache writes if queryClient.clear() already removed the entry (e.g. same-tick reset).
      if (queryClient.getQueryState(listKey) === undefined) {
        return;
      }

      queryClient.setQueryData<DoctorListResponse>(listKey, (current) => ({
        doctors: mergeDoctorIntoList(current?.doctors ?? [], response.doctor),
      }));

      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}

type ReplaceDoctorBranchesVariables = {
  doctorId: string;
  input: ReplaceDoctorBranchesInput;
};

export function useReplaceDoctorBranchesMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useDoctorSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: ({ doctorId, input }: ReplaceDoctorBranchesVariables) =>
      replaceDoctorBranches(authenticatedRequest, doctorId, input),
    onSuccess: (response, variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) {
        return;
      }

      const branchesKey = doctorKeys.branches(clinicId, variables.doctorId);
      if (queryClient.getQueryState(branchesKey) === undefined) {
        return;
      }

      queryClient.setQueryData(branchesKey, response);
      void queryClient.invalidateQueries({ queryKey: branchesKey });
    },
  });
}

type UpsertDoctorServiceVariables = {
  doctorId: string;
  serviceId: string;
  input: UpsertDoctorServiceInput;
};

export function useUpsertDoctorServiceMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useDoctorSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: ({ doctorId, serviceId, input }: UpsertDoctorServiceVariables) =>
      upsertDoctorService(authenticatedRequest, doctorId, serviceId, input),
    onSuccess: (response, variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) {
        return;
      }

      const servicesKey = doctorKeys.services(clinicId, variables.doctorId);
      if (queryClient.getQueryState(servicesKey) === undefined) {
        return;
      }

      queryClient.setQueryData<DoctorServicesResponse>(servicesKey, (current) => ({
        services: mergeServiceAssignment(current?.services ?? [], response.assignment),
      }));

      // Refetch so server restores exact service-name ordering.
      void queryClient.invalidateQueries({ queryKey: servicesKey });
    },
  });
}

type RemoveDoctorServiceVariables = {
  doctorId: string;
  serviceId: string;
};

export function useRemoveDoctorServiceMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useDoctorSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: ({ doctorId, serviceId }: RemoveDoctorServiceVariables) =>
      removeDoctorService(authenticatedRequest, doctorId, serviceId),
    onSuccess: (_response, variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) {
        return;
      }

      const servicesKey = doctorKeys.services(clinicId, variables.doctorId);
      if (queryClient.getQueryState(servicesKey) === undefined) {
        return;
      }

      queryClient.setQueryData<DoctorServicesResponse>(servicesKey, (current) => ({
        services: (current?.services ?? []).filter(
          (item) => item.serviceId !== variables.serviceId,
        ),
      }));

      void queryClient.invalidateQueries({ queryKey: servicesKey });
    },
  });
}
