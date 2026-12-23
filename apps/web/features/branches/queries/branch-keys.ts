export const branchKeys = {
  all: (clinicId: string) => ['clinic', clinicId, 'branches'] as const,
  list: (clinicId: string) => [...branchKeys.all(clinicId), 'list'] as const,
};
