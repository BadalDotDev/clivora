'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { serviceKeys } from '@/features/services/queries/service-keys';
import { listServices } from '@/features/services/services/services.service';

export function useServicesQuery() {
  const { authenticatedRequest, status, user } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const isEnabled =
    status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;

  return useQuery({
    queryKey: clinicId ? serviceKeys.list(clinicId) : ['clinic', 'none', 'services', 'list'],
    queryFn: ({ signal }) => listServices(authenticatedRequest, signal),
    enabled: isEnabled,
  });
}
