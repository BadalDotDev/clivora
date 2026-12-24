'use client';

import type { ClinicDetailResponse } from '@clivora/shared';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { clinicSettingsKeys } from '@/features/clinic-settings/queries/clinic-settings-keys';
import { getClinicSettings } from '@/features/clinic-settings/services/clinic-settings.service';

export function useClinicSettingsQuery() {
  const { status, user, authenticatedRequest } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const isEnabled =
    status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;

  return useQuery<ClinicDetailResponse>({
    queryKey: clinicId ? clinicSettingsKeys.detail(clinicId) : ['clinic', 'none', 'settings'],
    queryFn: ({ signal }) => getClinicSettings(authenticatedRequest, signal),
    enabled: isEnabled,
  });
}
