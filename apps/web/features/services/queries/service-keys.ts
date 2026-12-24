export const serviceKeys = {
  all: (clinicId: string) => ['clinic', clinicId, 'services'] as const,
  list: (clinicId: string) => [...serviceKeys.all(clinicId), 'list'] as const,
};
