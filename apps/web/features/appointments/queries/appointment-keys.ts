import type { ClinicAppointmentsQuery } from '@clivora/shared';

export const appointmentKeys = {
  all: (clinicId: string) => ['clinic', clinicId, 'appointments'] as const,
  overview: (clinicId: string) => ['clinic', clinicId, 'appointments', 'overview'] as const,
  list: (clinicId: string, query: Partial<ClinicAppointmentsQuery>) =>
    ['clinic', clinicId, 'appointments', 'list', query] as const,
  detail: (clinicId: string, appointmentId: string) =>
    ['clinic', clinicId, 'appointments', 'detail', appointmentId] as const,
};
