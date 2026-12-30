'use client';

import type { ManagedBookingDetails, RescheduleSlot } from '@clivora/shared';
import { CalendarClock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatClinicDateHeading } from '@/features/booking/utils/booking-selection.utils';

type ManageReschedulePanelProps = {
  appointment: ManagedBookingDetails;
  slots: RescheduleSlot[];
  isLoadingSlots: boolean;
  slotsError: string | null;
  isSubmitting: boolean;
  onRetrySlots: () => void;
  onConfirmReschedule: (slot: RescheduleSlot) => void;
};

export function ManageReschedulePanel({
  appointment,
  slots,
  isLoadingSlots,
  slotsError,
  isSubmitting,
  onRetrySlots,
  onConfirmReschedule,
}: ManageReschedulePanelProps) {
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedStartsAt, setSelectedStartsAt] = useState<string>('');

  const dates = useMemo(() => {
    const unique = new Set<string>();
    for (const slot of slots) unique.add(slot.localDate);
    return Array.from(unique);
  }, [slots]);

  const activeDate = dates.includes(selectedDate) ? selectedDate : (dates[0] ?? '');
  const visibleSlots = useMemo(
    () => slots.filter((slot) => slot.localDate === activeDate),
    [slots, activeDate],
  );
  const selectedSlot = slots.find((slot) => slot.startsAt === selectedStartsAt) ?? null;

  return (
    <section
      aria-labelledby="manage-reschedule-heading"
      className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarClock size={18} strokeWidth={1.75} className="text-brand" aria-hidden="true" />
            <h3
              id="manage-reschedule-heading"
              className="font-display text-lg font-semibold text-text-primary"
            >
              Reschedule
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-text-secondary">
            Pick an open time with {appointment.doctor.name ?? appointment.doctor.specialty} at{' '}
            {appointment.branch.name}.
          </p>
        </div>

        {isLoadingSlots && (
          <p role="status" className="text-sm text-text-secondary">
            Loading available replacement slots…
          </p>
        )}

        {slotsError && (
          <Alert variant="warning" className="space-y-2.5">
            <p>{slotsError}</p>
            <Button type="button" variant="outline" size="sm" onClick={onRetrySlots}>
              Try again
            </Button>
          </Alert>
        )}

        {!isLoadingSlots && !slotsError && slots.length === 0 && (
          <Alert variant="info">
            No open replacement slots are currently available inside the rescheduling window.
          </Alert>
        )}

        {!isLoadingSlots && !slotsError && slots.length > 0 && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Replacement dates">
              {dates.map((date) => (
                <button
                  key={date}
                  type="button"
                  role="tab"
                  aria-selected={date === activeDate}
                  onClick={() => {
                    setSelectedDate(date);
                    setSelectedStartsAt('');
                  }}
                  className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    date === activeDate
                      ? 'bg-brand text-brand-foreground'
                      : 'border border-border bg-surface text-text-secondary hover:border-brand hover:text-text-primary'
                  }`}
                >
                  {formatClinicDateHeading(date)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {visibleSlots.map((slot) => {
                const isSelected = slot.startsAt === selectedStartsAt;
                return (
                  <button
                    key={slot.startsAt}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={isSubmitting}
                    onClick={() => setSelectedStartsAt(slot.startsAt)}
                    className={`rounded-lg border px-3 py-2.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                      isSelected
                        ? 'border-brand bg-brand-subtle text-text-primary'
                        : 'border-border bg-surface text-text-secondary hover:border-brand hover:text-text-primary'
                    }`}
                  >
                    {slot.localStartTime}–{slot.localEndTime}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <Button
        type="button"
        disabled={!selectedSlot || isSubmitting || isLoadingSlots}
        onClick={() => selectedSlot && onConfirmReschedule(selectedSlot)}
        className="w-full rounded-full"
      >
        {isSubmitting ? 'Rescheduling…' : 'Confirm reschedule'}
      </Button>
    </section>
  );
}
