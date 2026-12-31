'use client';

import type { PublicClinicDetail } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import type { InitialBookingSelection } from '../utils/booking-selection.utils';
import type { ActiveBookingHold } from '../utils/booking-wizard.types';
import { BookingSummaryCard } from './booking-summary-card';
import { HoldBanner } from './hold-banner';
import { SelectionStep } from './selection-step';
import { SlotPicker } from './slot-picker';
import { useSlotHoldFlow, type HoldClearReason } from './use-slot-hold-flow';

export type SlotHoldStepProps = {
  clinic: PublicClinicDetail;
  initialSelection?: InitialBookingSelection;
  onHoldCreated?: (activeHold: ActiveBookingHold) => void;
  onHoldCleared?: (reason: HoldClearReason) => void;
  onContinueToVerify?: () => void;
  disabled?: boolean;
  showSelectionUi?: boolean;
};

/**
 * Orchestrates booking criteria selection, slot picking, explicit 10-minute hold creation,
 * live hold countdown, expiry handling, and explicit release.
 * Keeps `holdToken` strictly in ephemeral React state and never releases on unmount.
 */
export function SlotHoldStep({
  clinic,
  initialSelection,
  onHoldCreated,
  onHoldCleared,
  onContinueToVerify,
  disabled = false,
  showSelectionUi = true,
}: SlotHoldStepProps) {
  const flow = useSlotHoldFlow({ clinic, initialSelection, onHoldCreated, onHoldCleared });
  const selectionDisabled = disabled || flow.isBusy;
  const pickerDisabled = disabled || flow.isBusy || flow.activeHold !== null;

  if (!showSelectionUi) {
    return (
      <div className="space-y-4">
        {flow.notice && <Alert variant="warning">{flow.notice.message}</Alert>}
        {flow.activeHold && (
          <HoldBanner
            hold={flow.activeHold.hold}
            isReleasing={flow.isReleasingHold}
            disabled={disabled}
            onRelease={() => void flow.handleReleaseActiveHold()}
            onExpired={flow.handleHoldExpired}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {flow.notice && <Alert variant={flow.notice.variant}>{flow.notice.message}</Alert>}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <SelectionStep
            clinic={clinic}
            selection={flow.selection}
            onSelectionChange={flow.handleSelectionChange}
            onClearSelectedSlot={flow.handleClearSelectedSlot}
            disabled={selectionDisabled}
          />

          <SlotPicker
            clinicSlug={clinic.slug}
            selection={flow.selection}
            selectedSlot={flow.selectedSlot}
            onSelectSlot={flow.handleSelectSlot}
            onSelectedSlotUnavailable={flow.handleClearSelectedSlot}
            disabled={pickerDisabled}
          />
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <BookingSummaryCard
            clinic={clinic}
            selection={flow.selection}
            selectedSlot={flow.selectedSlot}
            activeHold={flow.activeHold?.hold ?? null}
            isCreatingHold={flow.isCreatingHold}
            isReleasingHold={flow.isReleasingHold}
            disabled={disabled}
            onHoldAndContinue={() => void flow.handleContinueToHold()}
            onContinueToVerify={onContinueToVerify}
            onReleaseHold={() => void flow.handleReleaseActiveHold()}
            onHoldExpired={flow.handleHoldExpired}
          />
        </div>
      </div>
    </div>
  );
}
