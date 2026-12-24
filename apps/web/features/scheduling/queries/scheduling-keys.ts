export const schedulingKeys = {
  doctorBranches: (clinicId: string, userId: string) =>
    ['clinic', clinicId, 'doctor', userId, 'branches'] as const,
  doctorAvailability: (clinicId: string, userId: string) =>
    ['clinic', clinicId, 'doctor', userId, 'availability'] as const,
  doctorTimeOff: (clinicId: string, userId: string) =>
    ['clinic', clinicId, 'doctor', userId, 'time-off'] as const,
  adminDoctorAvailability: (clinicId: string, doctorId: string) =>
    ['clinic', clinicId, 'doctors', doctorId, 'availability'] as const,
  adminDoctorTimeOff: (clinicId: string, doctorId: string) =>
    ['clinic', clinicId, 'doctors', doctorId, 'time-off'] as const,
  clinicClosures: (clinicId: string) => ['clinic', clinicId, 'closures'] as const,
};
