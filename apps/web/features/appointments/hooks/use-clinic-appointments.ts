'use client';

import type { CancelClinicAppointmentInput, ClinicAppointmentsQuery } from '@clivora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { appointmentKeys } from '../queries/appointment-keys';
import {
  cancelClinicAppointment,
  completeClinicAppointment,
  getAppointmentOverview,
  getClinicAppointmentDetail,
  listClinicAppointments,
  markNoShowClinicAppointment,
} from '../services/appointments.service';

function useClinicAdminContext() {
  const { authenticatedRequest, status, user } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const enabled = status === 'authenticated' && user?.role === 'clinic_admin' && clinicId !== null;
  return { authenticatedRequest, clinicId, enabled };
}

export function useAppointmentOverviewQuery() {
  const { authenticatedRequest, clinicId, enabled } = useClinicAdminContext();
  return useQuery({
    queryKey: clinicId
      ? appointmentKeys.overview(clinicId)
      : ['clinic', 'none', 'appointments', 'overview'],
    queryFn: ({ signal }) => getAppointmentOverview(authenticatedRequest, signal),
    enabled,
  });
}

export function useClinicAppointmentsQuery(query: Partial<ClinicAppointmentsQuery>) {
  const { authenticatedRequest, clinicId, enabled } = useClinicAdminContext();
  return useQuery({
    queryKey: clinicId
      ? appointmentKeys.list(clinicId, query)
      : ['clinic', 'none', 'appointments', 'list', query],
    queryFn: ({ signal }) => listClinicAppointments(authenticatedRequest, query, signal),
    enabled,
  });
}

export function useClinicAppointmentDetailQuery(appointmentId: string | null) {
  const { authenticatedRequest, clinicId, enabled } = useClinicAdminContext();
  return useQuery({
    queryKey:
      clinicId && appointmentId
        ? appointmentKeys.detail(clinicId, appointmentId)
        : ['clinic', 'none', 'appointments', 'detail', null],
    queryFn: ({ signal }) =>
      getClinicAppointmentDetail(authenticatedRequest, appointmentId!, signal),
    enabled: enabled && appointmentId !== null,
  });
}

export function useClinicAppointmentActions() {
  const { authenticatedRequest, clinicId } = useClinicAdminContext();
  const queryClient = useQueryClient();

  const invalidate = async (appointmentId: string) => {
    if (!clinicId) return;
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: appointmentKeys.all(clinicId) }),
      queryClient.invalidateQueries({ queryKey: appointmentKeys.detail(clinicId, appointmentId) }),
    ]);
  };

  const cancel = useMutation({
    retry: false,
    mutationFn: (vars: { appointmentId: string; input: CancelClinicAppointmentInput }) =>
      cancelClinicAppointment(authenticatedRequest, vars.appointmentId, vars.input),
    onSuccess: (_data, vars) => void invalidate(vars.appointmentId),
  });

  const complete = useMutation({
    retry: false,
    mutationFn: (appointmentId: string) =>
      completeClinicAppointment(authenticatedRequest, appointmentId),
    onSuccess: (_data, appointmentId) => void invalidate(appointmentId),
  });

  const markNoShow = useMutation({
    retry: false,
    mutationFn: (appointmentId: string) =>
      markNoShowClinicAppointment(authenticatedRequest, appointmentId),
    onSuccess: (_data, appointmentId) => void invalidate(appointmentId),
  });

  return { cancel, complete, markNoShow };
}
