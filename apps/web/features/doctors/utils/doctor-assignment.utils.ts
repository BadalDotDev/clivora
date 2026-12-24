import { visitTypeSchema, type BranchResponse, type VisitType } from '@clivora/shared';

export const VISIT_TYPE_LABELS: Record<VisitType, string> = {
  in_clinic: 'In-clinic',
  virtual: 'Virtual',
};

export const ALL_VISIT_TYPES: readonly VisitType[] = visitTypeSchema.options;

export function formatVisitTypeLabel(visitType: VisitType): string {
  return VISIT_TYPE_LABELS[visitType];
}

export function areIdSetsEqual(a: readonly string[], b: ReadonlySet<string>): boolean {
  if (a.length !== b.size) {
    return false;
  }

  const setA = new Set(a);
  if (setA.size !== a.length) {
    return false;
  }

  for (const id of setA) {
    if (!b.has(id)) {
      return false;
    }
  }

  return true;
}

export function areVisitTypesEqual(a: readonly VisitType[], b: readonly VisitType[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== a.length || setB.size !== b.length || setA.size !== setB.size) {
    return false;
  }

  for (const item of setA) {
    if (!setB.has(item)) {
      return false;
    }
  }

  return true;
}

export function getBranchRestrictionReason(
  branch: BranchResponse,
  isDoctorActive: boolean,
  isOriginallyAssigned: boolean,
): string | null {
  if (isOriginallyAssigned) {
    return branch.isActive ? null : 'Inactive branch. Keep selected or uncheck to remove.';
  }

  if (!branch.isActive) {
    return 'Inactive branch cannot be newly assigned.';
  }

  if (!isDoctorActive) {
    return 'Reactivate the doctor to assign new branches.';
  }

  return null;
}

export function combineRefreshWarnings(messages: ReadonlyArray<string | null>): string | null {
  const present = messages.filter((message): message is string => Boolean(message));
  return present.length > 0 ? present.join(' ') : null;
}
