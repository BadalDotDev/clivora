'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { doctorKeys } from '@/features/doctors/queries/doctor-keys';
import {
  listDoctorBranches,
  listDoctorServices,
} from '@/features/doctors/services/doctors.service';

export function useDoctorBranchesQuery(doctorId: string | null) {
  const { authenticatedRequest, status, user } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const isEnabled =
    status === 'authenticated' &&
    user?.role === 'clinic_admin' &&
    clinicId !== null &&
    doctorId !== null;

  return useQuery({
    queryKey:
      clinicId && doctorId
        ? doctorKeys.branches(clinicId, doctorId)
        : ['clinic', 'none', 'doctors', doctorId ?? 'none', 'branches'],
    queryFn: ({ signal }) => {
      if (!doctorId) {
        return Promise.reject(new Error('Doctor ID is required.'));
      }

      return listDoctorBranches(authenticatedRequest, doctorId, signal);
    },
    enabled: isEnabled,
  });
}

export function useDoctorServicesQuery(doctorId: string | null) {
  const { authenticatedRequest, status, user } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const isEnabled =
    status === 'authenticated' &&
    user?.role === 'clinic_admin' &&
    clinicId !== null &&
    doctorId !== null;

  return useQuery({
    queryKey:
      clinicId && doctorId
        ? doctorKeys.services(clinicId, doctorId)
        : ['clinic', 'none', 'doctors', doctorId ?? 'none', 'services'],
    queryFn: ({ signal }) => {
      if (!doctorId) {
        return Promise.reject(new Error('Doctor ID is required.'));
      }

      return listDoctorServices(authenticatedRequest, doctorId, signal);
    },
    enabled: isEnabled,
  });
}
