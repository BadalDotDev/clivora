export const clinicSettingsKeys = {
  all: (clinicId: string) => ['clinic', clinicId, 'settings'] as const,
  detail: (clinicId: string) => [...clinicSettingsKeys.all(clinicId), 'detail'] as const,
};
