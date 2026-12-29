'use client';

import type { DoctorAppointmentsQuery } from '@clivora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { schedulingKeys } from '@/features/scheduling/queries/scheduling-keys';
import {
  listDoctorAssignedBranches,
  listDoctorAvailability,
  listDoctorTimeOff,
} from '@/features/scheduling/services/scheduling.service';
import { doctorAppointmentKeys } from '../queries/doctor-appointment-keys';
import {
  completeDoctorAppointment,
  getDoctorAppointmentDetail,
  getDoctorAppointmentOverview,
  listDoctorAppointments,
  listDoctorClosures,
  markNoShowDoctorAppointment,
} from '../services/doctor-appointments.service';

export function useDoctorContext() {
  const { authenticatedRequest, status, user } = useAuth();
  const clinicId = user?.clinicId ?? null;
  const userId = user?.id ?? null;
  const enabled =
    status === 'authenticated' && user?.role === 'doctor' && clinicId !== null && userId !== null;
  return { authenticatedRequest, clinicId, userId, enabled };
}

export function useDoctorOverviewQuery() {
  const { authenticatedRequest, clinicId, userId, enabled } = useDoctorContext();
  return useQuery({
    queryKey:
      clinicId && userId
        ? doctorAppointmentKeys.overview(clinicId, userId)
        : ['clinic', 'none', 'doctor', 'none', 'appointments', 'overview'],
    queryFn: ({ signal }) => getDoctorAppointmentOverview(authenticatedRequest, signal),
    enabled,
  });
}

export function useDoctorAppointmentsQuery(
  query: Partial<DoctorAppointmentsQuery>,
  options?: { enabled?: boolean },
) {
  const { authenticatedRequest, clinicId, userId, enabled } = useDoctorContext();
  return useQuery({
    queryKey:
      clinicId && userId
        ? doctorAppointmentKeys.list(clinicId, userId, query)
        : ['clinic', 'none', 'doctor', 'none', 'appointments', 'list', query],
    queryFn: ({ signal }) => listDoctorAppointments(authenticatedRequest, query, signal),
    enabled: enabled && (options?.enabled ?? true),
  });
}

export function useDoctorAppointmentDetailQuery(appointmentId: string | null) {
  const { authenticatedRequest, clinicId, userId, enabled } = useDoctorContext();
  return useQuery({
    queryKey:
      clinicId && userId && appointmentId
        ? doctorAppointmentKeys.detail(clinicId, userId, appointmentId)
        : ['clinic', 'none', 'doctor', 'none', 'appointments', 'detail', null],
    queryFn: ({ signal }) =>
      getDoctorAppointmentDetail(authenticatedRequest, appointmentId!, signal),
    enabled: enabled && appointmentId !== null,
  });
}

export function useDoctorClosuresQuery() {
  const { authenticatedRequest, clinicId, userId, enabled } = useDoctorContext();
  return useQuery({
    queryKey:
      clinicId && userId
        ? doctorAppointmentKeys.closures(clinicId, userId)
        : ['clinic', 'none', 'doctor', 'none', 'closures'],
    queryFn: ({ signal }) => listDoctorClosures(authenticatedRequest, signal),
    enabled,
  });
}

export function useDoctorScheduleQueries() {
  const { authenticatedRequest, clinicId, userId, enabled } = useDoctorContext();
  const branches = useQuery({
    queryKey:
      clinicId && userId
        ? schedulingKeys.doctorBranches(clinicId, userId)
        : ['clinic', 'none', 'doctor', 'none', 'branches'],
    queryFn: ({ signal }) => listDoctorAssignedBranches(authenticatedRequest, signal),
    enabled,
  });
  const availability = useQuery({
    queryKey:
      clinicId && userId
        ? schedulingKeys.doctorAvailability(clinicId, userId)
        : ['clinic', 'none', 'doctor', 'none', 'availability'],
    queryFn: ({ signal }) => listDoctorAvailability(authenticatedRequest, signal),
    enabled,
  });
  const timeOff = useQuery({
    queryKey:
      clinicId && userId
        ? schedulingKeys.doctorTimeOff(clinicId, userId)
        : ['clinic', 'none', 'doctor', 'none', 'time-off'],
    queryFn: ({ signal }) => listDoctorTimeOff(authenticatedRequest, signal),
    enabled,
  });
  return { branches, availability, timeOff };
}

export function useDoctorAppointmentActions() {
  const { authenticatedRequest, clinicId, userId } = useDoctorContext();
  const queryClient = useQueryClient();

  const invalidate = async (appointmentId: string) => {
    if (!clinicId || !userId) return;
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: doctorAppointmentKeys.all(clinicId, userId) }),
      queryClient.invalidateQueries({
        queryKey: doctorAppointmentKeys.detail(clinicId, userId, appointmentId),
      }),
    ]);
  };

  const complete = useMutation({
    retry: false,
    mutationFn: (appointmentId: string) =>
      completeDoctorAppointment(authenticatedRequest, appointmentId),
    onSuccess: (_data, appointmentId) => void invalidate(appointmentId),
  });

  const markNoShow = useMutation({
    retry: false,
    mutationFn: (appointmentId: string) =>
      markNoShowDoctorAppointment(authenticatedRequest, appointmentId),
    onSuccess: (_data, appointmentId) => void invalidate(appointmentId),
  });

  return { complete, markNoShow };
}
