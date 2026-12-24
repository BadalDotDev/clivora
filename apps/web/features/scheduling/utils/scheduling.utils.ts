import {
  replaceAvailabilitySchema,
  type AvailabilityRuleResponse,
  type DoctorAssignedBranch,
  type ReplaceAvailabilityInput,
} from '@clivora/shared';
import { ApiError } from '@/lib/api/api-error';

const NETWORK_ERROR_MESSAGE = 'Unable to connect to the server. Please try again.';

export const WEEKDAY_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

export type DraftAvailabilityRule = {
  key: string;
  branchId: string;
  weekday: number;
  startTime: string;
  endTime: string;
};

let draftSeq = 0;
export function createDraftRuleKey(): string {
  draftSeq += 1;
  return `draft-${draftSeq}`;
}

export function toDraftRules(rules: readonly AvailabilityRuleResponse[]): DraftAvailabilityRule[] {
  return rules.map((rule) => ({
    key: rule.id,
    branchId: rule.branchId,
    weekday: rule.weekday,
    startTime: rule.startTime,
    endTime: rule.endTime,
  }));
}

export function validateDraftRules(
  drafts: readonly DraftAvailabilityRule[],
): { success: true; data: ReplaceAvailabilityInput } | { success: false; error: string } {
  const candidate = {
    rules: drafts.map((d) => ({
      branchId: d.branchId,
      weekday: d.weekday,
      startTime: d.startTime,
      endTime: d.endTime,
    })),
  };
  const parsed = replaceAvailabilitySchema.safeParse(candidate);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { success: false, error: first?.message ?? 'Please review the availability blocks.' };
  }
  return { success: true, data: parsed.data };
}

export function formatBranchLabel(
  branches: readonly Pick<DoctorAssignedBranch, 'id' | 'name' | 'isActive'>[],
  branchId: string | null,
): string {
  if (!branchId) return 'All branches';
  const match = branches.find((b) => b.id === branchId);
  if (!match) return 'Unknown branch';
  return match.isActive ? match.name : `${match.name} (inactive)`;
}

export function getSchedulingErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'doctor_not_found':
        return 'The selected doctor could not be found.';
      case 'branch_not_found':
        return 'One or more selected branches could not be found.';
      case 'branch_inactive':
        return 'Inactive branches cannot be used for new availability blocks.';
      case 'doctor_inactive':
        return 'Inactive doctors cannot receive new availability blocks.';
      case 'branch_not_assigned':
        return 'The doctor must be assigned to every branch used in availability.';
      case 'availability_overlap':
        return 'Availability blocks on the same day cannot overlap across branches.';
      case 'time_off_not_found':
        return 'The selected leave or closure entry could not be found.';
      case 'validation_error':
        return error.details?._form?.[0] ?? 'Please review the details and try again.';
      case 'forbidden':
        return 'You do not have permission to manage this schedule.';
      case 'unauthorized':
        return 'Your session is no longer valid. Please sign in again.';
      default:
        return error.status >= 500
          ? 'The server is temporarily unavailable. Please try again in a moment.'
          : 'Unable to complete the request. Please try again.';
    }
  }
  if (error instanceof Error && error.message === NETWORK_ERROR_MESSAGE) return error.message;
  return 'Something went wrong. Please try again.';
}
