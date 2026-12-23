'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { branchKeys } from '@/features/branches/queries/branch-keys';
import { listBranches } from '@/features/branches/services/branches.service';

export function useBranchesQuery() {
  const { authenticatedRequest, status, user } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const isEnabled =
    status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;

  return useQuery({
    queryKey: clinicId ? branchKeys.list(clinicId) : ['clinic', 'none', 'branches', 'list'],
    queryFn: ({ signal }) => listBranches(authenticatedRequest, signal),
    enabled: isEnabled,
  });
}
