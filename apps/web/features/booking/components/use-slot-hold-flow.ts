'use client';

import type { PublicClinicDetail, PublicSlotResponse } from '@clivora/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useCreatePublicHoldMutation,
  useReleasePublicHoldMutation,
} from '../hooks/use-booking-mutations';
import {
  resolveInitialBookingSelection,
  type InitialBookingSelection,
} from '../utils/booking-selection.utils';
import type { ActiveBookingHold, BookingSelectionState } from '../utils/booking-wizard.types';
import {
  buildCreateHoldErrorNotice,
  buildCreateHoldInput,
  canStartHoldCreation,
  EMPTY_BOOKING_SELECTION,
  EXPIRED_HOLD_NOTICE,
  runReleaseHold,
  type HoldClearReason,
  type SlotHoldNotice,
} from './slot-hold-actions';
import { getBookingSelectionKey } from './slot-picker-grid';

export type { HoldClearReason, SlotHoldNotice };

type UseSlotHoldFlowParams = {
  clinic: PublicClinicDetail;
  initialSelection?: InitialBookingSelection;
  onHoldCreated?: (activeHold: ActiveBookingHold) => void;
  onHoldCleared?: (reason: HoldClearReason) => void;
};

export function useSlotHoldFlow({
  clinic,
  initialSelection,
  onHoldCreated,
  onHoldCleared,
}: UseSlotHoldFlowParams) {
  const normalizedSlug = clinic.slug.trim().toLowerCase();
  const [selection, setSelection] = useState<BookingSelectionState>(() =>
    resolveInitialBookingSelection(clinic, initialSelection),
  );
  const [selectedSlot, setSelectedSlot] = useState<PublicSlotResponse | null>(null);
  const [activeHold, setActiveHold] = useState<ActiveBookingHold | null>(null);
  const [notice, setNotice] = useState<SlotHoldNotice | null>(null);

  const createHold = useCreatePublicHoldMutation();
  const releaseHold = useReleasePublicHoldMutation();
  const mutateReleaseRef = useRef(releaseHold.mutateAsync);
  const onClearedRef = useRef(onHoldCleared);
  const activeHoldRef = useRef(activeHold);
  const prevSlugRef = useRef(normalizedSlug);
  const epochRef = useRef(0);
  const isCreatingRef = useRef(false);
  const releasedIdsRef = useRef(new Set<string>());

  useEffect(() => {
    mutateReleaseRef.current = releaseHold.mutateAsync;
    onClearedRef.current = onHoldCleared;
    activeHoldRef.current = activeHold;
  }, [releaseHold.mutateAsync, onHoldCleared, activeHold]);

  const releaseSilently = useCallback((target: ActiveBookingHold, clinicSlug: string) => {
    if (releasedIdsRef.current.has(target.hold.id)) return;
    releasedIdsRef.current.add(target.hold.id);
    void mutateReleaseRef
      .current({ holdId: target.hold.id, input: { holdToken: target.holdToken }, clinicSlug })
      .catch(() => {
        // Best-effort cleanup on criteria/clinic switch; expired holds self-clean server-side.
      });
  }, []);

  const clearHold = useCallback((reason: HoldClearReason, nextNotice: SlotHoldNotice | null) => {
    activeHoldRef.current = null;
    setActiveHold(null);
    setSelectedSlot(null);
    setNotice(nextNotice);
    onClearedRef.current?.(reason);
  }, []);

  useEffect(() => {
    if (prevSlugRef.current === normalizedSlug) return;
    const previousSlug = prevSlugRef.current;
    prevSlugRef.current = normalizedSlug;
    epochRef.current += 1;
    setSelection(EMPTY_BOOKING_SELECTION);
    setSelectedSlot(null);
    setNotice(null);
    if (activeHoldRef.current) {
      const staleHold = activeHoldRef.current;
      clearHold('criteria_changed', null);
      releaseSilently(staleHold, previousSlug);
    }
  }, [normalizedSlug, clearHold, releaseSilently]);

  const handleClearSelectedSlot = useCallback(() => setSelectedSlot(null), []);
  const handleSelectSlot = useCallback((slot: PublicSlotResponse) => {
    setSelectedSlot(slot);
    setNotice(null);
  }, []);

  const handleSelectionChange = useCallback(
    (next: BookingSelectionState) => {
      const changed =
        getBookingSelectionKey(normalizedSlug, selection) !==
        getBookingSelectionKey(normalizedSlug, next);
      setSelection(next);
      if (!changed) return;
      epochRef.current += 1;
      setSelectedSlot(null);
      setNotice(null);
      if (activeHold) {
        clearHold('criteria_changed', null);
        releaseSilently(activeHold, normalizedSlug);
      }
    },
    [normalizedSlug, selection, activeHold, clearHold, releaseSilently],
  );

  const handleContinueToHold = useCallback(async () => {
    const input = buildCreateHoldInput(normalizedSlug, selection, selectedSlot);
    const guard = {
      input,
      hasActiveHold: activeHold !== null,
      isCreating: isCreatingRef.current || createHold.isPending,
      isReleasing: releaseHold.isPending,
    };
    if (!canStartHoldCreation(guard)) return;
    isCreatingRef.current = true;
    const requestEpoch = epochRef.current;
    setNotice(null);
    try {
      const created = await createHold.mutateAsync(guard.input);
      if (epochRef.current !== requestEpoch)
        return void releaseSilently(created, guard.input.clinicSlug);
      activeHoldRef.current = created;
      setActiveHold(created);
      onHoldCreated?.(created);
    } catch (error) {
      if (epochRef.current !== requestEpoch) return;
      const result = buildCreateHoldErrorNotice(error);
      if (result.clearSelectedSlot) setSelectedSlot(null);
      setNotice(result.notice);
    } finally {
      isCreatingRef.current = false;
    }
  }, [
    activeHold,
    createHold,
    normalizedSlug,
    onHoldCreated,
    releaseHold.isPending,
    releaseSilently,
    selectedSlot,
    selection,
  ]);

  const handleReleaseActiveHold = useCallback(async () => {
    if (!activeHold || releasedIdsRef.current.has(activeHold.hold.id)) return;
    const outcome = await runReleaseHold({
      target: activeHold,
      clinicSlug: normalizedSlug,
      requestEpoch: epochRef.current,
      getCurrentEpoch: () => epochRef.current,
      releasedHoldIds: releasedIdsRef.current,
      mutateRelease: releaseHold.mutateAsync,
    });
    if (outcome.kind === 'stale_epoch') return;
    if (outcome.kind === 'cleared') clearHold(outcome.reason, outcome.notice);
    else setNotice(outcome.notice);
  }, [activeHold, clearHold, normalizedSlug, releaseHold.mutateAsync]);

  const handleHoldExpired = useCallback(
    (expiredHoldId: string) => {
      if (activeHoldRef.current?.hold.id !== expiredHoldId) return;
      clearHold('expired', EXPIRED_HOLD_NOTICE);
    },
    [clearHold],
  );

  return {
    selection,
    selectedSlot,
    activeHold,
    notice,
    isCreatingHold: createHold.isPending,
    isReleasingHold: releaseHold.isPending,
    isBusy: createHold.isPending || releaseHold.isPending,
    handleSelectionChange,
    handleSelectSlot,
    handleClearSelectedSlot,
    handleContinueToHold,
    handleReleaseActiveHold,
    handleHoldExpired,
  };
}
