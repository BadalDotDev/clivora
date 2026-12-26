import { getLocalDateTimeParts, type PublicSlotResponse } from '@clivora/shared';

export type SlotDateGroup = {
  date: string;
  slots: PublicSlotResponse[];
};

/**
 * Groups public availability slots by their calendar date in the clinic's IANA timezone.
 * Preserves original slot timestamps and fields, sorts dates and slots chronologically,
 * and never mutates the input array or relies on the browser's local timezone.
 */
export function groupSlotsByClinicDate(
  slots: readonly PublicSlotResponse[],
  clinicTimezone: string,
): SlotDateGroup[] {
  if (slots.length === 0) {
    return [];
  }

  const byDate = new Map<
    string,
    Array<{ slot: PublicSlotResponse; startMs: number; endMs: number }>
  >();

  for (const slot of slots) {
    const startMs = Date.parse(slot.startsAt);
    const endMs = Date.parse(slot.endsAt);
    const dateKey = getLocalDateTimeParts(new Date(startMs), clinicTimezone).date;
    const entry = { slot: { ...slot }, startMs, endMs };
    const existing = byDate.get(dateKey);
    if (existing) {
      existing.push(entry);
    } else {
      byDate.set(dateKey, [entry]);
    }
  }

  return [...byDate.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, entries]) => ({
      date,
      slots: entries
        .sort(
          (a, b) =>
            a.startMs - b.startMs ||
            a.endMs - b.endMs ||
            a.slot.branchId.localeCompare(b.slot.branchId),
        )
        .map((entry) => entry.slot),
    }));
}
