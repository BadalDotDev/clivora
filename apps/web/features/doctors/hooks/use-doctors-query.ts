'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { doctorKeys } from '@/features/doctors/queries/doctor-keys';
import { listDoctors } from '@/features/doctors/services/doctors.service';

export function useDoctorsQuery() {
  const { authenticatedRequest, status, user } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const isEnabled =
    status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;

  return useQuery({
    queryKey: clinicId ? doctorKeys.list(clinicId) : ['clinic', 'none', 'doctors', 'list'],
    queryFn: ({ signal }) => listDoctors(authenticatedRequest, signal),
    enabled: isEnabled,
  });
}
