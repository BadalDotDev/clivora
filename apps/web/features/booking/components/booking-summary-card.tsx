'use client';

import type { PublicClinicDetail, PublicHoldResponse, PublicSlotResponse } from '@clivora/shared';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatPaiseAsInr } from '@/features/doctors/utils/doctor-pricing.utils';
import {
  formatClinicDateHeading,
  getDoctorsForSelection,
  getPaymentModeLabel,
  getVisitTypeLabel,
} from '../utils/booking-selection.utils';
import type { BookingSelectionState } from '../utils/booking-wizard.types';
import { HoldBanner } from './hold-banner';

type BookingSummaryCardProps = {
  clinic: PublicClinicDetail;
  selection: BookingSelectionState;
  selectedSlot: PublicSlotResponse | null;
  activeHold: PublicHoldResponse | null;
  isCreatingHold: boolean;
  isReleasingHold: boolean;
  disabled?: boolean;
  onHoldAndContinue: () => void;
  onContinueToVerify?: () => void;
  onReleaseHold: () => void;
  onHoldExpired: (holdId: string) => void;
};

export function BookingSummaryCard({
  clinic,
  selection,
  selectedSlot,
  activeHold,
  isCreatingHold,
  isReleasingHold,
  disabled = false,
  onHoldAndContinue,
  onContinueToVerify,
  onReleaseHold,
  onHoldExpired,
}: BookingSummaryCardProps) {
  const branch = clinic.branches.find((b) => b.id === selection.branchId);
  const service = clinic.services.find((s) => s.id === selection.serviceId);
  const doctorMatch = getDoctorsForSelection(clinic, selection).find(
    (m) => m.doctor.id === selection.doctorId,
  );
  const pricePaise = activeHold?.pricePaise ?? doctorMatch?.offer.pricePaise ?? null;

  const rows: ReadonlyArray<[string, string, boolean?]> = [
    ['Clinic', clinic.name],
    ['Branch', branch?.name ?? 'Not selected'],
    ['Service', service?.name ?? 'Not selected'],
    ['Visit type', selection.visitType ? getVisitTypeLabel(selection.visitType) : 'Not selected'],
    [
      'Doctor',
      doctorMatch ? (doctorMatch.doctor.name ?? doctorMatch.doctor.specialty) : 'Not selected',
    ],
    [
      'Date & time',
      selectedSlot
        ? `${formatClinicDateHeading(selectedSlot.localDate)} · ${selectedSlot.localStartTime} – ${selectedSlot.localEndTime}`
        : 'Select a slot',
      Boolean(selectedSlot),
    ],
  ];

  return (
    <aside className="rounded-2xl border border-border/80 bg-white/85 p-5 shadow-md backdrop-blur-lg lg:sticky lg:top-24 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text-primary">
          Booking summary
        </h2>
        <span className="rounded-full bg-brand-subtle px-2.5 py-0.5 text-[11px] font-semibold text-brand">
          Guest
        </span>
      </div>

      <dl className="space-y-3 text-sm">
        {rows.map(([label, val, mono]) => (
          <div key={label} className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-text-secondary">{label}</dt>
            <dd
              className={`text-right ${
                val === 'Not selected' || val === 'Select a slot'
                  ? 'text-text-muted'
                  : mono
                    ? 'font-mono text-xs font-semibold tabular-nums text-brand'
                    : 'font-semibold text-text-primary'
              }`}
            >
              {val}
            </dd>
          </div>
        ))}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <dt className="font-semibold text-text-primary">Fee</dt>
          <dd className="font-mono text-lg font-semibold tabular-nums text-text-primary">
            {pricePaise !== null ? formatPaiseAsInr(pricePaise) : '—'}
          </dd>
        </div>
      </dl>

      {activeHold && (
        <div className="mt-4">
          <HoldBanner
            hold={activeHold}
            isReleasing={isReleasingHold}
            disabled={disabled}
            onRelease={onReleaseHold}
            onExpired={onHoldExpired}
          />
        </div>
      )}

      <div className="mt-5 space-y-2.5">
        {activeHold && onContinueToVerify ? (
          <Button
            type="button"
            className="w-full rounded-full py-3 text-sm font-semibold"
            disabled={disabled || isReleasingHold}
            onClick={onContinueToVerify}
          >
            Continue to verification
            <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="button"
            className="w-full rounded-full py-3 text-sm font-semibold"
            disabled={disabled || isCreatingHold || isReleasingHold || !selectedSlot}
            onClick={onHoldAndContinue}
          >
            {isCreatingHold
              ? 'Holding slot…'
              : selectedSlot
                ? 'Hold slot & continue'
                : 'Select a time slot'}
          </Button>
        )}
        <p className="text-center text-xs text-text-secondary">
          {getPaymentModeLabel(clinic.paymentMode)} · No account needed
        </p>
      </div>
    </aside>
  );
}
