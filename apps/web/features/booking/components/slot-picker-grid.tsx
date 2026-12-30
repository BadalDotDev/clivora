import type { PublicSlotResponse } from '@clivora/shared';
import { formatClinicDateHeading } from '../utils/booking-selection.utils';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
import type { SlotDateGroup } from '../utils/slot-grouping.utils';

export type SlotIdentityInput = Pick<PublicSlotResponse, 'branchId' | 'startsAt' | 'endsAt'>;

export function getSlotIdentity(slot: SlotIdentityInput): string {
  return `${slot.branchId}:${slot.startsAt}:${slot.endsAt}`;
}

export function getBookingSelectionKey(
  clinicSlug: string,
  selection: BookingSelectionState,
): string {
  return [
    clinicSlug.trim().toLowerCase(),
    selection.branchId,
    selection.serviceId,
    selection.visitType,
    selection.doctorId,
  ].join(':');
}

type SlotPickerGridProps = {
  groups: readonly SlotDateGroup[];
  activeGroup: SlotDateGroup;
  selectedSlotIdentity: string | null;
  disabled: boolean;
  onSelectDate: (date: string) => void;
  onSelectSlot: (slot: PublicSlotResponse) => void;
};

export function SlotPickerGrid({
  groups,
  activeGroup,
  selectedSlotIdentity,
  disabled,
  onSelectDate,
  onSelectSlot,
}: SlotPickerGridProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-surface-muted/35 p-4 sm:p-5">
      <fieldset className="space-y-2.5">
        <legend className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
          Date
        </legend>
        <div className="flex flex-wrap gap-2">
          {groups.map((group) => {
            const isActive = group.date === activeGroup.date;
            return (
              <button
                key={group.date}
                type="button"
                aria-pressed={isActive}
                disabled={disabled}
                onClick={() => onSelectDate(group.date)}
                className={[
                  'rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm',
                  isActive
                    ? 'border-brand bg-brand text-brand-foreground'
                    : 'border-border bg-surface text-text-primary hover:border-brand hover:bg-surface-muted',
                ].join(' ')}
              >
                {formatClinicDateHeading(group.date)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2.5">
        <legend className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
          Available times for {formatClinicDateHeading(activeGroup.date)}
        </legend>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
          {activeGroup.slots.map((slot) => {
            const slotIdentity = getSlotIdentity(slot);
            const isSelected = slotIdentity === selectedSlotIdentity;
            return (
              <button
                key={slotIdentity}
                type="button"
                aria-pressed={isSelected}
                disabled={disabled}
                onClick={() => onSelectSlot(slot)}
                className={[
                  'h-11 rounded-lg border px-3 font-mono text-xs font-medium tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm',
                  isSelected
                    ? 'border-brand bg-brand-subtle text-text-primary shadow-sm'
                    : 'border-border bg-surface text-text-primary hover:border-brand hover:bg-surface-muted',
                ].join(' ')}
              >
                {slot.localStartTime} – {slot.localEndTime}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
