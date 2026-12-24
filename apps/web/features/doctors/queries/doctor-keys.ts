export const doctorKeys = {
  all: (clinicId: string) => ['clinic', clinicId, 'doctors'] as const,
  list: (clinicId: string) => [...doctorKeys.all(clinicId), 'list'] as const,
  branches: (clinicId: string, doctorId: string) =>
    [...doctorKeys.all(clinicId), doctorId, 'branches'] as const,
  services: (clinicId: string, doctorId: string) =>
    [...doctorKeys.all(clinicId), doctorId, 'services'] as const,
};
