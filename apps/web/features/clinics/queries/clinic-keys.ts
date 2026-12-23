export const clinicKeys = {
  all: ['platform', 'clinics'] as const,
  list: () => [...clinicKeys.all, 'list'] as const,
};
