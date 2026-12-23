'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { clinicKeys } from '@/features/clinics/queries/clinic-keys';
import { listClinics } from '@/features/clinics/services/clinics.service';

export function useClinicsQuery() {
  const { authenticatedRequest, status, user } = useAuth();

  return useQuery({
    queryKey: clinicKeys.list(),
    queryFn: ({ signal }) => listClinics(authenticatedRequest, signal),
    enabled: status === 'authenticated' && user?.role === 'platform_admin',
  });
}
