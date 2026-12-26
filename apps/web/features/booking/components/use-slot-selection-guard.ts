'use client';

import type { PublicSlotResponse } from '@clivora/shared';
import { useEffect, useRef, useState } from 'react';
import { getSlotIdentity } from './slot-picker-grid';

type SlotBinding = {
  selectionKey: string;
  slotIdentity: string;
};

type UseSlotSelectionGuardParams = {
  selectionKey: string;
  hasCompleteSelection: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  slots: readonly PublicSlotResponse[] | undefined;
  selectedSlotIdentity: string | null;
  onSelectedSlotUnavailable?: () => void;
};

export function useSlotSelectionGuard({
  selectionKey,
  hasCompleteSelection,
  isSuccess,
  isFetching,
  slots,
  selectedSlotIdentity,
  onSelectedSlotUnavailable,
}: UseSlotSelectionGuardParams) {
  const [slotBinding, setSlotBinding] = useState<SlotBinding | null>(() =>
    selectedSlotIdentity ? { selectionKey, slotIdentity: selectedSlotIdentity } : null,
  );
  const [staleWarningKey, setStaleWarningKey] = useState<string | null>(null);
  const notifiedStaleKeyRef = useRef<string | null>(null);
  const onUnavailableRef = useRef(onSelectedSlotUnavailable);

  useEffect(() => {
    onUnavailableRef.current = onSelectedSlotUnavailable;
  }, [onSelectedSlotUnavailable]);

  const isSlotFromDifferentSelection =
    selectedSlotIdentity !== null &&
    slotBinding !== null &&
    slotBinding.slotIdentity === selectedSlotIdentity &&
    slotBinding.selectionKey !== selectionKey;

  const activeSelectedSlotIdentity = isSlotFromDifferentSelection ? null : selectedSlotIdentity;
  const selectedSlotAvailable =
    activeSelectedSlotIdentity !== null &&
    Boolean(slots?.some((slot) => getSlotIdentity(slot) === activeSelectedSlotIdentity));

  useEffect(() => {
    if (staleWarningKey !== null && staleWarningKey !== selectionKey) {
      setStaleWarningKey(null);
    }
  }, [selectionKey, staleWarningKey]);

  useEffect(() => {
    if (selectedSlotIdentity === null) {
      setSlotBinding((prev) => (prev === null ? prev : null));
      notifiedStaleKeyRef.current = null;
      return;
    }

    if (!isSlotFromDifferentSelection) {
      setSlotBinding((prev) =>
        prev?.selectionKey === selectionKey && prev.slotIdentity === selectedSlotIdentity
          ? prev
          : { selectionKey, slotIdentity: selectedSlotIdentity },
      );
    }
  }, [selectionKey, selectedSlotIdentity, isSlotFromDifferentSelection]);

  useEffect(() => {
    if (!hasCompleteSelection || !isSuccess || isFetching || selectedSlotIdentity === null) {
      return;
    }

    if (selectedSlotAvailable) {
      notifiedStaleKeyRef.current = null;
      setStaleWarningKey((prev) => (prev === selectionKey ? null : prev));
      return;
    }

    const staleToken = `${selectionKey}|${selectedSlotIdentity}`;
    if (notifiedStaleKeyRef.current === staleToken) {
      return;
    }

    notifiedStaleKeyRef.current = staleToken;
    setStaleWarningKey(selectionKey);
    onUnavailableRef.current?.();
  }, [
    hasCompleteSelection,
    isSuccess,
    isFetching,
    selectionKey,
    selectedSlotIdentity,
    selectedSlotAvailable,
  ]);

  function markSlotSelected(slot: PublicSlotResponse) {
    notifiedStaleKeyRef.current = null;
    setStaleWarningKey(null);
    setSlotBinding({ selectionKey, slotIdentity: getSlotIdentity(slot) });
  }

  const showStaleWarning =
    staleWarningKey === selectionKey &&
    (selectedSlotIdentity === null || (isSuccess && !isFetching));

  return {
    activeSelectedSlotIdentity,
    showStaleWarning,
    markSlotSelected,
  };
}
