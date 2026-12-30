'use client';

import type { PublicClinicDetail } from '@clivora/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatClinicDateHeading } from '../utils/booking-selection.utils';
import type { ActiveBookingHold } from '../utils/booking-wizard.types';
import { HoldBanner } from './hold-banner';
import { SelectionStep } from './selection-step';
import { SlotPicker } from './slot-picker';
import { useSlotHoldFlow, type HoldClearReason } from './use-slot-hold-flow';

export type SlotHoldStepProps = {
  clinic: PublicClinicDetail;
  onHoldCreated?: (activeHold: ActiveBookingHold) => void;
  onHoldCleared?: (reason: HoldClearReason) => void;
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
  onHoldCreated,
  onHoldCleared,
  disabled = false,
  showSelectionUi = true,
}: SlotHoldStepProps) {
  const flow = useSlotHoldFlow({ clinic, onHoldCreated, onHoldCleared });
  const selectionDisabled = disabled || flow.isBusy;
  const pickerDisabled = disabled || flow.isBusy || flow.activeHold !== null;

  return (
    <div className="space-y-6">
      {flow.notice && <Alert variant={flow.notice.variant}>{flow.notice.message}</Alert>}

      {flow.activeHold && (
        <HoldBanner
          hold={flow.activeHold.hold}
          isReleasing={flow.isReleasingHold}
          disabled={disabled}
          onRelease={() => void flow.handleReleaseActiveHold()}
          onExpired={flow.handleHoldExpired}
        />
      )}

      {showSelectionUi && (
        <>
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

          {!flow.activeHold && flow.selectedSlot && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/25 bg-brand-subtle/35 px-4 py-3.5 sm:px-5">
              <div className="space-y-0.5 text-sm">
                <p className="font-semibold text-text-primary">
                  Selected: {formatClinicDateHeading(flow.selectedSlot.localDate)} ·{' '}
                  <span className="font-mono tabular-nums">
                    {flow.selectedSlot.localStartTime} – {flow.selectedSlot.localEndTime}
                  </span>
                </p>
                <p className="text-xs text-text-secondary">
                  Times shown in {clinic.timezone}. Continuing holds this slot for 10 minutes.
                </p>
              </div>
              <Button
                className="rounded-full px-6"
                disabled={disabled || flow.isBusy}
                onClick={() => void flow.handleContinueToHold()}
              >
                {flow.isCreatingHold ? 'Holding slot…' : 'Hold slot & continue'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
