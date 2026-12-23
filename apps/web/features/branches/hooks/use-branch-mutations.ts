'use client';

import type {
  BranchResponse,
  BranchesListResponse,
  CreateBranchInput,
  UpdateBranchInput,
} from '@clivora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { branchKeys } from '@/features/branches/queries/branch-keys';
import { createBranch, updateBranch } from '@/features/branches/services/branches.service';

type SessionSnapshot = {
  status: string;
  userId: string | null;
  role: string | null;
  clinicId: string | null;
  epoch: number;
};

function compareBranches(a: BranchResponse, b: BranchResponse): number {
  if (a.isActive !== b.isActive) {
    return a.isActive ? -1 : 1;
  }

  const nameComparison = a.name.localeCompare(b.name);
  if (nameComparison !== 0) {
    return nameComparison;
  }

  return a.id.localeCompare(b.id);
}

function mergeBranchIntoList(existing: BranchResponse[], saved: BranchResponse): BranchResponse[] {
  const index = existing.findIndex((branch) => branch.id === saved.id);
  const next =
    index === -1
      ? [...existing, saved]
      : existing.map((branch) => (branch.id === saved.id ? saved : branch));

  return next.sort(compareBranches);
}

function useBranchSessionSnapshot() {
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

export function useCreateBranchMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useBranchSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: (input: CreateBranchInput) => createBranch(authenticatedRequest, input),
    onSuccess: (response, _variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) {
        return;
      }

      const listKey = branchKeys.list(clinicId);
      // Skip cache writes if queryClient.clear() already removed the entry (e.g. same-tick reset).
      if (queryClient.getQueryState(listKey) === undefined) {
        return;
      }

      // Keep the saved branch visible immediately even if the follow-up refetch fails.
      queryClient.setQueryData<BranchesListResponse>(listKey, (current) => ({
        branches: mergeBranchIntoList(current?.branches ?? [], response.branch),
      }));

      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}

type UpdateBranchVariables = {
  branchId: string;
  input: UpdateBranchInput;
};

export function useUpdateBranchMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useBranchSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: ({ branchId, input }: UpdateBranchVariables) =>
      updateBranch(authenticatedRequest, branchId, input),
    onSuccess: (response, _variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) {
        return;
      }

      const listKey = branchKeys.list(clinicId);
      // Skip cache writes if queryClient.clear() already removed the entry (e.g. same-tick reset).
      if (queryClient.getQueryState(listKey) === undefined) {
        return;
      }

      // Keep the updated branch visible immediately even if the follow-up refetch fails.
      queryClient.setQueryData<BranchesListResponse>(listKey, (current) => ({
        branches: mergeBranchIntoList(current?.branches ?? [], response.branch),
      }));

      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}
