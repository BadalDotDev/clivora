'use client';

import type { PublicSlotResponse } from '@clivora/shared';
import { useState } from 'react';
import { usePublicSlotsQuery } from '../hooks/use-public-booking-queries';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
import { groupSlotsByClinicDate } from '../utils/slot-grouping.utils';
import {
  getBookingSelectionKey,
  getSlotIdentity,
  SlotPickerGrid,
  type SlotIdentityInput,
} from './slot-picker-grid';
import { SlotPickerStatus } from './slot-picker-status';
import { useSlotSelectionGuard } from './use-slot-selection-guard';

export type SlotPickerProps = {
  clinicSlug: string;
  selection: BookingSelectionState;
  selectedSlot: SlotIdentityInput | null;
  onSelectSlot: (slot: PublicSlotResponse) => void;
  onSelectedSlotUnavailable?: () => void;
  disabled?: boolean;
};

type DatePreference = {
  selectionKey: string;
  date: string;
};

export function SlotPicker({
  clinicSlug,
  selection,
  selectedSlot,
  onSelectSlot,
  onSelectedSlotUnavailable,
  disabled = false,
}: SlotPickerProps) {
  const [datePreference, setDatePreference] = useState<DatePreference | null>(null);

  const selectionKey = getBookingSelectionKey(clinicSlug, selection);
  const preferredDate = datePreference?.selectionKey === selectionKey ? datePreference.date : null;
  const selectedSlotIdentity = selectedSlot ? getSlotIdentity(selectedSlot) : null;

  const hasCompleteSelection =
    selection.branchId !== '' &&
    selection.serviceId !== '' &&
    selection.visitType !== '' &&
    selection.doctorId !== '';

  const slotsQuery = usePublicSlotsQuery(
    hasCompleteSelection && selection.visitType !== ''
      ? {
          clinicSlug,
          branchId: selection.branchId,
          doctorId: selection.doctorId,
          serviceId: selection.serviceId,
          visitType: selection.visitType,
        }
      : null,
  );

  const data = slotsQuery.data;
  const hasLoaded = data !== undefined;
  const isRefreshing = slotsQuery.isFetching;
  const { activeSelectedSlotIdentity, showStaleWarning, markSlotSelected } = useSlotSelectionGuard({
    selectionKey,
    hasCompleteSelection,
    isSuccess: slotsQuery.isSuccess,
    isFetching: slotsQuery.isFetching,
    slots: data?.slots,
    selectedSlotIdentity,
    onSelectedSlotUnavailable,
  });

  if (!hasCompleteSelection) {
    return (
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
          4. Pick date &amp; time slot
        </h2>
        <p className="rounded-xl border border-border bg-surface-muted/40 p-4 text-sm text-text-secondary">
          Select a branch, service, visit type, and doctor to view available time slots.
        </p>
      </section>
    );
  }

  const originalByKey = new Map<string, PublicSlotResponse>();
  if (data) {
    for (const slot of data.slots) {
      originalByKey.set(getSlotIdentity(slot), slot);
    }
  }

  const groups = data ? groupSlotsByClinicDate(data.slots, data.clinicTimezone) : [];
  const activeGroup = groups.find((group) => group.date === preferredDate) ?? groups[0] ?? null;

  function handleSlotClick(slot: PublicSlotResponse) {
    const slotIdentity = getSlotIdentity(slot);
    if (disabled || slotIdentity === activeSelectedSlotIdentity) return;
    const original = originalByKey.get(slotIdentity) ?? slot;
    markSlotSelected(original);
    onSelectSlot(original);
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
          4. Pick date &amp; time slot
        </h2>
        {data && (
          <p className="font-mono text-xs text-text-secondary">
            Times shown in {data.clinicTimezone} · {data.slotMinutes} min slot
          </p>
        )}
      </div>

      <SlotPickerStatus
        isPending={slotsQuery.isPending}
        isError={slotsQuery.isError}
        hasLoaded={hasLoaded}
        isRefreshing={isRefreshing}
        isEmpty={groups.length === 0}
        showStaleWarning={showStaleWarning}
        error={slotsQuery.error}
        disabled={disabled}
        onRetry={() => void slotsQuery.refetch()}
      />

      {hasLoaded && activeGroup && (
        <SlotPickerGrid
          groups={groups}
          activeGroup={activeGroup}
          selectedSlotIdentity={activeSelectedSlotIdentity}
          disabled={disabled}
          onSelectDate={(date) => setDatePreference({ selectionKey, date })}
          onSelectSlot={handleSlotClick}
        />
      )}
    </section>
  );
}
