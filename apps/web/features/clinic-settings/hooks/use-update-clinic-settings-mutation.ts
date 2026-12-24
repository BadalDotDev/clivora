'use client';

import type { ClinicDetailResponse, UpdateClinicSettingsInput } from '@clivora/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { clinicSettingsKeys } from '@/features/clinic-settings/queries/clinic-settings-keys';
import { updateClinicSettings } from '@/features/clinic-settings/services/clinic-settings.service';

type SessionSnapshot = {
  status: string;
  userId: string | null;
  role: string | null;
  clinicId: string | null;
  epoch: number;
};

function useSettingsSessionSnapshot() {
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

export function useUpdateClinicSettingsMutation() {
  const { authenticatedRequest } = useAuth();
  const queryClient = useQueryClient();
  const sessionRef = useSettingsSessionSnapshot();

  return useMutation({
    onMutate: () => ({ ...sessionRef.current }),
    mutationFn: (input: UpdateClinicSettingsInput) =>
      updateClinicSettings(authenticatedRequest, input),
    onSuccess: (response, _variables, startedSession) => {
      if (!startedSession || !isSameActiveClinicSession(sessionRef.current, startedSession)) {
        return;
      }

      const clinicId = startedSession.clinicId;
      if (!clinicId) return;

      const detailKey = clinicSettingsKeys.detail(clinicId);
      if (queryClient.getQueryState(detailKey) === undefined) return;

      queryClient.setQueryData<ClinicDetailResponse>(detailKey, response);
      void queryClient.invalidateQueries({ queryKey: detailKey });
    },
  });
}
