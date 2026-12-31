import type {
  CreatePublicHoldInput,
  PublicSlotResponse,
  ReleasePublicHoldResponse,
} from '@clivora/shared';
import { ApiError } from '../../../lib/api/api-error';
import type { ReleasePublicHoldVariables } from '../hooks/use-booking-mutations';
import { getBookingErrorMessage } from '../services/booking-errors';
import type { ActiveBookingHold, BookingSelectionState } from '../utils/booking-wizard.types';

export const EMPTY_BOOKING_SELECTION: BookingSelectionState = {
  branchId: '',
  serviceId: '',
  visitType: '',
  doctorId: '',
};

export const EXPIRED_HOLD_NOTICE: SlotHoldNotice = {
  variant: 'warning',
  message: 'Your temporary hold has expired. Please select a new time slot to continue.',
};

export type HoldClearReason = 'released' | 'expired' | 'criteria_changed';

export type SlotHoldNotice = {
  variant: 'info' | 'warning' | 'danger';
  message: string;
};

const GONE_HOLD_CODES = new Set(['hold_expired', 'hold_not_active', 'not_found']);

export type ReleaseOutcome =
  | { kind: 'stale_epoch' }
  | { kind: 'cleared'; reason: HoldClearReason; notice: SlotHoldNotice }
  | { kind: 'retryable_error'; notice: SlotHoldNotice };

export async function runReleaseHold(params: {
  target: ActiveBookingHold;
  clinicSlug: string;
  requestEpoch: number;
  getCurrentEpoch: () => number;
  releasedHoldIds: Set<string>;
  mutateRelease: (vars: ReleasePublicHoldVariables) => Promise<ReleasePublicHoldResponse>;
}): Promise<ReleaseOutcome> {
  const { target, clinicSlug, requestEpoch, getCurrentEpoch, releasedHoldIds, mutateRelease } =
    params;
  releasedHoldIds.add(target.hold.id);

  try {
    await mutateRelease({
      holdId: target.hold.id,
      input: { holdToken: target.holdToken },
      clinicSlug,
    });
    if (getCurrentEpoch() !== requestEpoch) return { kind: 'stale_epoch' };
    return {
      kind: 'cleared',
      reason: 'released',
      notice: { variant: 'info', message: 'Your slot hold was released. Choose another time.' },
    };
  } catch (error) {
    if (getCurrentEpoch() !== requestEpoch) return { kind: 'stale_epoch' };
    if (error instanceof ApiError && GONE_HOLD_CODES.has(error.code)) {
      return {
        kind: 'cleared',
        reason: error.code === 'hold_expired' ? 'expired' : 'released',
        notice: { variant: 'warning', message: getBookingErrorMessage(error) },
      };
    }
    releasedHoldIds.delete(target.hold.id);
    return {
      kind: 'retryable_error',
      notice: { variant: 'danger', message: getBookingErrorMessage(error) },
    };
  }
}

export function buildCreateHoldErrorNotice(error: unknown): {
  clearSelectedSlot: boolean;
  notice: SlotHoldNotice;
} {
  return {
    clearSelectedSlot: error instanceof ApiError && error.code === 'slot_unavailable',
    notice: { variant: 'danger', message: getBookingErrorMessage(error) },
  };
}

export function buildCreateHoldInput(
  clinicSlug: string,
  selection: BookingSelectionState,
  selectedSlot: PublicSlotResponse | null,
): CreatePublicHoldInput | null {
  if (
    !selectedSlot ||
    !selection.branchId ||
    !selection.doctorId ||
    !selection.serviceId ||
    !selection.visitType ||
    selectedSlot.branchId !== selection.branchId
  ) {
    return null;
  }

  return {
    clinicSlug,
    branchId: selection.branchId,
    doctorId: selection.doctorId,
    serviceId: selection.serviceId,
    visitType: selection.visitType,
    startsAt: selectedSlot.startsAt,
  };
}

export function canStartHoldCreation(params: {
  input: CreatePublicHoldInput | null;
  hasActiveHold: boolean;
  isCreating: boolean;
  isReleasing: boolean;
}): params is {
  input: CreatePublicHoldInput;
  hasActiveHold: false;
  isCreating: false;
  isReleasing: false;
} {
  return (
    Boolean(params.input) && !params.hasActiveHold && !params.isCreating && !params.isReleasing
  );
}
