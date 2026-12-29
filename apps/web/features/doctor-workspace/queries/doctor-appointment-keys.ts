import type { DoctorAppointmentsQuery } from '@clivora/shared';

export const doctorAppointmentKeys = {
  all: (clinicId: string, userId: string) =>
    ['clinic', clinicId, 'doctor', userId, 'appointments'] as const,
  overview: (clinicId: string, userId: string) =>
    ['clinic', clinicId, 'doctor', userId, 'appointments', 'overview'] as const,
  list: (clinicId: string, userId: string, query: Partial<DoctorAppointmentsQuery>) =>
    ['clinic', clinicId, 'doctor', userId, 'appointments', 'list', query] as const,
  detail: (clinicId: string, userId: string, appointmentId: string) =>
    ['clinic', clinicId, 'doctor', userId, 'appointments', 'detail', appointmentId] as const,
  closures: (clinicId: string, userId: string) =>
    ['clinic', clinicId, 'doctor', userId, 'closures'] as const,
};
